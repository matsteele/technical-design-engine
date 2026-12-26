// An opened view as SVG, made from the scene: flat sheets lifted out of a part, their names in one column.
// Also the closed look of the same view on the part's front: the same items, the same count, the same order.
import { f0, f1 } from './fmt.js';
import {
  PARALLEL, drawMark, escape, frontFace, pointList, topFace,
} from './kit.js';
import { bounds, corners, hits, meets, width } from './lines.js';
import { cut } from './slabs.js';
import { BOARDS_LIMITS, LIMITS, TURNED_LIMITS, VIEWS } from './viewcheck.js';
import { FIRST, THICK, rowsOf, stackSheets } from './stack.js';
import { boardsPicture } from './drawn-boards.js';
import { layPicture } from './drawn-lay.js';
import { BACK, GATE, gatesPicture } from './gates.js';
import { stackPictures } from './drawn-stack.js';

const NAME_GAP = 16; // from the widest sheet to the column of names
const BACK_OUT = 14; // the return arrow, outside the left edge
const ARROW_IN = 6; // the arrows between steps run down just inside the front left corner
const LIT_SIZE = 13;
const DIM_SIZE = 11.5;
const FLAT_HIGH = 22;
const FLAT_STEP = 2;
const BESIDE = 26; // between a part and a view that stands beside it
const NAME_LIFT = 10; // added for each further line of the part's name, which lies on its top
const NODE = 3.2;
const FAINT = 'dim';
const BAR_SHEET = 160; // the length of the sheets over a process, whose bar is as long as what it uses

const tone = (share) => `color-mix(in srgb,var(--lit,#c25a00) ${share}%,var(--paper,#fff))`;

export const VIEW_STYLE = `.drawing g.view text{text-anchor:start;font-size:13px;font-weight:600;
paint-order:stroke;stroke:var(--paper,#fff);stroke-width:6px;stroke-linejoin:round}
.drawing g.view text.left{text-anchor:end} .drawing g.view text.mid{text-anchor:middle}
.drawing g.view text.dim{font-size:11.5px;font-weight:400;fill:var(--quiet,#666d74)}
.drawing g.view .lit-item>polygon{fill:${tone(14)};stroke:var(--lit,#c25a00)}
.drawing g.view .lit-item>.side{fill:${tone(24)}} .drawing g.view .lit-item>.front{fill:${tone(19)}}
.drawing g.view .lit-item g.art *{stroke:var(--lit,#c25a00)}
.drawing g.view .lit-item g.art .soft{fill:${tone(45)}} .drawing g.view .lit-item g.art .ink{fill:var(--lit,#c25a00)}
.drawing g.view .tie{stroke:var(--quiet,#666d74);stroke-width:1;stroke-dasharray:1 3;fill:none}
.drawing g.view .step{stroke:var(--edge,#4a5056);stroke-width:1.5;fill:none}
.drawing g.view polygon.head{fill:var(--edge,#4a5056);stroke:none}`;

export const LOOK_STYLE = `.drawing g.look *{fill:none;stroke:var(--edge,#4a5056);stroke-width:1.2;stroke-dasharray:none}
.drawing g.look .node{fill:var(--paper,#fff)}
.drawing .focus g.look *{stroke:var(--focus-ink,#fff)} .drawing .focus g.look .node{fill:var(--focus-ink,#fff)}`;

const face = (name, points) => `<polygon class="${name}" points="${pointList(points)}"/>`;

/** The three faces of a sheet that show, and their corners on the screen. */
function sheetShape({ x0, x1, y0, y1, z }, project) {
  const at = (x, y, high) => project(x, y, z + high);
  const faces = [
    ['side', [at(x1, y0, 0), at(x1, y1, 0), at(x1, y1, THICK), at(x1, y0, THICK)]],
    ['top', [at(x0, y0, THICK), at(x1, y0, THICK), at(x1, y1, THICK), at(x0, y1, THICK)]],
    ['front', [at(x0, y0, 0), at(x1, y0, 0), at(x1, y0, THICK), at(x0, y0, THICK)]],
  ];
  return { svg: faces.map(([name, points]) => face(name, points)).join(''), points: faces.flatMap(([, points]) => points) };
}

const nameSize = (sheet, any) => (any && !sheet.lit ? DIM_SIZE : LIT_SIZE);

/** The name of a sheet, in the column on its side, level with the middle of the sheet. */
function sheetName(sheet, any, columns, project, signs) {
  if (!sheet.item.name) return { svg: '', points: [] };
  const size = nameSize(sheet, any);
  const y = project(0, (sheet.y0 + sheet.y1) / 2, sheet.z + THICK / 2)[1];
  const left = sheet.side === 'left';
  const x = left ? columns.left : columns.right;
  const wide = width(sheet.item.name, size, size === LIT_SIZE) + (signs && sheet.item.state === 'in-progress' ? 14 : 0);
  const from = left ? x - wide : x;
  const classes = [left ? 'left' : '', size === DIM_SIZE ? FAINT : ''].filter(Boolean).join(' ');
  const circle = signs && sheet.item.state === 'in-progress'
    ? `<circle class="mark" cx="${f1(left ? from + 5 : x + 5)}" cy="${f1(y)}" r="4.5"/>` : '';
  const textX = !left && circle ? x + 14 : x;
  return {
    svg: `${circle}<text${classes && ` class="${classes}"`} x="${f1(textX)}" y="${f1(y)}">${escape(sheet.item.name)}</text>`,
    points: [[from, y - size * 0.6], [from + wide, y + size * 0.6]],
  };
}

/** Where the two columns of names stand: past the widest sheet, and past the return arrow on the left. */
function columnsOf(view, sheets, project) {
  const right = Math.max(...sheets.map((s) => project(s.x1, s.y1)[0])) + NAME_GAP;
  const left = Math.min(...sheets.map((s) => project(s.x0, s.y0)[0])) - NAME_GAP - (view.back ? BACK_OUT : 0);
  return { right, left };
}

function arrow(points) {
  const [[ax, ay], [bx, by]] = [points.at(-2), points.at(-1)];
  const size = Math.hypot(bx - ax, by - ay) || 1;
  const [dx, dy] = [(bx - ax) / size, (by - ay) / size];
  const [x, y] = [bx - dx * 6, by - dy * 6];
  return `<polyline class="step" points="${pointList([...points.slice(0, -1), [x, y]])}"/>`
    + face('head', [[bx, by], [x + dy * 3.5, y - dx * 3.5], [x - dy * 3.5, y + dx * 3.5]]);
}

/**
 * Arrows down the front left corners from each row to the next, and `back` as one arrow up outside the left edge.
 * An arrow ends on the top of whatever rose above the lower step. Where a stop lights steps, two closed neighbours
 * have no arrow: there is no room for its head.
 */
function stepArrows(view, sheets, anyLit, project) {
  const outer = sheets.filter((sheet) => !sheet.within);
  const corner = (sheet, high) => {
    const [x, y] = project(sheet.x0, sheet.y0, sheet.z + high);
    return [x + ARROW_IN, y];
  };
  const joined = (upper, lower) => lower.row === upper.row + 1 && (!anyLit || upper.lit || lower.lit);
  const down = outer.flatMap((upper) => outer.filter((lower) => joined(upper, lower)).map((lower) => {
    const target = summit(sheets, lower);
    const x = Math.max(corner(upper, 0)[0], corner(target, THICK)[0]);
    return arrow([[x, corner(upper, 0)[1]], [x, corner(target, THICK)[1]]]);
  }));
  if (!view.back) return down;
  const [from, to] = view.back.map((id) => outer.find((sheet) => sheet.item.id === id));
  const out = Math.min(...outer.map((sheet) => project(sheet.x0, sheet.y0)[0])) - BACK_OUT;
  const at = (sheet) => project(sheet.x0, sheet.y0, sheet.z + THICK / 2);
  return [...down, arrow([at(from), [out, at(from)[1]], [out, at(to)[1]], at(to)])];
}

/** Dotted lines from the corners of one top face up to the corners of the sheet that rose from it. */
function ties(low, high, project) {
  const spots = (x0, x1, y0, y1, z) => [project(x0, y0, z), project(x1, y0, z), project(x1, y1, z)];
  const from = spots(low.x0, low.x1, low.y0, low.y1, low.z);
  return spots(high.x0, high.x1, high.y0, high.y1, high.z).map(([x, y], i) => (
    `<line class="tie" x1="${f1(from[i][0])}" y1="${f1(from[i][1])}" x2="${f1(x)}" y2="${f1(y)}"/>`));
}

/** The topmost of the sheets that rose from an item, or the item's own sheet. */
function summit(sheets, sheet) {
  return sheets.filter((other) => other.within === sheet.item.id).reduce((top, other) => (other.z > top.z ? other : top), sheet);
}

/**
 * One line from each outer corner of a lit layer up to the same corner of the top sheet that rose from it. Only the
 * front left and back right corners are on the outline of the stack; a line from another would pass behind a sheet
 * and show in pieces.
 */
function groupTies(sheets, id, project) {
  const layer = sheets.find((sheet) => !sheet.within && sheet.item.id === id);
  const top = summit(sheets, layer);
  return [['x0', 'y0'], ['x1', 'y1']].map(([x, y]) => {
    const [[ax, ay], [bx, by]] = [layer, top].map((sheet) => project(sheet[x], sheet[y], sheet.z + THICK));
    return `<line class="tie" x1="${f1(ax)}" y1="${f1(ay)}" x2="${f1(bx)}" y2="${f1(by)}"/>`;
  });
}

/** The part is tied to the lowest sheet: by three corners from below, by two from the side. */
function tiesToPart(part, lowest, side, project) {
  const top = { x0: part.x0, x1: part.x1, y0: part.y0, y1: part.y1, z: part.z1 };
  if (side === 'above') return ties(top, lowest, project);
  const [near, far] = side === 'right' ? [part.x1, lowest.x0] : [part.x0, lowest.x1];
  return [[part.y0, lowest.y0], [part.y1, lowest.y1]].map(([from, to]) => {
    const [[x1, y1], [x2, y2]] = [project(near, from, part.z1), project(far, to, lowest.z)];
    return `<line class="tie" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`;
  });
}

/** One lit set: its sheets with their marks and names, the arrows and the ties. */
function tiltedSet(view, anchor, lit, marks, { part, side, project, signs = true }) {
  const sheets = stackSheets(view, anchor, lit);
  const columns = columnsOf(view, sheets, project);
  const points = [];
  const items = sheets.map((sheet) => {
    const shape = sheetShape(sheet, project);
    const name = sheetName(sheet, lit.length > 0, columns, project, signs);
    const top = topFace({ ...sheet, z: sheet.z + THICK }, project);
    const mark = sheet.open && sheet.item.mark ? drawMark(top, marks[sheet.item.mark]) : '';
    points.push(...shape.points, ...name.points);
    return group(view, sheet, `${shape.svg}${mark}${name.svg}`);
  });
  const inner = [...new Set(sheets.flatMap((s) => s.within ?? []))].map((id) => groupTies(sheets, id, project));
  const arrows = view.form === 'steps' ? stepArrows(view, sheets, lit.length > 0, project) : [];
  const lines = [...tiesToPart(part, sheets[0], side, project), ...inner.flat()];
  return { svg: `${lines.join('')}${items.join('')}${arrows.join('')}`, points };
}

/** One sheet's group: its id for hover, and its state for the outline. */
function group(view, { item, lit }, body) {
  const classes = ['item', item.state, lit ? 'lit-item' : ''].filter(Boolean).join(' ');
  return `<g class="${classes}" data-item="${view.id}.${item.id}">${body}</g>`;
}

/** The flat drawing: a column of rows above the part, the name inside each, lit rows toned. */
function flatSet(view, anchor, lit) {
  const part = anchor;
  const rows = rowsOf(view.items).flatMap((row) => [
    ...row.filter((item) => lit.includes(item.id) && item.inside?.length)
      .flatMap((item) => item.inside.map((inner) => ({ cells: [inner], share: 0.8 }))),
    { cells: row, share: 1 },
  ]);
  const long = Math.max(part.x1 - part.x0, ...rows.flatMap((r) => r.cells.map((c) => width(c.name, LIT_SIZE) * r.cells.length + 24)));
  const points = [];
  const items = [...rows].reverse().flatMap(({ cells, share }, level) => {
    const bottom = -((part.start ?? part.z1 + 24) + level * (FLAT_HIGH + FLAT_STEP));
    const each = (long * share) / cells.length;
    return cells.map((item, at) => {
      const x = part.x0 + (long * (1 - share)) / 2 + at * each;
      const rect = [x, bottom - FLAT_HIGH, x + each - 2, bottom];
      const on = lit.includes(item.id) || share < 1;
      points.push(...corners(rect));
      const name = `<text class="mid${lit.length && !on ? ` ${FAINT}` : ''}" x="${f1(x + each / 2)}" `
        + `y="${f1(bottom - FLAT_HIGH / 2)}">${escape(item.name)}</text>`;
      return group(view, { item, lit: on }, `${face('front', corners(rect))}${name}`);
    });
  });
  return { svg: items.join(''), points };
}

/** The sets of a view from one anchor, and the box of their sheets and names on the screen. */
function drawSets(view, anchor, { sets, marks, flat, part, side, project, signs }) {
  const distinct = new Map([[], ...sets].map((lit) => [[...lit].sort().join(' '), lit]));
  const drawn = [...distinct].map(([key, lit]) => ({
    key, ...(flat ? flatSet(view, anchor, lit) : tiltedSet(view, anchor, lit, marks, { part, side, project, signs })),
  }));
  return { drawn, box: bounds(drawn.flatMap((set) => set.points)) };
}

/** The view above its part, or beside it on the same ground: clear of it, on the left or the right. */
function placed(view, part, side, options) {
  if (side === 'above') {
    const start = part.z1 + FIRST + NAME_LIFT * ((part.lines?.length ?? 1) - 1);
    return drawSets(view, { ...part, start }, { ...options, part, side });
  }
  const anchor = { ...part, start: part.z0 };
  const at = (shift) => drawSets(view, { ...anchor, x0: part.x0 + shift, x1: part.x1 + shift }, { ...options, part, side });
  const [left, , right] = at(0).box;
  const [from, , to] = bounds(options.shape);
  return at(side === 'right' ? to + BESIDE - left : from - BESIDE - right);
}

/** The first place where the view covers no lit part: the one `at` names, or above, then right, then left. */
function findPlace(view, part, options) {
  const beside = part.shape === 'proc' ? [] : ['right', 'left']; // beside a bar is along it
  const places = options.at ? [options.at] : ['above', ...beside];
  const tried = [];
  for (const side of places) {
    const found = placed(view, part, side, options);
    const rect = found.box;
    const covered = options.avoid.find(([, shape]) => hits(rect, shape));
    if (!covered) return found;
    tried.push({ ...found, covered: covered[0] });
  }
  const names = [...new Set(tried.map((t) => `'${t.covered}'`))].join(', ');
  options.faults.push(`view '${view.id}' ${VIEWS.noPlace}: ${places.join(' and ')} of '${view.of}' it would cover ${names}`);
  return tried[0];
}

/** Where the name of a plate or a base is, along the row: what comes apart stands over it. */
function nameAtOf(node) {
  if (node.shape === 'proc') return { ...node, nameAt: node.nameX ?? (node.x0 + node.x1) / 2 };
  if (node.shape !== 'slab') return node;
  return { ...node, nameAt: node.x0 + (node.nameShift ?? 12) + width(node.name) / 2 };
}

/** The outline on the screen of the stretch of a base that comes apart, and of its name. */
function stretchOf(node, { project, label }) {
  const { x0, x1, y0, y1, z0, z1 } = cut(node);
  const corner = [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => project(x, y, z))));
  return [...corner, ...(label ? corners(label) : [])];
}

/** The open stack at one place, one set for each lit set. */
function stackAt(view, part, side, options, names) {
  const sets = new Map([[], ...options.sets].map((lit) => [[...lit].sort().join(' '), lit]));
  // Where it stands is settled by the open picture, whichever of the two is drawn.
  const at = (shift) => [...sets].map(([key, lit]) => {
    const pictures = stackPictures(view, part, lit, { ...options, side, shift, names });
    return { key, points: pictures.open.points, svg: pictures[options.state ?? 'open'].svg };
  });
  let drawn = at(0);
  if (side !== 'above') {
    const [left, , right] = bounds(drawn.flatMap((set) => set.points));
    const [from, , to] = bounds(options.shape);
    drawn = at(side === 'right' ? to + BESIDE - left : from - BESIDE - right);
  }
  return { drawn, box: bounds(drawn.flatMap((set) => set.points)) };
}

/** As findPlace, for a stack: in place or over the part with names right, then left, then beside the part. */
function findStack(view, part, options) {
  const beside = part.shape === 'proc' ? [] : [['right'], ['left', 'left']];
  const places = options.at ? [[options.at, options.at === 'left' ? 'left' : undefined]]
    : [['above'], ['above', 'left'], ...beside];
  const tried = [];
  for (const [side, names] of places) {
    const found = stackAt(view, part, side === 'above' ? 'above' : side, options, names);
    const covered = options.avoid.find(([, shape]) => hits(found.box, shape));
    if (!covered) return found;
    tried.push({ ...found, covered: covered[0] });
  }
  const names = [...new Set(tried.map((t) => `'${t.covered}'`))].join(', ');
  const sides = [...new Set(places.map(([side]) => side))].join(' and ');
  options.faults.push(`view '${view.id}' ${VIEWS.noPlace}: ${sides} of '${view.of}' it would cover ${names}`);
  return tried[0];
}

/** Height over the sheets and names; width over what a narrow window frames, the part among them. */
function sizeFaults(view, drawn, [left, , right], faults, turned) {
  const most = { ...LIMITS, ...(turned === true ? TURNED_LIMITS : turned) };
  const boxes = drawn.map((set) => bounds(set.points));
  if (boxes.some(([, y0, , y1]) => y1 - y0 > most.high)) faults.push(`view '${view.id}' ${turned ? `is more than ${most.high} units high` : VIEWS.high}`);
  if (right - left > most.wide) faults.push(`view '${view.id}' ${turned ? `is more than ${most.wide} units wide with its part and names` : VIEWS.wide}`);
}

/** The stretch of a process bar its sheets stand over: a set length, about the middle, where its name is. */
function overName(bar) {
  const middle = bar.nameX ?? (bar.x0 + bar.x1) / 2;
  return { ...bar, x0: middle - BAR_SHEET / 2, x1: middle + BAR_SHEET / 2 };
}

/**
 * The group of one made view, one set for each lit set asked for and one for none lit. `part` is the closed
 * box in the world and `shape` its outline on the screen; `avoid` lists [id, outline] of the parts to keep clear.
 */
export function drawView(view, node, given) {
  const options = { project: PARALLEL.project, ...given };
  if (options.turned && view.form === 'boards') {
    return posedView(view, {}, options, BOARDS_LIMITS,
      (pose, lit, set) => boardsPicture(view, node, pose, { camera: options.camera, marks: options.marks, lit, set }));
  }
  if (options.turned && view.lay === 'board') {
    return posedView(view, {}, options, BOARDS_LIMITS,
      (pose, lit) => layPicture(view, node, pose, { project: options.project, marks: options.marks, lit }));
  }
  const part = node.shape === 'proc' && !options.turned ? overName(node) : node;
  const { drawn, box } = options.turned ? findStack(view, nameAtOf(node), options) : findPlace(view, part, options);
  // Of a base only the stretch that comes apart counts, with its name, however far the slab runs.
  const stands = options.turned && node.shape === 'slab' ? stretchOf(nameAtOf(node), options) : options.shape;
  const framed = bounds([...corners(box), ...stands]);
  if (!options.flat) sizeFaults(view, drawn, framed, options.faults, options.turned);
  const [x0, y0, x1, y1] = framed;
  const ids = view.items.flatMap((item) => [item, ...(item.inside ?? [])].map((entry) => entry.id));
  // Under the turning view a sheet inside an item is also named through it: `view.item.sheet`.
  if (options.turned) ids.push(...view.items.flatMap((item) => (item.inside ?? []).map((sheet) => `${item.id}.${sheet.id}`)));
  const apart = options.turned && view.part !== 'shut' && node.shape === 'box' && !options.at;
  ids.push(...(view.links ?? []).flatMap((link) => link.id ?? []));
  return viewGroup(view, drawn, ids, [x0, y0, x1, y1], apart ? 'data-apart="" ' : '');
}

/** The group of a made view, one set for each lit set, each {key, svg}. `more` are further attributes. */
function viewGroup(view, sets, ids, [x0, y0, x1, y1], more = '', stands = {}) {
  // Gates belong to a flow: the view is of its first end, and the other stays with it.
  const other = stands.with ? `data-with="${stands.with}" ` : '';
  return `<g id="open-${view.id}" class="view" style="display:none" data-part="${stands.of ?? view.of}" data-made="${view.form}" `
    + `${other}${more}data-items="${ids.join(' ')}" data-box="${f0(x0)} ${f0(y0)} ${f0(x1 - x0)} ${f0(y1 - y0)}">`
    + `${sets.map((set) => `<g class="set" data-lit="${set.key}">${set.svg}</g>`).join('')}</g>`;
}

/** One set of pictures for each lit set asked for and one for none lit. */
const litSets = (sets) => [...new Map([[], ...sets].map((lit) => [[...lit].sort().join(' '), lit]))];

/** Where gates may stand, the first that is clear is taken: higher, their names on the left, then back along the line. */
function gatePlaces() {
  const lifts = [GATE.open.lift, ...GATE.lower, ...GATE.higher];
  return [{}, { left: true }, { back: BACK }, { back: BACK, left: true }]
    .flatMap((more) => lifts.map((lift) => ({ ...more, lift })));
}

/** Gates lifted out over their flow. `route` gives the flow's path in the world at each strength of the camera. */
export function drawGates(view, route, options) {
  const [part, other] = view.of.split('>');
  // Shut, they stand where the camera has them: at the drawing's strength (`out`), then settled (`row`).
  const at = { shut: 1, out: 1, row: 0, open: 0 };
  const picture = (place) => (pose, lit) => gatesPicture(view, route.way(at[pose]), pose, {
    project: (x, y, z) => options.camera.at(x, y, z, at[pose]), marks: options.marks, lit, ...place,
  });
  const opened = (place) => litSets(options.sets).map(([, lit]) => picture(place)('open', lit));
  // Clear of the parts beside the flow: as high as the live picture has them, or lower where that would stand on one.
  const clear = (drawn) => {
    const box = bounds(drawn.flatMap((each) => each.points));
    return !options.avoid.some(([, shape]) => hits(box, shape));
  };
  // And no gate or gate's name may lie on the name of any part, the two ends of the flow included.
  const stoodOn = (drawn) => options.names.find(([, name]) => drawn.some(({ gates, names }) => (
    [...gates, ...names].some((shape) => meets(name, shape)))));
  const places = gatePlaces();
  let chosen = places.find((place) => {
    const drawn = opened(place);
    return clear(drawn) && !stoodOn(drawn);
  });
  if (!chosen) { // today's place, and say what it lies on
    chosen = places.find((place) => clear(opened(place))) ?? places[0];
    const under = stoodOn(opened(chosen));
    if (under) {
      options.faults.push(`view '${view.id}' ${VIEWS.noPlace}: over '${view.of}' its gates or their names would lie `
        + `on the name of '${under[0]}'`);
    }
  }
  return posedView(view, { of: part, with: other }, options, BOARDS_LIMITS, picture(chosen));
}

/**
 * A view that stands over its part, which stays: `draw(pose, lit, set)` gives {svg, points}. Where it stands is
 * settled by the last pose, `open`.
 */
function posedView(view, stands, options, limits, draw) {
  const sets = litSets(options.sets).map(([key, lit], set) => (
    { key, points: draw('open', lit, set).points, svg: draw(options.state ?? 'open', lit, set).svg }));
  const box = bounds(sets.flatMap((set) => set.points));
  const covered = options.avoid.find(([, shape]) => hits(box, shape));
  if (covered) options.faults.push(`view '${view.id}' ${VIEWS.noPlace}: over '${view.of}' it would cover '${covered[0]}'`);
  const framed = bounds([...corners(box), ...options.shape]);
  sizeFaults(view, sets, framed, options.faults, limits);
  return viewGroup(view, sets, view.items.map((item) => item.id), framed, '', stands);
}

// The closed look, drawn on a face of the part.

/** One seam for each boundary between layers, across the face. */
function seams(at, count) {
  return Array.from({ length: count - 1 }, (_, i) => {
    const v = (i + 1) / count;
    const [[ax, ay], [bx, by]] = [at(0, v), at(1, v)];
    return `<line class="seam" x1="${f1(ax)}" y1="${f1(ay)}" x2="${f1(bx)}" y2="${f1(by)}"/>`;
  }).join('');
}

/** A small window with a node for each step, joined left to right: a fork as a fork, `back` as a return line. */
function nodes(at, view, radius) {
  const rows = rowsOf(view.items);
  const places = new Map(rows.flatMap((row, i) => row.map((item, j) => [item.id, [
    (i + 0.5) / rows.length, row.length > 1 ? 0.68 - j * 0.44 : 0.46,
  ]])));
  const join = (a, b) => `<polyline class="join" points="${pointList([at(...places.get(a)), at(...places.get(b))])}"/>`;
  const joins = rows.slice(1).flatMap((row, i) => rows[i].flatMap((a) => row.map((b) => join(a.id, b.id))));
  const back = () => {
    const [from, to] = view.back.map((id) => places.get(id));
    return `<polyline class="return" points="${pointList([at(...from), at(from[0], 0.94), at(to[0], 0.94), at(...to)])}"/>`;
  };
  const dots = [...places.values()].map((place) => {
    const [x, y] = at(...place);
    return `<circle class="node" cx="${f1(x)}" cy="${f1(y)}" r="${radius}"/>`;
  });
  return `${face('window', [at(0, 0), at(1, 0), at(1, 1), at(0, 1)])}${joins.join('')}${view.back ? back() : ''}${dots.join('')}`;
}

/** The closed look of a view on the rectangle of a front face: {x0, x1, y, z0, z1} in the world. */
export function closedLook(view, box, { K: k, M: m, project }) {
  const flatAt = (u, v) => [box.x0 + u * (box.x1 - box.x0) + k * box.y, (0 - m) * box.y - (box.z0 + v * (box.z1 - box.z0))];
  const tilted = m !== 0;
  let at = flatAt;
  if (tilted) at = box.top ? topFace(box, project).at : frontFace(box, project).at;
  const radius = k ? NODE : NODE - 0.6; // the flat window is lower
  return `<g class="look">${view.form === 'layers' ? seams(at, view.items.length) : nodes(at, view, radius)}</g>`;
}
