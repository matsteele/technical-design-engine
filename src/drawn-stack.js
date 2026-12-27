// A stack of the turning view as SVG, shut and open. Both pictures hold the same elements in the same order, each
// group with its `data-key`, so that a move from one to the other changes numbers only.
import { tile } from './phase-art.js';
import { f1 } from './fmt.js';
import { drawMark, escape, pointList, topFace } from './kit.js';
import { linksSvg } from './links.js';
import { bounds, width } from './lines.js';
import { INNER_SIZE, NAME_OFF, NAME_SIZE, OVERSHOOT, QUIET_SIZE } from './opened.js';
import { FIRST, measure, slabsOf } from './slabs.js';

const LEAD_SHORT = 5; // a leader stops this far before its name
const BACK_OUT = 14; // the return arrow, outside the left edge
const ARROW_IN = 6;
const HEAD = 6;
const PALE = 0.45; // the mark of a sheet that is not lit
const SEEN = 30; // this much room over a sheet lets its face be seen
const BESIDE_START = 20; // a stack beside its part begins this far up it
const NAMED_AT = 0.7; // how far back along a side a name is tied: level with the middle of its sheet

const line = (name, points) => `<polyline class="${name}" points="${pointList(points)}"/>`;
const face = (name, points) => `<polygon class="${name}" points="${pointList(points)}"/>`;
const shown = (state) => (state === 'open' ? 1 : 0);

/** The eight corners of a slab on the screen, by name: l/r, n(ear)/f(ar), b(ottom)/t(op). */
function cornersOf(slab, state, project) {
  const { z, t } = slab[state];
  const at = (x, y, high) => project(x, y, z + high);
  const { x0, x1, y0, y1 } = slab;
  return {
    lnb: at(x0, y0, 0), rnb: at(x1, y0, 0), rfb: at(x1, y1, 0),
    lnt: at(x0, y0, t), rnt: at(x1, y0, t), rft: at(x1, y1, t), lft: at(x0, y1, t),
  };
}

export const outline = (c) => [c.lnb, c.rnb, c.rfb, c.rft, c.lft, c.lnt];

/** Hairlines past the corners of a lit slab's outline, as one path of set length. */
export function overshoot(c) {
  const ring = outline(c);
  const parts = ring.flatMap((from, i) => {
    const to = ring[(i + 1) % ring.length];
    const long = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const [dx, dy] = [((to[0] - from[0]) / long) * OVERSHOOT, ((to[1] - from[1]) / long) * OVERSHOOT];
    return [[from, [from[0] - dx, from[1] - dy]], [to, [to[0] + dx, to[1] + dy]]];
  });
  return `<path class="over" d="${parts.map(([a, b]) => `M${f1(a[0])},${f1(a[1])}L${f1(b[0])},${f1(b[1])}`).join('')}"/>`;
}

function faces(c, lit) {
  const drawn = face('side', [c.rnb, c.rfb, c.rft, c.rnt]) + face('top', [c.lnt, c.rnt, c.rft, c.lft])
    + face('front', [c.lnb, c.rnb, c.rnt, c.lnt]);
  return lit ? `${drawn.replaceAll('class="side"', 'class="side inner"').replaceAll('class="top"', 'class="top inner"')
    .replaceAll('class="front"', 'class="front inner"')}` : drawn;
}

function markSvg(slab, state, { project, marks }) {
  const { z, t } = slab[state];
  const name = slab.face || slab.seen || !slab.item.name ? slab.mark : undefined;
  if (!name) return '';
  const top = topFace({ ...slab, z: z + t }, project);
  const strength = state === 'open' ? (slab.face ? 1 : PALE) : 0;
  return `<g class="shows" opacity="${strength}">${drawMark(top, marks[name])}</g>`;
}

const nameSize = (slab, any) => {
  if (any && !slab.lit) return { size: QUIET_SIZE, cls: 'dim', bold: false };
  return slab.within ? { size: INNER_SIZE, cls: 'inner-name', bold: true } : { size: NAME_SIZE, cls: '', bold: true };
};

/** The name of a slab in its column, tied to the slab by a leader with a dot. */
function label(slab, state, { project, columns, any, signs }) {
  if (!slab.item.name) return { svg: '', rect: null };
  const { z, t } = slab[state];
  const left = slab.side === 'left';
  const back = slab.y0 + (left ? 1 - NAMED_AT : NAMED_AT) * (slab.y1 - slab.y0);
  const [ax, ay] = project(left ? slab.x0 : slab.x1, back, z + t / 2);
  const x = left ? columns.left : columns.right;
  const { size, cls, bold } = nameSize(slab, any);
  const sign = signs && slab.item.state === 'in-progress';
  const wide = width(slab.item.name, size, bold) + (sign ? 14 : 0);
  const from = left ? x - wide : x;
  const textX = !left && sign ? x + 14 : x;
  const circle = sign ? `<circle class="mark" cx="${f1(left ? from + 5 : x + 5)}" cy="${f1(ay)}" r="4.5"/>` : '';
  const classes = [left ? 'left' : '', cls].filter(Boolean).join(' ');
  const to = left ? x + LEAD_SHORT : x - LEAD_SHORT;
  const svg = `<g class="label" opacity="${shown(state)}"><line class="leader" x1="${f1(ax)}" y1="${f1(ay)}" `
    + `x2="${f1(to)}" y2="${f1(ay)}"/>${slab.item.phase ? tile(slab.item.phase, [ax, ay])
      : `<circle class="dot" cx="${f1(ax)}" cy="${f1(ay)}" r="1.5"/>`}${circle}`
    + `<text${classes && ` class="${classes}"`} x="${f1(textX)}" y="${f1(ay)}">${escape(slab.item.name)}</text></g>`;
  return { svg, rect: [from, ay - size * 0.6, from + wide, ay + size * 0.6] };
}

/** The columns of names, past the part's right edge, and past its left edge (and the return arrow). */
function columnsOf(view, slabs, spec, project) {
  const right = Math.max(...slabs.map((s) => project(s.x1, s.y1)[0]), project(spec.middle + spec.long / 2, spec.y + spec.deep / 2)[0]);
  const left = Math.min(...slabs.map((s) => project(s.x0, s.y0)[0]));
  return { right: right + NAME_OFF, left: left - NAME_OFF - (view.back ? BACK_OUT : 0) };
}

/** One sheet's group: its name for hover, its key for the move, its state for the outline. */
function sheet(view, slab, state, context) {
  const c = cornersOf(slab, state, context.project);
  const name = label(slab, state, context);
  // Where nothing is lit every sheet stands open and shows its fills; a lit one also takes the heavier outline.
  const look = slab.lit ? 'lit-item' : slab.face && 'open';
  const classes = ['item', slab.item.state, look].filter(Boolean).join(' ');
  const hidden = slab.shut.t === 0 && state === 'shut' ? ' opacity="0"' : ' opacity="1"';
  const lit = slab.lit ? `${face('outline', outline(c))}${overshoot(c)}` : '';
  const svg = `<g class="${classes}" data-item="${view.id}.${slab.item.id}" data-key="${slab.key}"${hidden}>`
    + `${faces(c, slab.lit)}${lit}${markSvg(slab, state, context)}${name.svg}</g>`;
  const [x0, y0, x1, y1] = name.rect ?? [];
  return {
    svg, name: name.rect && [[x0, y0], [x1, y0], [x1, y1], [x0, y1]],
    points: [...outline(c), ...(name.rect ? [[x0, y0], [x1, y1]] : [])],
  };
}

/** Dotted lines up the three near corners of a run of slabs, from the lowest. */
function ties(key, run, state, project) {
  if (run.length < 2) return '';
  const lines = ['ln', 'rn', 'rf'].map((corner) => {
    const points = run.flatMap((slab, i) => {
      const c = cornersOf(slab, state, project);
      return [...(i ? [c[`${corner}b`]] : []), c[`${corner}t`]];
    });
    return line('tie', points);
  });
  return `<g data-key="${key}:tie" opacity="${shown(state)}">${lines.join('')}</g>`;
}

function arrow(points) {
  const [[ax, ay], [bx, by]] = [points.at(-2), points.at(-1)];
  const size = Math.hypot(bx - ax, by - ay) || 1;
  const [dx, dy] = [(bx - ax) / size, (by - ay) / size];
  const [x, y] = [bx - dx * HEAD, by - dy * HEAD];
  return line('step', [...points.slice(0, -1), [x, y]])
    + face('head', [[bx, by], [x + dy * 3.5, y - dx * 3.5], [x - dy * 3.5, y + dx * 3.5]]);
}

/**
 * Arrows down the front left corners from each row to the next, and `back` as one arrow up outside the left edge.
 * Where a stop lights steps, two sheets that are not lit have no arrow: there is no room for its head.
 */
function arrows(view, slabs, state, { project, any }) {
  if (view.form !== 'steps') return '';
  const outer = slabs.filter((slab) => !slab.within);
  const at = (slab, high) => {
    const c = cornersOf(slab, state, project);
    const [x, y] = high ? c.lnt : c.lnb;
    return [x + ARROW_IN, y];
  };
  const summit = (slab) => slabs.filter((s) => s.within === slab.item.id).at(-1) ?? slab;
  const joined = (upper, lower) => lower.row === upper.row + 1 && (!any || upper.lit || lower.lit);
  const down = outer.flatMap((upper) => outer.filter((lower) => joined(upper, lower)).map((lower) => {
    const target = summit(lower);
    const x = Math.max(at(upper)[0], at(target, true)[0]);
    return arrow([[x, at(upper)[1]], [x, at(target, true)[1]]]);
  }));
  if (view.back) {
    const [from, to] = view.back.map((id) => outer.find((slab) => slab.item.id === id));
    const out = Math.min(...outer.map((slab) => at(slab)[0])) - ARROW_IN - BACK_OUT;
    const mid = (slab) => {
      const [x, y] = project(slab.x0, slab.y0, slab[state].z + slab[state].t / 2);
      return [x, y];
    };
    down.push(arrow([mid(from), [out, mid(from)[1]], [out, mid(to)[1]], mid(to)]));
  }
  return `<g data-key="${view.id}:arrows" opacity="${shown(state)}">${down.join('')}</g>`;
}

/**
 * Ties from the part to the lowest sheet, where the part stays whole: from its top to a sheet over it, or from
 * the side that faces a stack beside it.
 */
function fromPart(view, box, lowest, state, { project, side }) {
  const c = cornersOf(lowest, state, project);
  // Beside a box of filed sheets the ties leave one card, the newest: the taller one in front (src/shapes.js).
  const card = side === 'right' && box.form === 'files' && [box.x1 - 7, box.y0 + 14];
  if (card) {
    const lines = [[box.z1 + 18, c.lft], [box.z1, c.lnb]].map(([z, end]) => line('tie', [project(...card, z), end]));
    return `<g data-key="${view.id}:part:tie" opacity="${shown(state)}">${lines.join('')}</g>`;
  }
  const [from, to] = side === 'above'
    ? [[[box.x0, box.y0], [box.x1, box.y0], [box.x1, box.y1]], [c.lnb, c.rnb, c.rfb]]
    : [[[side === 'right' ? box.x1 : box.x0, box.y0], [side === 'right' ? box.x1 : box.x0, box.y1]],
      side === 'right' ? [c.lnb, c.lft] : [c.rnb, c.rfb]];
  const lines = from.map(([x, y], i) => line('tie', [project(x, y, box.z1), to[i]]));
  return `<g data-key="${view.id}:part:tie" opacity="${shown(state)}">${lines.join('')}</g>`;
}

/** Whether the face of an open sheet can be seen: it is the top one, or has room over it. */
function seen(slab, slabs) {
  const top = slab.open.z + slab.open.t;
  return slabs.every((other) => other === slab || other.open.z < slab.open.z || other.open.z - top >= SEEN);
}

/** One state of one lit set: {svg, points}. */
function picture(view, slabs, state, context) {
  const { box, spec, project } = context;
  const sheets = slabs.map((slab) => sheet(view, slab, state, context));
  const outer = slabs.filter((slab) => !slab.within);
  const inner = [...new Set(slabs.flatMap((slab) => slab.within ?? []))].map((id) => ties(
    `${view.id}.${id}:in`, [outer.find((s) => s.item.id === id), ...slabs.filter((s) => s.within === id)], state, project,
  ));
  const lines = spec.inPlace ? ties(view.id, outer, state, project) : fromPart(view, box, slabs[0], state, context);
  const find = (id) => slabs.find((slab) => slab.item.id === id);
  // What a link's word may not lie on: every sheet of this picture, and its name.
  const busy = slabs.filter((slab) => slab.shut.t || state !== 'shut').map((slab) => outline(cornersOf(slab, state, project)));
  busy.push(...sheets.flatMap((entry) => (entry.name ? [entry.name] : [])));
  const links = linksSvg(view, context.lit, state, { ...context, find, busy });
  return {
    svg: `${lines}${inner.join('')}${sheets.map((entry) => entry.svg).join('')}${arrows(view, slabs, state, context)}${links.svg}`,
    points: [...sheets.flatMap((entry) => entry.points), ...links.points],
  };
}

/**
 * The one function of a stack's two pictures, for a view of the turning view and one lit set: {shut, open, box},
 * each picture {svg, points}. Both hold the same elements in the same order, each group under its `data-key`, so
 * that a move changes numbers and opacities only. `part` is the closed box of the view's part in the world,
 * `side` 'above' (in its place, or over it where it stays whole) or 'right' or 'left' (beside it, `shift` along),
 * `names` 'left' to put every name on the left.
 */
export function stackPictures(view, part, lit, { marks, project, signs = true, gap, side = 'above', shift = 0, names }) {
  const plate = part.shape === 'proc' || part.shape === 'slab';
  const whole = view.part === 'shut' || side !== 'above';
  const moved = { ...part, x0: part.x0 + shift, x1: part.x1 + shift };
  if (part.nameAt !== undefined) moved.nameAt = part.nameAt + shift;
  const spec = measure(view, moved, { whole, plate, gap });
  if (side !== 'above') spec.start = part.z0 + BESIDE_START;
  else if (whole && part.lines?.length > 1) spec.start = part.z1 + FIRST + 10 * (part.lines.length - 1);
  const slabs = slabsOf(view, moved, lit, spec, { gap });
  const any = slabs.some((slab) => slab.lit);
  const sided = names === 'left' ? slabs.map((slab) => ({ ...slab, side: 'left' })) : slabs;
  const context = {
    box: part, spec, marks, project, signs, side, lit, any, columns: columnsOf(view, sided, spec, project),
  };
  const marked = sided.map((slab) => ({ ...slab, seen: seen(slab, sided) }));
  const [shut, open] = ['shut', 'open'].map((state) => picture(view, marked, state, context));
  return { shut, open, box: bounds(open.points) };
}
