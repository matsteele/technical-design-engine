// The one projection every part of the drawing shares, and small helpers for writing SVG.
import { f1 } from './fmt.js';
import { PRIMITIVES } from './marks.js';

export const K = 0.45; // the one tilt: depth goes right
export const M = 0.7; //  and up

/**
 * A parallel projection, x along the row, y back, z up: depth goes `k` right and `m` up. The layout asks it what
 * hides what. 0 - m keeps the flat picture free of -0.
 */
export const parallel = (k, m) => ({ K: k, M: m, project: (x, y, z = 0) => [x + k * y, (0 - m) * y - z] });
export const PARALLEL = parallel(K, M);
export const { project } = PARALLEL;

// The turning view's camera: a true perspective at strength 1, and at 0 the parallel projection from the same side.
export const TURN = (36.08 * Math.PI) / 180; // the row runs away from the picture plane; its right end is nearer
export const DROP = 0.361; // the sightline falls this much for one unit forward
export const SPREAD = 0.24; // the far end of the floor is drawn no smaller than 1 / (1 + SPREAD) of the middle
const NEAREST = 900; // the eye comes no nearer than this, so that a small drawing is not distorted

/** The least size a world unit along the row is drawn at: a gap for free words is divided by it. */
export const NARROWEST = Math.cos(TURN) / (1 + SPREAD);

/** A name painted on an upright front needs this much of it, line by line. */
export const nameHigh = (lines) => 19 * lines.length + 25;

/** The settled view is this one stretched and sheared, so what it hides, the settled view hides. */
export const TURNED = parallel(Math.tan(TURN), DROP / Math.cos(TURN));

/**
 * The camera over a floor with these corners. `at(x, y, z, s)` is the screen point at strength `s`, `scale` the
 * size there of one unit, and `under` the floor point [x, y] that a screen point shows. The middle of the floor
 * keeps its place and size at every strength.
 */
export function camera(corners) {
  const mid = (i) => (Math.min(...corners.map((p) => p[i])) + Math.max(...corners.map((p) => p[i]))) / 2;
  const [cx, cy] = [mid(0), mid(1)];
  const [sin, cos] = [Math.sin(TURN), Math.cos(TURN)];
  const across = (x, y) => (x - cx) * cos + (y - cy) * sin;
  const away = (x, y) => (y - cy) * cos - (x - cx) * sin;
  const distance = Math.max(Math.max(...corners.map(([x, y]) => Math.abs(away(x, y)))) / SPREAD, NEAREST);
  const scale = (x, y, s) => 1 / (1 + (s * away(x, y)) / distance);
  return {
    distance,
    scale,
    at(x, y, z = 0, s = 1) {
      const size = scale(x, y, s);
      return [across(x, y) * size, -(z + DROP * away(x, y)) * size];
    },
    under([X, Y], s = 1) {
      const v = -Y / (DROP + (s * Y) / distance);
      const u = X * (1 + (s * v) / distance);
      return [cx + u * cos - v * sin, cy + u * sin + v * cos];
    },
  };
}
export const pointList = (points) => points.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' ');
export const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

const MARK_ASPECT = 3; // a mark is drawn in the middle of a face, no wider than this many times its depth
const TURN_ASPECT = 1.5; // a turning mark is narrower, so that its swing stays off the name
const DOT = 2.6;
const SMALL_DOT = 1.5;
const HEAD = 6;

/** Styles of the marks, written into a drawing that has one. */
export const ART_STYLE = `.drawing g.art *{fill:none;stroke:var(--ink,#23272b);stroke-width:1.2;stroke-dasharray:none;stroke-linejoin:round}
.drawing g.art .paper{fill:var(--paper,#fff)} .drawing g.art .soft{fill:var(--side,#d5d5cf)} .drawing g.art .ink{fill:var(--ink,#23272b)}
.drawing g.art .thin{stroke-width:.8} .drawing g.art .bold{stroke-width:2.4}
.drawing .focus g.art *{stroke:var(--focus-ink,#fff)} .drawing .focus g.art .paper{fill:var(--focus-top,#465463)}
.drawing .focus g.art .soft{fill:var(--focus-side,#2b343f)} .drawing .focus g.art .ink{fill:var(--focus-ink,#fff)}`;

// The rules of the newer words, each written only into a drawing whose marks use it.
const LIT_ART = '.drawing g.view .lit-item g.art';
const FOCUS_ART = '.drawing .focus g.art';
const WORD_STYLE = {
  shade: [
    '.drawing g.art .shade{fill:var(--mark-shade,color-mix(in srgb,var(--side,#d5d5cf) 65%,var(--ink,#23272b)))}',
    `${FOCUS_ART} .shade{fill:color-mix(in srgb,var(--focus-ink,#fff) 40%,var(--focus-top,#465463))}`,
    `${LIT_ART} .shade{fill:color-mix(in srgb,var(--lit,#c25a00) 70%,var(--paper,#fff))}`,
  ],
  wash: [
    '.drawing g.art .wash{fill:var(--side,#d5d5cf);fill-opacity:.4}',
    `${FOCUS_ART} .wash{fill:var(--focus-side,#2b343f);fill-opacity:.5}`,
    `${LIT_ART} .wash{fill:var(--lit,#c25a00);fill-opacity:.2}`,
  ],
  hair: ['.drawing g.art .hair{stroke-width:.25}'],
  expected: [
    '.drawing g.art .expected{stroke-dasharray:3 2.5;stroke-width:.8}',
    '.drawing g.art .expected.bold{stroke-dasharray:6 3.5;stroke-width:2.4}',
    '.drawing g.art polygon.expected{stroke-dasharray:2.5 2}',
  ],
};

/** The styles a drawing with marks needs, by the words its marks use. */
export function artStyle(markup) {
  const used = (word) => new RegExp(`<(?:polygon|polyline|circle|path) class="(?:[^"]* )?${word}[ "]`).test(markup);
  return [ART_STYLE, ...Object.entries(WORD_STYLE).filter(([word]) => used(word)).flatMap(([, rules]) => rules)].join('\n');
}

/** A top face of a box: u along it, v towards its far edge, h up, as a share of its depth. */
export const topFace = ({ x0, x1, y0, y1, z }, to = project) => ({
  wide: x1 - x0, deep: y1 - y0, at: (u, v, h = 0) => to(x0 + u * (x1 - x0), y0 + v * (y1 - y0), z + h * (y1 - y0)),
});

/** A front face of a box: u along it, v up it, h out of it towards the reader. */
export const frontFace = ({ x0, x1, y, z0, z1 }, to = project) => ({
  wide: x1 - x0, deep: z1 - z0, at: (u, v, h = 0) => to(x0 + u * (x1 - x0), y - h * (z1 - z0), z0 + v * (z1 - z0)),
});

/** The right side of a box: u back along it, v up it, h out of it to the right. */
export const sideFace = ({ x1, y0, y1, z0, z1 }, to = project) => ({
  wide: y1 - y0, deep: z1 - z0, at: (u, v, h = 0) => to(x1 + h * (z1 - z0), y0 + u * (y1 - y0), z0 + v * (z1 - z0)),
});

/** The stretch of a face `share` of it wide, in its middle: what a mark is drawn on. It keeps its size. */
function stretch(face, share = 1) {
  const at = (u, v, h) => face.at((1 - share) / 2 + u * share, v, h);
  return Object.assign(at, { wide: face.wide * share, deep: face.deep });
}

/** The middle of a face, where a mark goes. */
const middleOf = (face, aspect = MARK_ASPECT) => stretch(face, Math.min(1, (aspect * face.deep) / face.wide));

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

const ROUND_STEPS = 12;
const ROUND_RINGS = [0.62, 0.3]; // of its height
const TURNS = 48; // how finely the two sides of a round thing are looked for

/**
 * A small upright cylinder: its wall, two rings round it and its lid. r is a share of the width, h of the depth.
 * The same elements with the same counts of points in every projection.
 */
function round(at, [u, v, r, h], words) {
  const deep = (r * at.wide) / at.deep;
  const on = (angle, level) => at(u + r * Math.cos(angle), v + deep * Math.sin(angle), level);
  const angles = Array.from({ length: TURNS }, (_, i) => (i * 2 * Math.PI) / TURNS);
  const across = angles.map((angle) => on(angle, h)[0]);
  const from = angles[across.indexOf(Math.min(...across))];
  const to = angles[across.indexOf(Math.max(...across))];
  // Of the two ways from one side to the other, the one nearer the reader is the lower one on the screen.
  const one = (to - from + 2 * Math.PI) % (2 * Math.PI);
  const way = [one, one - 2 * Math.PI].sort((a, b) => on(from + b / 2, h)[1] - on(from + a / 2, h)[1])[0];
  const arc = (level) => Array.from({ length: ROUND_STEPS + 1 }, (_, i) => on(from + (way * i) / ROUND_STEPS, level));
  const toned = words.some((word) => !['hair', 'thin', 'bold'].includes(word)) ? words : [...words, 'paper'];
  return polygon([...arc(0), ...arc(h).reverse()], toned)
    + ROUND_RINGS.map((share) => polyline(arc(h * share), ['thin'])).join('')
    + polygon(angles.filter((_, i) => i % 4 === 0).map((angle) => on(angle, h)), toned);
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
  round,
  dot: (at, [u, v], words) => {
    const [x, y] = at(u, v);
    const radius = words.includes('small') ? SMALL_DOT : DOT;
    return `<circle${attrs(words.filter((word) => word !== 'small'))} cx="${f1(x)}" cy="${f1(y)}" r="${radius}"/>`;
  },
  person: (at, [u, v], words) => {
    const [x, y] = at(u, v);
    return `<path${attrs(words)} d="M${f1(x - 6)},${f1(y)} q0,-9 6,-9 q6,0 6,9 z"/>`
      + `<circle${attrs(words)} cx="${f1(x)}" cy="${f1(y - 13)}" r="3.5"/>`;
  },
};

const taken = (kind) => (PRIMITIVES[kind].points ? 1 : PRIMITIVES[kind].numbers);

const drawn = (at, primitives) => primitives
  .map(([kind, ...rest]) => DRAW[kind](at, rest.slice(0, taken(kind)), rest.slice(taken(kind)))).join('');

/** What a turning mark carries: its part, the processes that use it, and its hinge, its first dot or its middle. */
function hinge(at, primitives, { part, by }) {
  const [u, v] = primitives.find(([kind]) => kind === 'dot')?.slice(1, 3) ?? [0.5, 0.5];
  const [x, y] = at(u, v);
  return ` data-turn="${part}" data-turn-by="${by.join(' ')}" style="transform-origin:${f1(x)}px ${f1(y)}px"`;
}

/** A mark drawn in the middle of a face. `turn`, for one that moves, is {part, by}. */
export function drawMark(face, primitives, turn) {
  const at = middleOf(face, turn ? TURN_ASPECT : MARK_ASPECT);
  return `<g class="art"${turn ? hinge(at, primitives, turn) : ''}>${drawn(at, primitives)}</g>`;
}

/** A mark stretched over the whole of a face, as on an upright board. */
export const drawFace = (face, primitives) => `<g class="art">${drawn(stretch(face), primitives)}</g>`;

/**
 * A mark on the whole of a block's faces: its right side, its top and its front, each with the list the mark
 * has for it. `block` is {x0, x1, y0, y1, z0, z1}, `to` the projection.
 */
export function drawBlockMark(block, mark, to = project) {
  const top = topFace({ ...block, z: block.z1 }, to);
  const front = frontFace({ ...block, y: block.y0 }, to);
  const faces = [[sideFace(block, to), mark.side], [top, mark], [front, mark.front]];
  return `<g class="art">${faces.map(([face, list]) => (list ? drawn(stretch(face), list) : '')).join('')}</g>`;
}
