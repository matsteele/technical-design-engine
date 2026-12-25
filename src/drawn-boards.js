// A view of upright boards as SVG, at one pose. Every pose holds the same elements in the same order, so that a
// move from one to the next changes numbers only.
import { BOARD, boardPoses, gapWords } from './boards.js';
import { outline, overshoot } from './drawn-stack.js';
import { f1, fixed } from './fmt.js';
import { drawFace, escape, pointList } from './kit.js';

const SAME = 0.5; // the level a saved state is left at, where a board does not say
const HIGH = [[0.08, 0], [0.22, 0.05], [0.4, 0.15], [0.58, 0.23], [0.7, 0.27]]; // the compared lines, from that level
const LOW = [[0.08, 0], [0.7, -0.05]];
const BRACKET = 0.745;
const TICK = 0.015;
const BASE = 0.1;
const NAMED = 0.87; // how high on a board its name stands
const HEAD = 6;
const FAR = 3000; // of the screen, past anything a slot lets through

const line = (name, points) => `<polyline class="${name}" points="${pointList(points)}"/>`;
const face = (name, points) => `<polygon class="${name}" points="${pointList(points)}"/>`;
const shown = (name) => (name === 'open' ? 1 : 0);

/** The screen point of (x, back, z) in a plane that turns about the middle of the row. */
const inPlane = (pose, plane, camera) => (x, back, z) => camera.at(x, plane.D + plane.t * (x - pose.X) + back, z, pose.s);

/** The point of one board: u along it, v up it, `back` behind its face. */
function pointOf(pose, i, camera) {
  const b = pose.boards[i];
  const at = inPlane(pose, b, camera);
  return (u, v, back = 0) => at(b.a + u * b.w, back, b.z + v * b.h);
}

/** A name lying on a board's face: it takes the face's slope and its size there. */
function lying(P, wide, [u, v], text, cls) {
  const o = P(u, v);
  const [ax, ay] = P(u + 1 / wide, v);
  const [bx, by] = P(u, v - 1 / BOARD.high);
  const matrix = [ax - o[0], ay - o[1], bx - o[0], by - o[1], o[0], o[1]].map((value) => fixed(value, 4)).join(',');
  return `<text class="${['mid on-board', cls].filter(Boolean).join(' ')}" transform="matrix(${matrix})">${escape(text)}</text>`;
}

function arrow(a, b) {
  const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const [dx, dy] = [(b[0] - a[0]) / size, (b[1] - a[1]) / size];
  const [x, y] = [b[0] - dx * HEAD, b[1] - dy * HEAD];
  return line('link', [a, [x, y]])
    + face('head', [b, [x + dy * 3.5, y - dx * 3.5], [x - dy * 3.5, y + dx * 3.5]]);
}

/** Two lines from one start on one board, the space between them filled pale, and the gap in a bracket. */
function compared(P, level) {
  const point = (u, v) => P(u, v * BOARD.mark);
  const at = ([u, rise]) => point(u, level + rise);
  const [low, high] = [LOW.at(-1)[1], HIGH.at(-1)[1]];
  const ends = [low, high].map((rise) => line('bracket', [point(BRACKET - TICK, level + rise), point(BRACKET + TICK, level + rise)]));
  const [x, y] = at(LOW[0]);
  return `<g class="art">${line('thin', [point(0.05, BASE), point(0.95, BASE)])}`
    + `${face('between', [...HIGH, ...[...LOW].reverse()].map(at))}${line('expected bold', LOW.map(at))}${line('bold', HIGH.map(at))}`
    + `<circle class="paper" cx="${f1(x)}" cy="${f1(y)}" r="3"/></g>`
    + `${line('bracket', [point(BRACKET, level + low), point(BRACKET, level + high)])}${ends.join('')}`;
}

/** What stands on a board's face besides its mark: its name, and the names of compared lines. */
function namesOn(item, P, wide, level, cls) {
  const say = (place, text, ...more) => lying(P, wide, place, text, [cls, ...more].filter(Boolean).join(' '));
  const own = item.name ? say([0.5, NAMED], item.name) : '';
  if (!item.gap) return own;
  const { high, low, name = '' } = item.gap;
  const lines = gapWords(name);
  const middle = (level + (LOW.at(-1)[1] + HIGH.at(-1)[1]) / 2) * BOARD.mark;
  return [
    own,
    high ? say([0.38, item.name ? (level + 0.37) * BOARD.mark : NAMED], high, 'compared', 'high') : '',
    low ? say([0.38, (level - 0.22) * BOARD.mark], low, 'compared') : '',
    ...lines.map((text, i) => say([0.855, middle + (((lines.length - 1) / 2 - i) * 15) / BOARD.high], text, 'compared', 'beside')),
  ].join('');
}

/** The line where a board's plane meets the shelf: only what is above it shows. */
function slot(id, pose, i, camera) {
  const b = pose.boards[i];
  const at = inPlane(pose, b, camera);
  const z = pose.shelf.z + BOARD.shelf;
  const [a, c] = [at(b.a - b.w, 0, z), at(b.a + 2 * b.w, 0, z)];
  return `<clipPath id="${id}"><polygon points="${pointList([a, c, [c[0], c[1] - FAR], [a[0], a[1] - FAR]])}"/></clipPath>`;
}

function board(view, i, name, pose, context) {
  const item = view.items[i];
  const P = pointOf(pose, i, context.camera);
  const t = BOARD.thick;
  const c = {
    lnb: P(0, 0), rnb: P(1, 0), rfb: P(1, 0, t), lnt: P(0, 1), rnt: P(1, 1), rft: P(1, 1, t), lft: P(0, 1, t),
  };
  const lit = context.lit.includes(item.id);
  const any = view.items.some((each) => context.lit.includes(each.id));
  const classes = ['item', 'board', item.state, lit ? 'lit-item' : !any && 'open'].filter(Boolean).join(' ');
  const deep = BOARD.high * BOARD.mark;
  const onFace = { wide: pose.wide[i], deep, at: (u, v, h = 0) => P(u, v * BOARD.mark, -h * deep) };
  const mark = item.mark ? drawFace(onFace, context.marks[item.mark]) : '';
  const level = view.items[i - 1]?.out ?? SAME;
  const content = item.gap ? compared(P, level) : '';
  const names = namesOn(item, P, pose.wide[i], level, any && !lit ? 'dim' : '');
  const id = `slot-${view.id}-${context.set}-${i}`;
  const drawn = face('side', [c.rnb, c.rfb, c.rft, c.rnt]) + face('top', [c.lnt, c.rnt, c.rft, c.lft])
    + face('front', [c.lnb, c.rnb, c.rnt, c.lnt])
    + (lit ? `${face('outline', outline(c))}${overshoot(c)}` : '');
  const svg = `${slot(id, pose, i, context.camera)}<g class="${classes}" data-item="${view.id}.${item.id}" `
    + `data-key="${view.id}.${item.id}" data-board="${i}" clip-path="url(#${id})">${drawn}${mark}${content}`
    + `<g class="label" opacity="${shown(name)}">${names}</g></g>`;
  return { svg, points: outline(c) };
}

function shelf(view, name, pose, { camera }) {
  const { x0, x1, y0, y1, z } = pose.shelf;
  const at = inPlane(pose, { D: pose.D, t: pose.shelf.t }, camera);
  const top = z + BOARD.shelf;
  const faces = [
    face('top', [at(x0, y0, top), at(x1, y0, top), at(x1, y1, top), at(x0, y1, top)]),
    face('front', [at(x0, y0, z), at(x1, y0, z), at(x1, y0, top), at(x0, y0, top)]),
    face('side', [at(x1, y0, z), at(x1, y1, z), at(x1, y1, top), at(x1, y0, top)]),
  ];
  return {
    svg: `<g class="shelf" data-key="${view.id}:shelf" opacity="${name === 'shut' ? 0 : 1}">${faces.join('')}</g>`,
    points: [at(x0, y0, z), at(x1, y1, top), at(x1, y0, z), at(x0, y1, top)],
  };
}

/** Dotted uprights from three corners of the part's top to the shelf's underside. */
function ties(view, part, name, pose, { camera }) {
  const { x0, x1, y0, y1, z1 } = part;
  const lines = [[x0, y0], [x1, y0], [x1, y1]].map(([x, y]) => (
    line('tie', [camera.at(x, y, z1, pose.s), camera.at(x, y, pose.shelf.z, pose.s)])));
  return `<g data-key="${view.id}:part:tie" opacity="${shown(name)}">${lines.join('')}</g>`;
}

/** The saved state goes from one board to the next, at the height it was left. */
function passes(view, name, pose, { camera }) {
  const arrows = view.items.flatMap((item, i) => {
    const next = view.items[i + 1];
    if (item.out === undefined || !next) return [];
    const [from, to] = [pointOf(pose, i, camera), pointOf(pose, i + 1, camera)];
    const v = item.out * BOARD.mark;
    return [arrow(from(0.92, v), to(next.gap ? 0.045 : 0.07, v))];
  });
  return `<g class="passes" data-key="${view.id}:arrows" opacity="${shown(name)}">${arrows.join('')}</g>`;
}

/**
 * The picture of one view of boards over the box `part` at one pose of `boardPoses`, for one lit set:
 * {svg, points}. `set` tells the sets of a view apart, for the ids of its slots.
 */
export function boardsPicture(view, part, name, context) {
  const pose = boardPoses(view, part)[name];
  const under = shelf(view, name, pose, context);
  const boards = view.items.map((_, i) => board(view, i, name, pose, context));
  return {
    svg: `${ties(view, part, name, pose, context)}${under.svg}${boards.map((b) => b.svg).join('')}${passes(view, name, pose, context)}`,
    points: [...under.points, ...boards.flatMap((b) => b.points)],
  };
}
