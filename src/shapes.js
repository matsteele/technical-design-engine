// The part shapes of the turning view. Each draws inside its part's box, which stays its footprint for layout, names
// and hiding. A shape writes the same elements at both strengths, so that one view can become the other: nothing
// here asks the camera which faces show.
import { TURNED, escape, frontFace, topFace } from './kit.js';
import { BESIDE_LIT, MARK, TURNED_FILLS } from './look.js';

/** The height a shape needs, where the plain box of its row would be too low. */
export const SHAPE_HIGH = { store: 100, casing: 100, files: 60, tray: 52, cylinder: 56, cloud: 60 };
/** And the width: figures with something beside them need more than a name. */
export const SHAPE_WIDE = { team: 132, judge: 132, connector: 112 };
export const SHAPES = ['store', 'casing', 'tray', 'files', 'cylinder', 'cloud', 'screen', 'person', 'team', 'judge', 'connector'];
const RING = 24;
const BACK = 28; // how far a cloud is pushed back
const WINDOW_FROM = 44; // a casing keeps this much of its front, from the foot, for its name

const AWAY = [-TURNED.K, 1, -TURNED.M]; // a step along this goes away from the reader
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a, b) => a.map((value, i) => value + b[i]);
const sub = (a, b) => a.map((value, i) => value - b[i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** The foot of a round shape on the floor, in the world. */
export function footOf({ form, x0, x1, y0, y1, z0 }) {
  if (form === 'cloud') {
    const [cx, half, y] = [(x0 + x1) / 2, 0.43 * (x1 - x0), (y0 + y1) / 2 - BACK / 2];
    return [[cx - half, y, z0], [cx + half, y, z0], [cx + half, y + BACK, z0], [cx - half, y + BACK, z0]];
  }
  if (form !== 'cylinder') return null;
  const [cx, cy, rx, ry] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2];
  return Array.from({ length: RING }, (_, i) => {
    const turn = (i / RING) * 2 * Math.PI;
    return [cx + rx * Math.cos(turn), cy + ry * Math.sin(turn), z0];
  });
}

/** The face of a cloud that bears its name, as its outline in the world. */
export const cloudFace = (node) => lobes(node, (node.y0 + node.y1) / 2 - BACK / 2);

/** Where the part's top is, in the world: the outline of its box at its full height, or of a cylinder's cap. */
export function topOf(node) {
  const { x0, x1, y0, y1, z1 } = node;
  const round = node.form === 'cylinder' && footOf(node).map(([x, y]) => [x, y, z1]);
  return round || [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
}

const within = (value, low, high) => Math.max(low, Math.min(high, value));
/** How far behind the depth `y` the upper back edge of a cloud stands. */
const cloudBack = ({ y0, y1 }, y) => (y0 + y1) / 2 + BACK / 2 - y;

/** The x of a leg that wants to stand at `x`, at the depth `y`: moved in until a round top is under it. */
export function legX(node, x, y) {
  const [cx, half] = [(node.x0 + node.x1) / 2, (node.x1 - node.x0) / 2];
  if (node.form === 'cylinder') {
    const [cy, ry] = [(node.y0 + node.y1) / 2, (node.y1 - node.y0) / 2];
    const chord = half * Math.sqrt(Math.max(0, 1 - ((y - cy) / ry) ** 2)) - 3;
    return within(x, cx - chord, cx + chord);
  }
  if (node.form !== 'cloud') return x;
  // On the back edge of the cloud, left of its middle, as the settled view shows it from the leg's depth.
  return within(x - node.x0 + cx - 0.3 * half, cx - 0.6 * half, cx) + TURNED.K * cloudBack(node, y);
}

/** The height a leg standing at (x, y) ends on: a cloud's upper edge, elsewhere the part's full height. */
export function topAt(node, x, y) {
  if (node.form !== 'cloud') return node.z1;
  const back = cloudBack(node, y);
  const edge = lobes(node, 0).slice(1, -1);
  const at = within(x - TURNED.K * back, edge[0][0], edge.at(-1)[0]);
  const i = Math.max(1, edge.findIndex(([px]) => px >= at));
  const [[ax, , az], [bx, , bz]] = [edge[i - 1], edge[i]];
  return az + ((at - ax) / (bx - ax || 1)) * (bz - az) + TURNED.M * back;
}

/** The outline of a cloud, standing upright on the plane `y`. */
function lobes({ x0, x1, z0, z1 }, y) {
  const [cx, half, high] = [(x0 + x1) / 2, (x1 - x0) / 2, z1 - z0];
  const up = Array.from({ length: 37 }, (_, i) => {
    const turn = (i / 36) * Math.PI;
    const reach = 0.84 + 0.16 * Math.cos(turn * 3 - Math.PI / 2) ** 2;
    return [cx - half * reach * Math.cos(turn), y, z0 + 10 + (high - 10) * reach * Math.sin(turn)];
  });
  return [[cx - half * 0.86, y, z0], ...up, [cx + half * 0.86, y, z0]];
}

/**
 * An outline pushed by `push`: every wall twice, a heavy stroke and then the fill, and then the cap. Only the outer
 * half of the stroke shows, as the edge of the whole. Walls are painted far to near.
 */
function prism(pen, outline, push, cap) {
  const centre = outline.reduce(add).map((value) => value / outline.length);
  const walls = outline.map((a, i) => {
    const b = outline[(i + 1) % outline.length];
    const middle = add(a, b).map((value, k) => (value + push[k]) / 2);
    const normal = cross(sub(b, a), push);
    const outward = dot(normal, sub(add(a, b).map((value) => value / 2), centre)) < 0 ? -1 : 1;
    const [nx, , nz] = normal.map((value) => (outward * value) / (Math.hypot(...normal) || 1));
    const tone = (nz > 0.5 && 'top') || (nx > 0.55 && 'side') || 'front';
    return { tone, depth: dot(middle, AWAY), points: [a, b, add(b, push), add(a, push)] };
  }).sort((a, b) => b.depth - a.depth);
  pen.open('round');
  for (const wall of walls) pen.poly('rim', wall.points);
  for (const wall of walls) pen.poly(`wall ${wall.tone}`, wall.points);
  pen.poly(`cap ${cap.tone}`, cap.points);
  pen.close();
}

/** An upright rectangle on the plane `y`. */
const upright = (x0, x1, y, z0, z1) => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];
const level = (x0, x1, y0, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
/** The wall of a box that runs back, at `x`. */
const along = (x, { y0, y1 }, z0, z1) => [[x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1]];

/** The part's mark standing upright on the plane `y`. */
function standing(pen, node, x0, x1, y, high = 36) {
  if (node.mark) pen.mark(frontFace({ x0, x1, y, z0: node.z1, z1: node.z1 + high }, pen.at), node.mark, 'air');
}

const middles = ({ x0, x1, y0, y1 }) => [(x0 + x1) / 2, (y0 + y1) / 2];

/** Figures in a row about `x`, on the plinth's top. */
function figures(pen, node, x, y, count) {
  for (let i = 0; i < count; i += 1) pen.figure(x + (i - (count - 1) / 2) * 24, y, node.z1);
}

/** A group behind a table or a bench, its mark standing beside it. */
function group(pen, node, count, high) {
  pen.box(node);
  const [cx, cy] = middles(node);
  const x = node.mark ? cx - 20 : cx;
  figures(pen, node, x, cy + 8, count);
  const table = { x0: x - 12 * count - 4, x1: x + 12 * count + 4, y0: cy - 16, y1: cy - 4, z0: node.z1, z1: node.z1 + high };
  pen.box(table);
  standing(pen, node, x + 12 * count + 6, node.x1 - 4, cy - 4);
  return table;
}

const DRAW = {
  /** Three shelves, and the lowest drawer drawn out until it meets the next part. */
  store(pen, node) {
    const { x0, x1, y0, y1, z0, z1 } = node;
    const high = (z1 - z0) / 3;
    for (let i = 0; i < 3; i += 1) pen.box({ x0, x1, y0, y1, z0: z0 + i * high + (i && 2), z1: z0 + (i + 1) * high });
    for (let i = 1; i < 5; i += 1) pen.line([x0 + (i * (x1 - x0)) / 5, y0, z1], [x0 + (i * (x1 - x0)) / 5, y1, z1]);
    const [, cy] = middles(node);
    for (const y of [cy - (y1 - y0) / 6, cy + (y1 - y0) / 6]) pen.line([x0, y, z1], [x1, y, z1]);
    const drawer = { x0: x1, x1: node.dock ?? x1 + 26, y0: cy - 20, y1: cy + 20, z0: z0 + 7, z1: z0 + 27 };
    pen.box(drawer);
    pen.line([drawer.x1, cy - 8, z0 + 17], [drawer.x1, cy + 8, z0 + 17]);
  },
  /** A box with a window on the steps it runs, linked as they run. */
  casing(pen, node) {
    pen.box(node);
    const { x0, x1, y0, z0, z1 } = node;
    const at = (u, v) => [x0 + 8 + u * (x1 - x0 - 16), y0, z0 + WINDOW_FROM + v * (z1 - z0 - WINDOW_FROM - 8)];
    pen.poly('window', [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]);
    for (const [a, b] of [[[0.15, 0.5], [0.6, 0.5]], [[0.62, 0.76], [0.62, 0.24]], [[0.62, 0.76], [0.85, 0.76]], [[0.62, 0.24], [0.85, 0.24]]]) {
      pen.line(at(...a), at(...b));
    }
    for (const [u, v] of [[0.15, 0.5], [0.42, 0.5], [0.85, 0.76], [0.85, 0.24]]) {
      pen.poly('step', [at(u - 0.07, v - 0.11), at(u + 0.07, v - 0.11), at(u + 0.07, v + 0.11), at(u - 0.07, v + 0.11)]);
    }
  },
  /** An open tray and what is being put together in it: a plain, a banded and a gridded block. */
  tray(pen, node) {
    const { x0, x1, y0, y1, z0, z1 } = node;
    pen.poly('front', upright(x0, x1, y1, z0, z1));
    pen.poly('side', along(x0, node, z0, z1));
    pen.poly('top', level(x0, x1, y0, y1, z0 + 5));
    const step = (x1 - x0 - 16) / 3;
    [18, 26, 12].forEach((over, i) => {
      const block = { x0: x0 + 8 + i * step, x1: x0 + 5 + (i + 1) * step, y0: y0 + 16, y1: y1 - 16, z0: z0 + 5, z1: z1 + over };
      pen.box(block);
      for (let k = 1; i === 1 && k < 3; k += 1) pen.line([block.x0, block.y0, z1 + over - 7 * k], [block.x1, block.y0, z1 + over - 7 * k]);
      for (let k = 1; i === 2 && k < 3; k += 1) {
        const x = block.x0 + (k * (block.x1 - block.x0)) / 3;
        pen.line([x, block.y0, block.z1], [x, block.y1, block.z1]);
      }
    });
    pen.poly('front', upright(x0, x1, y0, z0, z1));
    pen.poly('side', along(x1, node, z0, z1));
  },
  /** A box of filed sheets, the newest in front and a little taller. */
  files(pen, node) {
    const { x0, x1, y0, y1, z0, z1 } = node;
    pen.poly('front', upright(x0, x1, y1, z0, z1));
    pen.poly('side', along(x0, node, z0, z1));
    for (let i = 0; i < 5; i += 1) {
      const y = y1 - 14 - (i * (y1 - y0 - 28)) / 4;
      const top = z1 + (i === 4 ? 18 : 12);
      pen.box({ x0: x0 + 7, x1: x1 - 7, y0: y - 1, y1: y + 1, z0: z0 + 10, z1: top });
      const tab = x0 + 10 + i * 13;
      pen.box({ x0: tab, x1: tab + 16, y0: y - 1, y1: y + 1, z0: top, z1: top + 6 });
    }
    pen.poly('front', upright(x0, x1, y0, z0, z1));
    pen.poly('side', along(x1, node, z0, z1));
  },
  cylinder(pen, node) {
    const foot = footOf(node);
    prism(pen, foot, [0, 0, node.z1 - node.z0], { tone: 'top', points: foot.map(([x, y]) => [x, y, node.z1]) });
    if (node.mark) pen.mark(topFace({ x0: node.x0 + 14, x1: node.x1 - 14, y0: node.y0 + 12, y1: node.y1 - 12, z: node.z1 }, pen.at), node.mark, 'top');
  },
  cloud(pen, node) {
    const y = (node.y0 + node.y1) / 2 - BACK / 2;
    const outline = lobes(node, y);
    prism(pen, outline, [0, BACK, 0], { tone: 'front', points: outline });
    if (node.mark) pen.mark(frontFace({ x0: node.x0 + 24, x1: node.x1 - 24, y, z0: (node.z0 + node.z1) / 2 + 4, z1: node.z1 - 12 }, pen.at), node.mark, 'front');
  },
  /** A plinth with the name, and an upright screen that shows the part's mark. */
  screen(pen, node, marks) {
    pen.box(node);
    const { x0, x1, y0, y1, z1 } = node;
    const y = y0 + (y1 - y0) * 0.55;
    const panel = { x0: x0 + 14, x1: x1 - 14, y0: y, y1: y + 6, z0: z1 + 9, z1: z1 + 9 + Math.min(50, (x1 - x0) * 0.4) };
    for (const x of [panel.x0 + 14, panel.x1 - 16]) pen.poly('front', upright(x, x + 2, y + 3, z1, panel.z0));
    pen.box(panel);
    pen.mark(frontFace({ x0: panel.x0 + 5, x1: panel.x1 - 5, y, z0: panel.z0 + 4, z1: panel.z1 - 4 }, pen.at), node.mark ?? marks.list, 'front');
  },
  person(pen, node) {
    pen.box(node);
    const [cx, cy] = middles(node);
    const count = node.figures ?? 1;
    const past = 12 * (count - 1); // half of what further figures add to the row
    const x = node.mark ? cx - 16 - past / 2 : cx;
    figures(pen, node, x, cy, count);
    standing(pen, node, node.mark ? x + 16 + past : node.x0, node.x1 - 4, cy);
  },
  team(pen, node) {
    group(pen, node, 2, 10);
  },
  /** Three at a higher bench, with the seal on it. */
  judge(pen, node, marks) {
    const bench = group(pen, node, 3, 18);
    const middle = (bench.x0 + bench.x1) / 2;
    pen.mark(frontFace({ x0: middle - 10, x1: middle + 10, y: bench.y0, z0: bench.z0 + 1, z1: bench.z1 - 1 }, pen.at), marks.seal, 'front');
  },
  /** A character, cabled to a block: the part's mark standing, or a plain face. */
  connector(pen, node) {
    pen.box(node);
    const [cx, cy] = middles(node);
    const z = node.z1;
    if (node.mark) standing(pen, node, cx - 40, cx + 4, cy, 44);
    else {
      pen.box({ x0: cx - 36, x1: cx - 4, y0: cy - 12, y1: cy + 14, z0: z, z1: z + 18 });
      pen.line([cx - 20, cy, z + 18], [cx - 20, cy, z + 21]);
      pen.box({ x0: cx - 34, x1: cx - 6, y0: cy - 10, y1: cy + 12, z0: z + 21, z1: z + 42 });
      for (const x of [cx - 27, cx - 16]) pen.poly('eye', upright(x, x + 3, cy - 10, z + 31, z + 35));
      pen.line([cx - 20, cy, z + 42], [cx - 20, cy, z + 50]);
    }
    pen.line([cx - 4, cy - 12, z + 8], [cx + 18, cy - 8, z + 7]);
    pen.box({ x0: cx + 18, x1: cx + 42, y0: cy - 8, y1: cy + 10, z0: z, z1: z + 14 });
  },
};

export const drawShape = (pen, node, marks) => DRAW[node.form](pen, node, marks);

/**
 * A small file in versions over its part, the newest on top and carrying its mark. It is drawn only at a stop that
 * lights it, as `part.file`; the page shows it then.
 */
export function drawVersions(pen, node) {
  const { count, mark } = node.file;
  const [cx, cy] = middles(node);
  const half = Math.min(30, (node.x1 - node.x0) / 2 - 8);
  const low = node.z1 + 10;
  pen.open('versions', ` data-file="${escape(node.id)}.file" style="display:none"`);
  for (const x of [cx - half, cx + half]) pen.line([x, cy - 14, node.z1], [x, cy - 14, low]);
  for (let i = 0; i < count; i += 1) {
    const newest = i === count - 1;
    const sheet = { x0: cx - half, x1: cx + half, y0: cy - 14, y1: cy + 14, z0: low + i * 22, z1: low + i * 22 + 3 };
    pen.box(sheet);
    const face = topFace({ x0: sheet.x0 + 6, x1: sheet.x1 - 6, y0: sheet.y0 + 3, y1: sheet.y1 - 3, z: sheet.z1 }, pen.at);
    if (newest && mark) pen.mark(face, mark, 'top');
    else for (const v of [0.3, 0.6]) pen.line(face.at(0.1, v), face.at(0.7, v), true);
  }
  pen.close();
}

// A wall is edged in its own tone, so that no hair of the heavy stroke shows between two walls.
const toned = (part, kind) => ['top', 'front', 'side'].map((face) => `.drawing.perspective ${part} .round polygon.wall.${face}`
  + `{stroke:var(--${kind}-${face},${TURNED_FILLS[`--${kind}-${face}`][0]});stroke-width:.8;stroke-dasharray:none}`);
const WALLS = [...toned('[data-place]', 'context'),
  ...['[data-place=built]', '[data-place=own]'].flatMap((part) => toned(part, 'rest')),
  ...['[data-place=built].lit', '[data-place=own].lit'].flatMap((part) => toned(part, 'subject')),
  ...BESIDE_LIT.flatMap((part) => [
    ...[['top', '--rest-top'], ['front', '--rest-top'], ['side', '--rest-side']].map(([face, name]) => (
      `.drawing.perspective ${part} .round polygon.wall.${face}{stroke:var(${name},${TURNED_FILLS[name][0]})}`)),
    `.drawing.perspective ${part} .round polygon.rim,.drawing.perspective ${part} .round polygon.cap{stroke:${MARK}}`,
  ])].join('\n');

export const SHAPE_STYLE = `.drawing.perspective [data-place] .round polygon{stroke:var(--ink,#23272b);stroke-width:.9}
.drawing.perspective [data-place] .round polygon.rim{stroke-width:2.2}
.drawing.perspective [data-place=built] .round polygon.rim,.drawing.perspective [data-place=own] .round polygon.rim{stroke-width:2.8}
.drawing.perspective [data-place].lit .round polygon.rim{stroke-width:4.4}
${WALLS}
.drawing.perspective line.seam{stroke:var(--ink,#23272b);stroke-width:.7}
.drawing.perspective [data-place] polygon.window{fill:var(--floor,#f8f8f5)}
.drawing.perspective [data-place] polygon.step{fill:var(--paper,#fff)}
.drawing.perspective [data-place] polygon.eye{fill:var(--ink,#23272b)}
.drawing.perspective .line.docked>:not(text){opacity:0}`;
