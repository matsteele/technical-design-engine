// Steps laid on one lifted board: a small pile of sheets for each, left to right, an arrow from each to the next,
// and a fork where a step stands `beside` the one before it. Shut, the board and the piles lie flat on the part.
import { tile } from './phase-art.js';
import { outline, overshoot } from './drawn-stack.js';
import { f1 } from './fmt.js';
import { drawMark, escape, pointList, topFace } from './kit.js';
import { rowsOf } from './stack.js';

/** Lengths of a board with piles, in world units. */
export const LAY = {
  lift: 92, // of the board over the part
  thick: 3,
  deep: 66, // of the board, to each side of its middle
  pile: 46, // a sheet of a pile is this long and deep
  sheets: 3,
  apart: 6, // from one sheet of a pile to the next
  gap: 38, // between two columns
  margin: 8,
  fork: 38, // of a forked pile from the board's middle
  stems: [52, 34], // names over single piles stand so high, in turn, so that neighbours clear each other
  side: 24, // a name right of its pile, or under it
};
const HEAD = 6;

const line = (name, points) => `<polyline class="${name}" points="${pointList(points)}"/>`;
const face = (name, points) => `<polygon class="${name}" points="${pointList(points)}"/>`;

/** The board and each pile with its place, open: {board: {x0, x1, y0, y1, z}, piles: [{item, x0, x1, y0, y1, z, column, at}]}. */
export function layPlaces(view, part) {
  const columns = rowsOf(view.items);
  const long = 2 * LAY.margin + columns.length * LAY.pile + (columns.length - 1) * LAY.gap;
  const x0 = (part.x0 + part.x1) / 2 - long / 2;
  const middle = (part.y0 + part.y1) / 2;
  const z = part.z1 + LAY.lift;
  const piles = columns.flatMap((column, i) => column.map((item, j) => {
    const x = x0 + LAY.margin + i * (LAY.pile + LAY.gap);
    const y = middle + (column.length > 1 ? LAY.fork * (j ? -1 : 1) : 0);
    const at = column.length > 1 ? ['right', 'down'][j] : 'up';
    return { item, column: i, at, x0: x, x1: x + LAY.pile, y0: y - LAY.pile / 2, y1: y + LAY.pile / 2, z: z + LAY.thick };
  }));
  return { board: { x0, x1: x0 + long, y0: middle - LAY.deep, y1: middle + LAY.deep, z }, piles };
}

/** The same, lying flat on the part: everything keeps its place along the board, drawn into the part's top. */
function lying(places, part) {
  const { board } = places;
  const into = (value, from, to, low, high) => low + ((value - from) / (to - from)) * (high - low);
  const flat = ({ x0, x1, y0, y1, ...rest }) => ({
    ...rest,
    x0: into(x0, board.x0, board.x1, part.x0, part.x1), x1: into(x1, board.x0, board.x1, part.x0, part.x1),
    y0: into(y0, board.y0, board.y1, part.y0, part.y1), y1: into(y1, board.y0, board.y1, part.y0, part.y1),
    z: part.z1,
  });
  return { board: flat(board), piles: places.piles.map(flat) };
}

/** The corners of a slab of thickness `t`, by name, as a stack's sheets have them. */
function corners({ x0, x1, y0, y1, z }, t, project) {
  const at = (x, y, high) => project(x, y, z + high);
  return {
    lnb: at(x0, y0, 0), rnb: at(x1, y0, 0), rfb: at(x1, y1, 0),
    lnt: at(x0, y0, t), rnt: at(x1, y0, t), rft: at(x1, y1, t), lft: at(x0, y1, t),
  };
}

const faces = (c) => face('side', [c.rnb, c.rfb, c.rft, c.rnt]) + face('top', [c.lnt, c.rnt, c.rft, c.lft])
  + face('front', [c.lnb, c.rnb, c.rnt, c.lnt]);

/** A pile's name, tied to it by a short leader: over it, right of it, or under it. */
function label(pile, height, shown, context, cls) {
  const { project } = context;
  const xm = (pile.x0 + pile.x1) / 2;
  const top = pile.z + height;
  const [from, to, text, anchor] = {
    up: () => {
      const a = project(xm, pile.y1, top);
      const b = [a[0], a[1] - LAY.stems[pile.column % LAY.stems.length]];
      return [a, b, [b[0], b[1] - 10], 'mid'];
    },
    right: () => {
      const a = project(pile.x1, (pile.y0 + pile.y1) / 2, top);
      const b = [a[0] + LAY.side, a[1]];
      return [a, b, [b[0] + 4, b[1]], ''];
    },
    down: () => {
      const a = project(xm, pile.y0, pile.z);
      const b = [a[0], a[1] + LAY.side];
      return [a, b, [b[0], b[1] + 10], 'mid'];
    },
  }[pile.at]();
  const classes = [anchor, cls].filter(Boolean).join(' ');
  return {
    svg: `<g class="label" opacity="${shown}"><line class="leader" x1="${f1(from[0])}" y1="${f1(from[1])}" x2="${f1(to[0])}" y2="${f1(to[1])}"/>`
      + `${pile.item.phase ? tile(pile.item.phase, from) : `<circle class="dot" cx="${f1(from[0])}" cy="${f1(from[1])}" r="1.5"/>`}`
      + `<text${classes && ` class="${classes}"`} x="${f1(text[0])}" y="${f1(text[1])}">${escape(pile.item.name)}</text></g>`,
    text, anchor,
  };
}

function pileSvg(view, pile, open, context) {
  const { item } = pile;
  const lit = context.lit.includes(item.id);
  const any = view.items.some((each) => context.lit.includes(each.id));
  const t = open ? LAY.thick : 0;
  const slabs = Array.from({ length: LAY.sheets }, (_, i) => (
    corners({ ...pile, z: pile.z + (open ? i * LAY.apart : 0) }, t, context.project)));
  const height = open ? (LAY.sheets - 1) * LAY.apart + LAY.thick : 0;
  const top = slabs.at(-1);
  const mark = item.mark
    ? `<g class="shows" opacity="${open ? 1 : 0}">${drawMark(topFace({ ...pile, z: pile.z + height }, context.project), context.marks[item.mark])}</g>` : '';
  const over = lit ? `${face('outline', outline(top))}${overshoot(top)}` : '';
  const classes = ['item', item.state, lit ? 'lit-item' : !any && 'open'].filter(Boolean).join(' ');
  const name = label(pile, height, open ? 1 : 0, context, any && !lit ? 'dim' : '');
  const svg = `<g class="${classes}" data-item="${view.id}.${item.id}" data-key="${view.id}.${item.id}">`
    + `${slabs.map(faces).join('')}${over}${mark}${name.svg}</g>`;
  const wide = item.name.length * 8;
  const [x, y] = name.text;
  const start = { mid: x - wide / 2, '': x }[name.anchor];
  return { svg, points: [...slabs.flatMap(outline), [start, y - 9], [start + wide, y + 9]] };
}

function arrow(points) {
  const [[ax, ay], [bx, by]] = [points.at(-2), points.at(-1)];
  const size = Math.hypot(bx - ax, by - ay) || 1;
  const [dx, dy] = [(bx - ax) / size, (by - ay) / size];
  const [x, y] = [bx - dx * HEAD, by - dy * HEAD];
  return line('step', [...points.slice(0, -1), [x, y]])
    + face('head', [[bx, by], [x + dy * 3.5, y - dx * 3.5], [x - dy * 3.5, y + dx * 3.5]]);
}

/** Along the board's top from each column to the next, forking where the next holds two. */
function arrows(places, board, open, { project }) {
  const z = board.z + (open ? LAY.thick : 0);
  const across = ({ y0, y1 }) => (y0 + y1) / 2;
  const paths = places.flatMap((from) => places.filter((to) => to.column === from.column + 1).map((to) => {
    const turn = from.x1 + (to.x0 - from.x1) * 0.3;
    const [a, b] = [across(from), across(to)];
    return [[from.x1, a], ...(a === b ? [] : [[turn, a], [turn, b]]), [to.x0 - 2, b]].map(([x, y]) => project(x, y, z));
  }));
  return `<g data-key="${board.view}:arrows" opacity="${open ? 1 : 0}">${paths.map(arrow).join('')}</g>`;
}

/** Dotted uprights from the part's top to the board. */
function ties(view, part, board, open, { project }) {
  const lines = [[part.x0, part.y0], [part.x1, part.y0], [part.x1, part.y1]]
    .map(([x, y]) => line('tie', [project(x, y, part.z1), project(x, y, board.z)]));
  return `<g data-key="${view.id}:part:tie" opacity="${open ? 1 : 0}">${lines.join('')}</g>`;
}

/** The picture of one view over the box `part`, shut or `open`, for one lit set: {svg, points}. */
export function layPicture(view, part, pose, context) {
  const open = pose === 'open';
  const places = open ? layPlaces(view, part) : lying(layPlaces(view, part), part);
  const board = { ...places.board, view: view.id };
  const c = corners(board, open ? LAY.thick : 0, context.project);
  // Back to front, so that a nearer pile covers a farther one.
  const piles = [...places.piles].sort((a, b) => a.column - b.column || b.y0 - a.y0)
    .map((pile) => pileSvg(view, pile, open, context));
  return {
    svg: `${ties(view, part, board, open, context)}<g class="shelf" data-key="${view.id}:board">${faces(c)}</g>`
      + `${arrows(places.piles, board, open, context)}${piles.map((p) => p.svg).join('')}`,
    points: [...outline(c), ...piles.flatMap((p) => p.points)],
  };
}
