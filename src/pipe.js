// A flow drawn as a pipe: a round tube of one width in the world, its bends rounded, with a collar where it meets
// each part and an arrow head on it. The same elements at both strengths of a view.
import { f1 } from './fmt.js';
import { pointList } from './kit.js';

export const PIPE = 10; // the tube's width, in world units
const BEND = 14; // the radius of a bend, on the screen
const STEPS = 8; // samples round one bend
const COLLAR = { long: 4.5, wide: 1.45 }; // wide is a share of the tube's half width
const HEAD = { long: 2.6, wide: 1.05, after: 1.5 };
const HIDDEN = 16; // the most of an end that a part may hide and the collar still moves out to its edge
const SHORT = 8; // the most an end may stop before its part and still be taken to it
const SLANT = 0.45; // a face's edge closer to the tube's own line than this is not followed
const LIGHT = [-0.35, -0.94]; // from the upper left, on the screen

const towards = ([ax, ay], [bx, by], far) => {
  const long = Math.hypot(bx - ax, by - ay) || 1;
  return [ax + ((bx - ax) * far) / long, ay + ((by - ay) * far) / long];
};
const gap = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** The path with its corners rounded, each sample with its half width. */
function rounded(path, halves) {
  const points = path.filter((p, i) => !i || gap(p, path[i - 1]) > 0.05);
  const wide = halves.filter((_, i) => !i || gap(path[i], path[i - 1]) > 0.05);
  const out = [[...points[0], wide[0]]];
  for (let i = 1; i < points.length - 1; i += 1) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const far = Math.min(BEND, gap(a, b) / 2, gap(b, c) / 2);
    const [from, to] = [towards(b, a, far), towards(b, c, far)];
    for (let n = 0; n <= STEPS; n += 1) {
      const t = n / STEPS;
      const at = [0, 1].map((k) => (1 - t) ** 2 * from[k] + 2 * t * (1 - t) * b[k] + t ** 2 * to[k]);
      out.push([...at, wide[i]]);
    }
  }
  out.push([...points.at(-1), wide.at(-1)]);
  return out.filter((p, i) => !i || gap(p, out[i - 1]) > 0.05);
}

/** The same line with `count` samples, the longest stretches halved: a move needs as many at both ends. */
function filled(samples, count) {
  const out = [...samples];
  while (out.length < count && out.length > 1) {
    const i = out.slice(1).reduce((best, p, n) => (gap(out[n], p) > gap(out[best], out[best + 1]) ? n : best), 0);
    out.splice(i + 1, 0, out[i].map((value, k) => (value + out[i + 1][k]) / 2));
  }
  return out;
}

/** The point this far along the samples from their start, with its half width, and the samples after it. */
function cut(samples, far) {
  let left = far;
  for (let i = 1; i < samples.length; i += 1) {
    const long = gap(samples[i - 1], samples[i]);
    if (long >= left) {
      const at = [0, 1, 2].map((k) => samples[i - 1][k] + ((samples[i][k] - samples[i - 1][k]) * left) / (long || 1));
      return { at, rest: [at, ...samples.slice(i).filter((p) => gap(p, at) > 0.05)] };
    }
    left -= long;
  }
  return { at: samples.at(-1), rest: [samples.at(-1)] };
}

/** How far inside a convex outline a point is; 0 or less on it or outside. */
function depth([x, y], outline) {
  const sides = outline.map(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length];
    return ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / (Math.hypot(bx - ax, by - ay) || 1);
  });
  return Math.max(Math.min(...sides), Math.min(...sides.map((side) => -side)));
}

/** An end that stops short of its part, carried on in its own direction to the part's edge. */
function reached(samples, outline) {
  const [first, second] = samples;
  for (let far = 0.5; far <= SHORT; far += 0.5) {
    const at = towards(first, second, -far);
    if (depth(at, outline) > -0.3) return [[...at, first[2]], ...samples.slice(1)];
  }
  return samples;
}

/**
 * An end that a part hides starts where the pipe comes out from behind it, so that its collar shows; one that stops
 * short is carried on to the part.
 */
function joined(samples, outline) {
  if (!outline?.length || samples.length < 2) return samples;
  if (depth(samples[0], outline) < -0.6) return reached(samples, outline);
  if (depth(samples[0], outline) <= 0.6) return samples;
  for (let far = 0.5; far <= HIDDEN; far += 0.5) {
    const found = cut(samples, far);
    if (depth(found.at, outline) <= 0.6 && found.rest.length > 1) return found.rest;
  }
  return samples;
}

const directions = (samples) => samples.map((_, i) => {
  const [a, b] = [samples[Math.max(0, i - 1)], samples[Math.min(samples.length - 1, i + 1)]];
  const long = gap(a, b) || 1;
  return [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
});

const open = (points) => `M${points.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' L')}`;

const unit = ([ax, ay], [bx, by]) => {
  const long = Math.hypot(bx - ax, by - ay) || 1;
  return [(bx - ax) / long, (by - ay) / long];
};
const cross = ([ax, ay], [bx, by]) => ax * by - ay * bx;

/** How far a point is from the stretch between two others. */
function off([x, y], [ax, ay], [bx, by]) {
  const long = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = long ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
  return Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y);
}

/**
 * The line of the face the pipe meets at its first sample: the nearest edge of the part's outline that crosses it,
 * or else square to the tube.
 */
function faceAt(samples, outline, given) {
  const along = unit(samples[0], samples[1] ?? samples[0]);
  const square = [-along[1], along[0]];
  const edges = (outline ?? []).map((a, i) => [a, outline[(i + 1) % outline.length]])
    .filter(([a, b]) => Math.abs(cross(unit(a, b), along)) >= SLANT && off(samples[0], a, b) <= 1.5)
    .sort((a, b) => off(samples[0], ...a) - off(samples[0], ...b));
  const edge = given ?? (edges.length ? unit(...edges[0]) : square);
  const face = Math.abs(cross(edge, along)) >= SLANT ? edge : square;
  // The same way round as `square`, so that left stays left.
  const way = face[0] * square[0] + face[1] * square[1] < 0 ? [-face[0], -face[1]] : face;
  return { way, along, spread: 1 / Math.abs(cross(way, along)) };
}

/** A collar flush on the face at the first sample. */
function collar(samples, { way, along, spread }) {
  const r = samples[0][2];
  const long = Math.min((COLLAR.long * r) / 5, gap(samples[0], samples.at(-1)) || 1);
  const half = r * COLLAR.wide * spread;
  const corner = (out, side) => [0, 1].map((k) => samples[0][k] + along[k] * out + way[k] * half * side);
  return `<polygon class="collar" points="${pointList([corner(0, 1), corner(long, 1), corner(long, -1), corner(0, -1)])}"/>`;
}

/** An arrow head on the tube, its tip just short of the collar at the first sample. */
function head(samples) {
  const r = samples[0][2];
  const tip = cut(samples, (COLLAR.long * r) / 5 + HEAD.after).at;
  const base = cut(samples, (COLLAR.long * r) / 5 + HEAD.after + HEAD.long * r).at;
  const long = gap(base, tip) || 1;
  const [nx, ny] = [-(tip[1] - base[1]) / long, (tip[0] - base[0]) / long];
  const half = r * HEAD.wide;
  return `<polygon class="head" style="stroke:none" points="${pointList([tip,
    [base[0] + nx * half, base[1] + ny * half], [base[0] - nx * half, base[1] - ny * half]])}"/>`;
}

/**
 * The pieces of one pipe along a screen path: `halves` its half width at each point of the path, `heads` 1 for a
 * head at the far end and 2 for one at each, `outlines` the screen outline of the part at each end. The body has
 * the class `way`: the page turns it `on` where a stop lights both ends.
 */
export function pipe(path, { halves, heads, outlines = [], edges = [] }) {
  let samples = rounded(path, halves);
  samples = joined(samples, outlines[0]);
  samples = joined([...samples].reverse(), outlines[1]).reverse();
  samples = filled(samples, 2 + (path.length - 2) * (STEPS + 1));
  const backwards = [...samples].reverse();
  const faces = [faceAt(samples, outlines[0], edges[0]), faceAt(backwards, outlines[1], edges[1])];
  const ways = directions(samples);
  const sides = samples.map(([x, y, r], i) => {
    const [nx, ny] = [-ways[i][1], ways[i][0]];
    const lit = nx * LIGHT[0] + ny * LIGHT[1];
    const off = (share) => [x + nx * r * share, y + ny * r * share];
    return { left: off(1), right: off(-1), shine: off(0.46 * lit), shade: off(-0.66 * lit) };
  });
  // Each end of the body is cut along its face. At the far end the tube's direction is reversed, so its sides swap.
  for (const [at, face, turn] of [[0, faces[0], 1], [sides.length - 1, faces[1], -1]]) {
    const [x, y, r] = samples[at];
    const half = r * face.spread * turn;
    sides[at].left = [x + face.way[0] * half, y + face.way[1] * half];
    sides[at].right = [x - face.way[0] * half, y - face.way[1] * half];
  }
  const row = (side) => sides.map((s) => s[side]);
  const r = sides.length && samples[0][2];
  const stroke = (name, side, share) => `<path class="${name}" style="stroke-width:${f1(r * share)}" d="${open(row(side))}"/>`;
  return [
    `<path class="way" d="${open([...row('left'), ...row('right').reverse()])} Z"/>`,
    stroke('shade', 'shade', 0.44),
    stroke('shine', 'shine', 0.4),
    collar(samples, faces[0]), collar(backwards, faces[1]),
    head(backwards), heads > 1 ? head(samples) : '',
  ].join('');
}
