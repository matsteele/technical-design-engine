// Where a name is covered and nothing may be pushed, the name moves on its own face, then takes a smaller size.
import { hull, meets, segments } from './lines.js';
import { cloudFace, footOf } from './shapes.js';
import { bodyOf } from './phase-art.js';
import { paint } from './turned-paint.js';
import { PITCH, nameCorners, nameOf, sizeOf } from './turned-world.js';

const SMALLEST = 13; // the size of the words of the lines: a name goes no lower
const SHIFTS = [0, -0.5, 0.5, -1, 1]; // shares of the room left and right of the name
const EDGE = 4;
const INSIDE = 1; // a name keeps this far inside a round shape's outline, on the screen
const STEP = 4; // and is tried this far apart on it
const REACH = 48;

/** What lies over a name, or lies under it and should not: boxes and legs over it, figures under it. */
function over({ solids, strokes, names }, name) {
  const quad = name.points;
  const boxes = solids.filter((solid) => (solid.order > name.order || solid.figure) && meets(quad, solid.points));
  const legs = strokes.filter((stroke) => stroke.order > name.order && stroke.id.startsWith('leg ') && meets(quad, stroke.points));
  const others = names.filter((other) => other.id !== name.id && meets(quad, other.points));
  return [...boxes, ...legs, ...others];
}

/** A pipe across a name is worth a move too, though less than a box on it. */
const pipes = ({ strokes }, name) => strokes.filter((stroke) => stroke.from && !stroke.quiet && !stroke.id.startsWith('leg ')
  && stroke.order > name.order && meets(name.points, stroke.points)).length;

const round = (node) => node.form === 'cloud' || node.form === 'cylinder';

const within = ([x, y], points) => points.reduce((inside, a, i) => {
  const b = points[(i + 1) % points.length];
  return (a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) ? !inside : inside;
}, false);

/** How far a point stands from an outline, on the screen. */
const away = ([x, y], points) => Math.min(...segments([...points, points[0]]).map(([[ax, ay], [bx, by]]) => {
  const long = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = long ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
  return Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y);
}));

/** What a round shape shows of itself at strength `s`: its outline, and the cap that a name must stay off. */
function shownOf(node, camera, s) {
  const at = (p) => camera.at(...p, s);
  if (node.form === 'cloud') return { outline: cloudFace(node).map(at) };
  const foot = footOf(node);
  const cap = foot.map(([x, y]) => at([x, y, node.z1]));
  return { outline: hull([...foot.map(at), ...cap]), cap };
}

/**
 * The least distance of a round shape's name inside what the shape shows, over these strengths: under 0 where it
 * runs past the outline or onto the cap.
 */
export function clearance({ camera }, node, keys) {
  const corners = nameCorners(nameOf(node));
  return Math.min(...keys.flatMap((s) => {
    const { outline, cap } = shownOf(node, camera, s);
    const quad = corners.map((p) => camera.at(...p, s));
    const samples = quad.flatMap((a, i) => {
      const b = quad[(i + 1) % 4];
      return Array.from({ length: 12 }, (_, k) => a.map((value, j) => value + (k / 12) * (b[j] - value)));
    });
    return samples.map((p) => Math.min(
      (within(p, outline) ? 1 : -1) * away(p, outline),
      cap ? (within(p, cap) ? -1 : 1) * away(p, cap) : Infinity,
    ));
  }));
}

const outside = (found, node, keys) => round(node) && clearance(found, node, keys) < INSIDE;

/** A warning for each name that no place could keep inside its cloud or cylinder. */
export const spilling = (found, keys) => found.shown.filter((node) => outside(found, node, keys)).map((node) => (
  `the name of '${node.id}', "${node.lines.join(' ')}", runs out of its ${node.form}: shorten it`));

/** Every name of the pictures at these strengths that something covers, as [name, coverer]. */
export function hidden(found, keys) {
  return keys.flatMap((s) => {
    const { model } = paint(found, s);
    return model.names.flatMap((name) => over(model, name).map((by) => [name, by]));
  });
}

/** How badly the name of one part stands: 10 for each thing over it in any picture, 1 for each pipe. */
function score(found, keys, id) {
  return (outside(found, found.context.nodes.get(id), keys) ? 100 : 0) + keys.reduce((sum, s) => {
    const { model } = paint(found, s);
    const name = model.names.find((entry) => entry.id === id);
    return sum + 10 * over(model, name).length + pipes(model, name);
  }, 0);
}

/** The stretch of height a name may stand in: its own front, or the foot of a casing under its window. */
function faceOf(node) {
  const { z0, z1 } = bodyOf(node);
  if (node.form === 'casing') return [z0, z0 + 40];
  if (node.form === 'cloud') return [z0, z0 + 0.85 * (z1 - z0)];
  return [z0, z1];
}

/** Places on the part's face, the usual size first and then smaller ones. */
function places(node) {
  const usual = sizeOf(node);
  return [usual, usual - 1, usual - 2, SMALLEST].filter((size, i, all) => size >= SMALLEST && all.indexOf(size) === i)
    .flatMap((size) => {
      node.fit = { size };
      const { from, to, z } = nameOf(node);
      const [low, high] = faceOf(node);
      const tall = size + PITCH * (node.lines.length - 1);
      const kept = node.shape === 'slab' && node.mark ? 20 : EDGE; // a base's mark stands after its name
      const room = [node.x0 + EDGE - from, node.x1 - kept - to];
      const rise = [...new Set([0, high - 1 - tall / 2 - z, low + 1 + tall / 2 - z].map(Math.round))];
      const across = [...new Set(SHIFTS.map((share) => Math.round(Math.abs(share) * (share < 0
        ? Math.min(0, room[0]) : Math.max(0, room[1])))))];
      return rise.flatMap((dz) => across.map((dx) => ({ size, dx, dz })));
    });
}

/** A name of one line broken at the space nearest its middle, or null. */
function halved([name, more]) {
  if (more !== undefined) return null;
  const spaces = [...name.matchAll(/ /g)].map(({ index }) => index);
  if (!spaces.length) return null;
  const at = spaces.reduce((best, i) => (Math.abs(i - name.length / 2) < Math.abs(best - name.length / 2) ? i : best));
  return [name.slice(0, at), name.slice(at + 1)];
}

/**
 * Places for the name of a round shape that lie wholly inside it: the usual size first and then smaller ones, and
 * only then on two lines; of one size, the nearest to where it would stand.
 */
function* roundPlaces(found, node, keys) {
  const usual = sizeOf(node);
  const sizes = [usual, usual - 1, usual - 2, SMALLEST].filter((size, i, all) => size >= SMALLEST && all.indexOf(size) === i);
  const steps = Array.from({ length: (2 * REACH) / STEP + 1 }, (_, i) => i * STEP - REACH);
  const tries = steps.flatMap((dx) => steps.map((dz) => [dx, dz])).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  for (const lines of [node.lines, halved(node.lines)].filter(Boolean)) {
    for (const size of sizes) {
      for (const [dx, dz] of tries) {
        const fit = { size, dx, dz };
        Object.assign(node, { lines, fit });
        if (clearance(found, node, keys) >= INSIDE) yield { lines, fit };
      }
    }
  }
}

/** Move each covered name, and each that runs past its round shape, to the clearest place its face has. */
export function fitNames(found, keys, only = () => true) {
  for (let pass = 0; pass < 2; pass += 1) {
    const bad = new Set(keys.flatMap((s) => {
      const { model } = paint(found, s);
      return model.names.filter((name) => {
        const node = found.context.nodes.get(name.id);
        return only(node) && (over(model, name).length || pipes(model, name) || outside(found, node, keys));
      }).map((name) => name.id);
    }));
    for (const id of bad) {
      const node = found.context.nodes.get(id);
      const was = { lines: node.lines, fit: node.fit };
      let [best, least] = [was, score(found, keys, id)];
      const tried = round(node) ? roundPlaces(found, node, keys) : places(node).map((fit) => ({ lines: was.lines, fit }));
      for (const place of tried) {
        if (!least) break;
        Object.assign(node, place);
        const got = score(found, keys, id);
        if (got < least) [best, least] = [{ ...place }, got];
        Object.assign(node, { lines: was.lines }); // the next try starts from the name as it was
      }
      Object.assign(node, best);
    }
  }
}

/** The names of round shapes, where the rest of a layout is pushed about and not fitted. */
export const fitRound = (found, keys) => fitNames(found, keys, round);

/** Whether the name of the leftmost base is covered: the one name a longer base can clear. */
export function firstHidden(found, keys) {
  const [first] = found.shown.filter((node) => node.shape === 'slab' && node.z0 === 0).sort((a, b) => a.x0 - b.x0);
  return Boolean(first) && hidden(found, keys).some(([name]) => name.id === first.id);
}
