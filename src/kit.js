// The one projection every part of the drawing shares, and small helpers for writing SVG.
import { f1 } from './fmt.js';
import { PRIMITIVES } from './marks.js';

export const K = 0.45; // the one tilt: depth goes right
export const M = 0.7; //  and up

/** World to screen: x along the row, y back, z up. */
export const project = (x, y, z = 0) => [x + K * y, (0 - M) * y - z];
export const pointList = (points) => points.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' ');
export const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

const MARK_ASPECT = 3; // a mark is drawn in the middle of a face, no wider than this many times its depth
const DOT = 2.6;
const HEAD = 6;

/** Styles of the marks, written into a drawing that has one. */
export const ART_STYLE = `.drawing g.art *{fill:none;stroke:var(--ink,#23272b);stroke-width:1.2;stroke-dasharray:none;stroke-linejoin:round}
.drawing g.art .paper{fill:var(--paper,#fff)} .drawing g.art .soft{fill:var(--side,#d5d5cf)} .drawing g.art .ink{fill:var(--ink,#23272b)}
.drawing g.art .thin{stroke-width:.8} .drawing g.art .bold{stroke-width:2.4}
.drawing .focus g.art *{stroke:var(--focus-ink,#fff)} .drawing .focus g.art .paper{fill:var(--focus-top,#465463)}
.drawing .focus g.art .soft{fill:var(--focus-side,#2b343f)} .drawing .focus g.art .ink{fill:var(--focus-ink,#fff)}`;

/** A top face of a box: u along it, v towards its far edge, h up, as a share of its depth. */
export const topFace = ({ x0, x1, y0, y1, z }) => ({
  wide: x1 - x0, deep: y1 - y0, at: (u, v, h = 0) => project(x0 + u * (x1 - x0), y0 + v * (y1 - y0), z + h * (y1 - y0)),
});

/** A front face of a box: u along it, v up it, h out of it towards the reader. */
export const frontFace = ({ x0, x1, y, z0, z1 }) => ({
  wide: x1 - x0, deep: z1 - z0, at: (u, v, h = 0) => project(x0 + u * (x1 - x0), y - h * (z1 - z0), z0 + v * (z1 - z0)),
});

/** The middle of a face, where a mark goes. */
function middleOf(face) {
  const share = Math.min(1, (MARK_ASPECT * face.deep) / face.wide);
  return (u, v, h) => face.at((1 - share) / 2 + u * share, v, h);
}

const attrs = (words) => (words.length ? ` class="${words.join(' ')}"` : '');
const polygon = (points, words) => `<polygon${attrs(words)} points="${pointList(points)}"/>`;
const polyline = (points, words) => `<polyline${attrs(words)} points="${pointList(points)}"/>`;

/** A filled head at the last point of a line. */
function head(points) {
  const [[ax, ay], [bx, by]] = [points.at(-2), points.at(-1)];
  const size = Math.hypot(bx - ax, by - ay) || 1;
  const [dx, dy] = [(bx - ax) / size, (by - ay) / size];
  const [x, y] = [bx - dx * HEAD, by - dy * HEAD];
  return polygon([[bx, by], [x + dy * 3, y - dx * 3], [x - dy * 3, y + dx * 3]], ['ink']);
}

/** The faces of a small box standing on a face that can be seen: its right side, its top and its front. */
function smallBox(at, [u0, v0, u1, v1, h], words) {
  const faces = [
    [at(u1, v0), at(u1, v1), at(u1, v1, h), at(u1, v0, h)],
    [at(u0, v0, h), at(u1, v0, h), at(u1, v1, h), at(u0, v1, h)],
    [at(u0, v0), at(u1, v0), at(u1, v0, h), at(u0, v0, h)],
  ];
  const toned = words.includes('ink') || words.includes('soft') ? words : [...words, 'paper'];
  return faces.map((points) => polygon(points, toned)).join('');
}

/** One primitive of a mark as SVG, on a face. */
const DRAW = {
  line: (at, [points], words) => polyline(points.map((p) => at(...p)), words),
  poly: (at, [points], words) => polygon(points.map((p) => at(...p)), words),
  arrow: (at, [points], words) => {
    const screen = points.map((p) => at(...p));
    return polyline(screen, words) + head(screen);
  },
  rect: (at, [u0, v0, u1, v1], words) => polygon([at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], words),
  box: smallBox,
  dot: (at, [u, v], words) => {
    const [x, y] = at(u, v);
    return `<circle${attrs(words)} cx="${f1(x)}" cy="${f1(y)}" r="${DOT}"/>`;
  },
  person: (at, [u, v], words) => {
    const [x, y] = at(u, v);
    return `<path${attrs(words)} d="M${f1(x - 6)},${f1(y)} q0,-9 6,-9 q6,0 6,9 z"/>`
      + `<circle${attrs(words)} cx="${f1(x)}" cy="${f1(y - 13)}" r="3.5"/>`;
  },
};

const taken = (kind) => (PRIMITIVES[kind].points ? 1 : PRIMITIVES[kind].numbers);

/** A mark drawn in the middle of a face. */
export function drawMark(face, primitives) {
  const at = middleOf(face);
  const body = primitives.map(([kind, ...rest]) => DRAW[kind](at, rest.slice(0, taken(kind)), rest.slice(taken(kind))));
  return `<g class="art">${body.join('')}</g>`;
}
