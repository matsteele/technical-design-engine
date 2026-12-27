// The rough picture: a scene in, one SVG out. No coordinates are typed.
import { DesignError } from './config.js';
import {
  BACK_DEEP, BACK_HIGH, BACK_LONG, END_GAP, floorCorners, floorJobs, floorPath, floorWords, layBackRow,
} from './floor.js';
import { SHAPE_HIGH, SHAPE_WIDE } from './shapes.js';
import { TILE, courseHigh, tile } from './phase-art.js';
import { f0, f1, fixed, sum } from './fmt.js';
import {
  artStyle, K, M, PARALLEL, TURNED, nameHigh, drawMark, escape, frontFace, parallel, pointList, project, topFace,
} from './kit.js';
import { PIPE, pipe } from './pipe.js';
import { layPlaced, placed, placedWords } from './placed.js';
import {
  Router, bounds, compare, corners, hits, hull, overlap, personPorts, placeLabel, ports, segments, width,
} from './lines.js';
import { PLACES } from './load.js';
import { TURNING } from './look.js';
import {
  NEAR, layPeople, peopleWords, screenPath,
} from './people.js';
import {
  NAME_SIZE, handOn, handOnRect, layPlates, legSvg, legsOf, noteRect, placeLegWord, plateFar,
} from './plates.js';
import { listed, pair } from './roles.js';
import {
  LOOK_STYLE, VIEW_STYLE, closedLook, drawGates, drawView,
} from './views.js';
import { renderTurned } from './turned.js';

const BUILT = ['not-started', 'in-progress', 'exists']; // least built first
export const DEPTH = 90;
const SLAB = 32;
export const STYLE = `.drawing{font-family:Helvetica,Arial,sans-serif;fill:var(--ink,#23272b)}
.drawing polygon,.drawing .figure{stroke:var(--edge,#4a5056);stroke-width:1.2;stroke-linejoin:round}
.drawing .top{fill:var(--top,#fbfbf9)} .drawing .front{fill:var(--front,#e9e9e5)}
.drawing .side,.drawing .figure{fill:var(--side,#d5d5cf)}
.drawing .slab .top{fill:var(--slab-top,#e6e3dc)} .drawing .slab .front{fill:var(--slab-front,#d6d2c8)}
.drawing .slab .side{fill:var(--slab-side,#c3bfb4)}
.drawing .focus .top{fill:var(--focus-top,#465463)} .drawing .focus .front{fill:var(--focus-front,#384452)}
.drawing .focus .side{fill:var(--focus-side,#2b343f)} .drawing .focus text{fill:var(--focus-ink,#fff)}
.drawing .not-started polygon{stroke-dasharray:5 4}
.drawing .mark{fill:var(--paper,#fff);stroke:var(--ink,#23272b);stroke-width:1.8}
.drawing text{font-size:16px;font-weight:600;text-anchor:middle;dominant-baseline:central}
.drawing text.small{font-size:13px;font-weight:400;paint-order:stroke;stroke:var(--paper,#fff);stroke-width:3px}
.drawing .ground polygon{fill:none;stroke:var(--quiet,#666d74);stroke-width:1}
.drawing text.band{font-size:13px;font-weight:400;text-anchor:start;fill:var(--quiet,#666d74)}
.drawing .drop{stroke:var(--quiet,#666d74);stroke-width:1;opacity:.55}
.drawing .rule{stroke:var(--rule,#d4d4ce)} .drawing .head{fill:var(--edge,#4a5056);stroke:none}
.drawing .flow{fill:none;stroke:var(--edge,#4a5056);stroke-width:1.5;stroke-linejoin:round}
.drawing .lit polygon,.drawing .lit .figure,.drawing .lit-hover polygon{stroke:var(--lit,#c25a00);stroke-width:3}`;
// Written only into a drawing that has a plate.
export const PLATE_STYLE = `.drawing .proc .top{fill:var(--top,#fbfbf9);fill-opacity:.93}
.drawing .proc .front{fill:var(--side,#d5d5cf)} .drawing .proc .side{fill:var(--slab-side,#c3bfb4)}
.drawing .proc text{font-size:15px} .drawing .leg line{stroke:var(--edge,#4a5056);stroke-width:1.2}`;
// Written only into a drawing that has a floor.
export const FLOOR_STYLE = '.drawing .floor{fill:var(--floor,#f3f2ee);stroke:var(--quiet,#666d74);stroke-width:.8}';

function wrap(name) {
  const lines = [''];
  for (const word of name.split(/\s+/).filter(Boolean)) {
    const joined = `${lines.at(-1)} ${word}`.trim();
    if (lines.at(-1) && width(joined) > 125) lines.push(word);
    else lines[lines.length - 1] = joined;
  }
  return lines;
}

/** Every line to draw between boxes. Flat, one process also joins the next by a line. */
export function joins(scene, flat) {
  const next = scene.processes.filter((q) => flat && scene.roles.processes.get(q.id).next)
    .map((q) => [q.id, q.to, q.hands_on ?? '', 1]);
  return [...scene.roles.joins, ...next];
}

// Layout: every part gets a box in world space, x along the row, y back, z up.

function makeNode(context, item, minWidth, shape, y0, y1) {
  const lines = shape === 'proc' || shape === 'slab' ? [item.name] : wrap(item.name); // these two write it on one line
  const flat = context.flat;
  const phases = context.turned ? context.scene.phased?.of.get(item.id) : undefined;
  const node = {
    id: item.id, name: item.name, lines, shape,
    place: item.place ?? 'process', state: item.state ?? 'exists', focus: item.id === context.scene.focus,
    mark: item.mark && context.scene.marks[item.mark],
    turn: item.motion && { part: item.id, by: context.scene.processes.filter((q) => q.uses?.includes(item.id)).map((q) => q.id) },
    view: context.scene.views.find((view) => view.of === item.id),
    // The turning view alone draws shapes.
    form: context.turned ? item.shape : undefined,
    figures: item.figures,
    file: context.turned && item.file
      ? { count: item.file.versions, mark: item.file.mark && context.scene.marks[item.file.mark] } : undefined,
    x0: 0, x1: Math.max(minWidth, (context.turned && (SHAPE_WIDE[item.shape] ?? 96 + 22 * ((item.figures ?? 1) - 1))) || 0, Math.max(...lines.map((line) => width(line))) + 22),
    y0: flat ? 0 : y0, y1: flat ? 0 : y1,
  };
  if (phases) {
    Object.assign(node, { phases, course: courseHigh(phases, shape) });
    if (shape === 'proc') node.x1 = Math.max(node.x1, width(item.name) + 22 + 2 * (TILE * phases.length + 10)); // the name stays clear of the tiles
  }
  context.nodes.set(item.id, node);
  return node;
}

function moveTo(node, x0) {
  [node.x0, node.x1] = [x0, x0 + node.x1 - node.x0];
}

/** The built and own parts, standing in one row. */
function layRow(context, byPlace) {
  const { scene, k, flat } = context;
  const row = [...byPlace.built, ...byPlace.own];
  let cursor = 0;
  row.forEach((p, i) => {
    const bases = byPlace.base.filter((b) => (p.extends ?? []).includes(b.id)).map((b) => width(b.name) + 10);
    const node = makeNode(context, p, Math.max(p.id === scene.focus ? 128 : 104, ...bases), 'box', 0, DEPTH);
    if (i) { // the gap holds the verb between neighbours
      const verbs = scene.flows
        .filter((f) => pair(f.from, f.to) === pair(row[i - 1].id, p.id))
        .map((f) => width(f.verb ?? '', 13, false));
      // Turned, a line starts past the side face it leaves, and a gap opens only as far as its verb then needs.
      if (context.turned) cursor += k * DEPTH + 20 + (context.push.gaps?.get(pair(row[i - 1].id, p.id)) ?? 0);
      else if (verbs.length) cursor += Math.max(...verbs) + (flat ? 40 : k * DEPTH + 24);
      else cursor += flat ? 36 : 46;
      if (p.place === 'own' && row[i - 1].place !== 'own') cursor += 26;
    }
    moveTo(node, cursor);
    cursor = node.x1;
  });
  return row;
}

/** A base spans what extends it. Overlapping slabs stack, the widest lowest. */
function laySlabs(context, byPlace, row) {
  const { nodes, k } = context;
  const slabs = byPlace.base.map((b) => {
    const users = row.filter((p) => (p.extends ?? []).includes(b.id)).map((p) => nodes.get(p.id));
    const node = makeNode(context, b, 0, 'slab', -48, DEPTH + 14);
    const need = node.x1;
    if (users.length) {
      node.x0 = Math.min(...users.map((u) => u.x0)) - 12;
      node.x1 = Math.max(Math.max(...users.map((u) => u.x1)) + 12, node.x0 + need);
    } else {
      const others = [...nodes.values()].filter((s) => s !== node).map((s) => s.x0);
      moveTo(node, (others.length ? Math.min(...others) : 0) - need - k * 180 - 40);
    }
    return node;
  });
  const placed = [];
  for (const s of [...slabs].sort((a, b) => (a.x0 - a.x1) - (b.x0 - b.x1))) {
    const levels = placed.filter((o) => s.x0 < o.x1 && o.x0 < s.x1).map((o) => o.level + 1);
    s.level = levels.length ? Math.max(...levels) : 0;
    s.z0 = Math.max(0, ...levels.length ? placed.filter((o) => s.x0 < o.x1 && o.x0 < s.x1).map((o) => o.z1) : []);
    s.z1 = s.z0 + SLAB + (s.course ?? 0);
    s.under = [...placed];
    placed.push(s);
  }
  return slabs;
}

function raiseRow(context, row, slabs) {
  const { nodes, flat } = context;
  for (const p of row) {
    const node = nodes.get(p.id);
    const middle = (node.x0 + node.x1) / 2;
    const under = slabs.filter((s) => s.x0 <= middle && middle <= s.x1 && p.place === 'built').map((s) => s.z1);
    node.z0 = under.length ? Math.max(...under) : (p.place === 'own' && !flat ? 0 : SLAB);
    const tall = context.turned ? Math.max(node.focus ? 58 : 44, nameHigh(node.lines)) : (node.focus ? 64 : 44);
    node.z1 = node.z0 + Math.max(tall, SHAPE_HIGH[node.form] ?? 0) + (node.course ?? 0);
  }
}

const BAR_LOOK = 110; // the right end of a bar that opens, kept for its closed look

/** A chain of processes steps downwards, one lane each. */
function layBars(context) {
  const { scene, nodes } = context;
  const bars = [];
  const lanes = [];
  const laneOf = new Map();
  const before = new Map(scene.processes.filter((q) => q.to).map((q) => [q.to, q.id]));
  for (const q of scene.processes) {
    const used = (q.uses ?? []).map((id) => nodes.get(id)).filter(Boolean);
    const x0 = used.length ? Math.min(...used.map((u) => u.x0)) : 0;
    const node = makeNode(context, q, 0, 'proc', 0, 16);
    const built = used.filter((u) => BUILT.includes(u.state)).map((u) => BUILT.indexOf(u.state));
    node.state = q.state || BUILT[built.length ? Math.min(...built) : 2];
    const need = Math.max(width(q.name) + 40, width(`in: ${q.in ?? ''}`, 13, false) + 20);
    node.x0 = x0;
    node.x1 = Math.max(x0 + need + (node.view ? BAR_LOOK : 0), ...used.map((u) => u.x1));
    let lane = (laneOf.get(before.get(q.id)) ?? -1) + 1;
    const reach = node.x1 + width(q.hands_on ?? '', 13, false) + 30;
    while (lane < lanes.length && lanes[lane].some(([a, b]) => x0 < b && a < reach)) lane += 1;
    while (lanes.length <= lane) lanes.push([]);
    lanes[lane].push([x0, reach]);
    node.lane = lane;
    laneOf.set(q.id, lane);
    bars.push(node);
  }
  return { bars, laneCount: lanes.length };
}

/** The flat picture's people, after the end of the row. */
function standPeople(people, right) {
  let edge = right + 80;
  for (const node of people) {
    moveTo(node, edge);
    [node.z0, node.z1] = [SLAB, SLAB + 44];
    edge = node.x1 + 40;
  }
}

const middle = (node) => (node.x0 + node.x1) / 2;

/** Outside systems in the flat picture: a band above, each over the parts it feeds. */
function layBand(context, byPlace, right) {
  const { nodes } = context;
  const behind = byPlace.behind.map((p) => {
    const node = makeNode(context, p, BACK_LONG, 'box', 0, 0);
    const fed = listed(p.feeds).map((id) => nodes.get(id)).filter(Boolean).map(middle);
    moveTo(node, (fed.length ? sum(fed) / fed.length : right / 2) - node.x1 / 2);
    return node;
  });
  const ordered = [...behind].sort((a, b) => a.x0 - b.x0);
  for (let i = 1; i < ordered.length; i += 1) {
    moveTo(ordered[i], ordered[i].x0 + Math.max(0, ordered[i - 1].x1 + 18 - ordered[i].x0));
  }
  let limit = right;
  for (const node of [...ordered].reverse()) {
    if (node.x1 > limit) moveTo(node, node.x0 - (node.x1 - limit));
    limit = node.x0 - 18;
  }
  return behind;
}

/** Outside systems on the floor behind the row, every box as deep as the longest name needs. */
function layBehind(context, byPlace, right, over) {
  const { nodes, scene } = context;
  const rows = Math.max(...byPlace.behind.map((p) => wrap(p.name).length));
  // Under the turning view the name is on the front: a long one makes the box taller, not deeper.
  const deep = context.turned ? BACK_DEEP : Math.max(BACK_DEEP, Math.ceil((17 * rows + 14) / context.projection.M));
  const standing = [...nodes.values()].filter((node) => ['base', 'built', 'own'].includes(node.place));
  const behind = byPlace.behind.map((p) => makeNode(context, p, BACK_LONG, 'box', 0, deep));
  const fallback = (node) => {
    const fed = listed(scene.parts.find((p) => p.id === node.id).feeds).map((id) => nodes.get(id)).filter(Boolean);
    return fed.length ? sum(fed.map(middle)) / fed.length : right / 2;
  };
  const arrivals = joins(scene).map(([from, to]) => ({ from, to, bar: nodes.get(from), fore: nodes.get(to) }))
    .filter(({ bar, fore }) => bar?.place === 'process' && ['base', 'built', 'own'].includes(fore?.place));
  context.floor = layBackRow(behind, floorJobs(joins(scene), nodes), standing,
    {
      right, fallback, over, projection: context.projection, push: context.push.back, reach: context.push.reach,
      high: context.turned ? (node) => Math.max(BACK_HIGH, nameHigh(node.lines), SHAPE_HIGH[node.form] ?? 0) : undefined,
    }, arrivals);
  return behind;
}

const SLAB_LOOK = 112; // the right end of a base that a mark or a closed look takes, clear of climbing lines

/** A base's name moves right until it clears each line that climbs its front, and the base grows to hold it. */
function clearBaseNames(slabs, links, turned) {
  for (const slab of slabs) {
    const started = slab.state === 'in-progress' ? 14 : 0;
    const climbs = links.filter(({ fore, px }) => fore.place !== 'base' && fore.z0 > 0 && px > slab.x0 && px < slab.x1)
      .map(({ px }) => px).sort((a, b) => a - b);
    const long = width(slab.name);
    let shift = started ? 22 : 12;
    for (const c of climbs) {
      const from = slab.x0 + shift - started;
      if (c > from - 12 && c < slab.x0 + shift + long + 12) shift = c - slab.x0 + 12 + started;
    }
    slab.nameShift = shift;
    const beside = slabs.filter((o) => o !== slab && o.level === slab.level && o.x0 >= slab.x1).map((o) => o.x0 - 8);
    // Turned, the name and the mark share the front: the base is long enough for both.
    const marked = turned && slab.mark ? SLAB_MARK : 0;
    let end = Math.max(slab.x1, slab.x0 + shift + long + 10 + marked);
    const look = slab.mark || slab.view ? SLAB_LOOK : 0;
    for (const c of climbs) if (look && c > end - look && c < end + 12) end = c + look;
    slab.x1 = Math.min(end, Math.max(slab.x1, Math.min(1e9, ...beside)));
  }
}

/** The tilted picture: plates over the row, people and outside systems on its floor. */
function layStanding(context, byPlace, row, slabs, warnings) {
  const rowNodes = row.map((p) => context.nodes.get(p.id));
  // The plates stand where they would without the courses.
  const high = rowNodes.length ? Math.max(...rowNodes.map((n) => n.z1 - (n.course ?? 0))) : SLAB;
  const standing = [...context.nodes.values()];
  const right = standing.length ? Math.max(...standing.map((n) => n.x1)) : 0;
  const people = byPlace.front.map((p) => makeNode(context, p, 96, 'person', 0, 0));
  context.plates = layPlates(context, makeNode, high, warnings);
  context.links = layPeople(context, people, rowNodes);
  clearBaseNames(slabs, context.links, context.turned);
  const over = plateFar(context.plates, context.projection);
  if (byPlace.behind.length) layBehind(context, byPlace, right, over);
  const hidden = Math.max(DEPTH, ...standing.map((node) => node.y1 + node.z1 / context.projection.M));
  context.far = context.floor?.far ?? Math.max(hidden, over) + 24;
}

/** The flat picture: bars above the parts they use, outside systems in a band above them. */
function layBands(context, byPlace) {
  const placed = [...context.nodes.values()];
  const high = placed.length ? Math.max(...placed.map((n) => n.z1)) : SLAB;
  const right = placed.length ? Math.max(...placed.map((n) => n.x1)) : 0;
  const people = byPlace.front.map((p) => makeNode(context, p, 96, 'person', 0, 0));
  const { bars, laneCount } = layBars(context);
  standPeople(people, right);
  const behind = byPlace.behind.length ? layBand(context, byPlace, right) : [];
  const lowest = high + 70;
  for (const node of bars) {
    node.z0 = lowest + (laneCount - 1 - node.lane) * 78;
    node.z1 = node.z0 + 34;
  }
  for (const node of behind) {
    node.z0 = laneCount ? lowest + laneCount * 78 + 20 : high + 80;
    node.z1 = node.z0 + 44;
  }
}

export function layout(scene, flat, warnings, turned = false, push = { back: 0, front: 0 }) {
  const tilted = turned ? TURNED : PARALLEL;
  const projection = flat ? parallel(0, 0) : tilted;
  const context = {
    scene, flat, turned, push, projection, k: projection.K, m: projection.M, nodes: new Map(), plates: [], links: [],
  };
  const byPlace = Object.fromEntries(PLACES.map((place) => [
    place, scene.parts.filter((p) => p.place === place).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
  ]));
  if (turned && placed(scene)) {
    const make = (item, minWidth, shape) => makeNode(context, item, minWidth, shape, 0, 0);
    const tall = (node) => Math.max(context.turned ? Math.max(node.focus ? 58 : 44, nameHigh(node.lines)) : 44, SHAPE_HIGH[node.form] ?? 0);
    return layPlaced(context, make, tall);
  }
  const row = layRow(context, byPlace);
  const slabs = laySlabs(context, byPlace, row);
  raiseRow(context, row, slabs);
  if (flat) layBands(context, byPlace);
  else layStanding(context, byPlace, row, slabs, warnings);
  return context;
}

// Drawing one part: its faces and its name.

function drawNode(node, { flat, projection }) {
  const { K: k, project } = projection;
  const { x0, x1, y0, y1, z0, z1 } = node;
  const out = [];
  const names = [];
  const box = (a, b, low, high) => {
    const front = [project(a, y0, low), project(b, y0, low), project(b, y0, high), project(a, y0, high)];
    const faces = flat ? [] : [
      ['side', [project(b, y0, low), project(b, y1, low), project(b, y1, high), project(b, y0, high)]],
      ['top', [project(a, y0, high), project(b, y0, high), project(b, y1, high), project(a, y1, high)]],
    ];
    for (const [name, points] of [...faces, ['front', front]]) {
      out.push(`<polygon class="${name}" points="${pointList(points)}"/>`);
    }
    return [[...faces.flatMap(([, points]) => points), ...front], front];
  };
  const text = (lines, cx, cy, { skew = false, left = false, size = 16 } = {}) => {
    lines.forEach((line, i) => {
      const dy = (i - (lines.length - 1) / 2) * 19;
      const w = width(line, size);
      const a = left ? 0 : -w / 2;
      if (skew) { // lies on the top face, leaning less than the face
        out.push(`<text transform="matrix(1,0,${fixed(-k * 0.6, 2)},0.88,${f1(cx)},${f1(cy)})" y="${f1(dy)}">`
          + `${escape(line)}</text>`);
        const around = [a, a + w].flatMap((u) => [dy - 8, dy + 8].map((v) => [cx + u - k * 0.6 * v, cy + 0.88 * v]));
        names.push(bounds(around));
      } else {
        const anchor = left ? ' style="text-anchor:start"' : '';
        out.push(`<text x="${f1(cx)}" y="${f1(cy + dy)}"${anchor}>${escape(line)}</text>`);
        names.push([cx + a, cy + dy - 8, cx + a + w, cy + dy + 8]);
      }
    });
  };
  for (const under of node.under ?? []) { // a leg, so a raised slab never floats
    if (!node.level || under.level !== 0) continue;
    for (const [a, b] of [[x0, Math.min(x1, under.x0)], [Math.max(x0, under.x1), x1]]) if (b > a) box(a, b, 0, z0);
  }
  const [points, front] = box(x0, x1, z0, z1);
  const lift = flat && node.view && node.shape === 'box' ? 11 : 0; // the flat box keeps its lower strip for the look
  const middle = (front[0][0] + front[1][0]) / 2;
  const mid = (front[0][1] + front[2][1]) / 2 - lift;
  const [cx, cy] = project((x0 + x1) / 2, (y0 + y1) / 2, z1);
  if (node.shape === 'slab') {
    text([node.name], front[0][0] + (node.nameShift ?? (node.state === 'in-progress' ? 22 : 12)), mid, { left: true });
  } else if (node.shape === 'proc' && !flat) {
    text(node.lines, ...project(node.nameX, (y0 + y1) / 2, z1), { skew: true, size: NAME_SIZE });
  } else if (node.shape === 'box' && !flat) {
    text(node.lines, cx, cy, { skew: true });
  } else {
    text(node.lines, middle, mid);
  }
  if (node.shape === 'person') {
    out.push(`<path class="figure" d="M${f1(cx - 17)},${f1(cy)} q0,-26 17,-26 q17,0 17,26 z"/>`
      + `<circle class="figure" cx="${f1(cx)}" cy="${f1(cy - 36)}" r="10"/>`);
    node.figure = [cx, cy];
    node.back = [project(x0, y1, z1), project(x1, y1, z1)];
    points.push([cx - 18, cy], [cx + 18, cy], [cx - 11, cy - 47], [cx + 11, cy - 47]);
  }
  if (node.view) out.push(closedLook(node.view, lookFace(node, flat), projection));
  if (node.mark && !flat) out.push(drawMark(node.view ? backOfTop(node, project) : markFace(node, project), node.mark, node.turn));
  if (node.state === 'in-progress' && names.length) { // the sign just before the name
    const [a, b, , d] = names[0];
    out.push(`<circle class="mark" cx="${f1(a - 9)}" cy="${f1((b + d) / 2)}" r="4.5"/>`);
    names.push([a - 14, b, a - 4, d]);
  }
  return { svg: out.join(''), shape: hull(points), names, front };
}

const LOOK_WIDE = 100; // the window of a closed look on a slab or a bar

/** The stretch of a part's front its closed look takes: all of a box, the right end of a slab or a bar. */
function lookFace({ shape, view, x0, x1, y0, y1, z0, z1 }, flat) {
  if (shape === 'proc' && !flat) { // a plate's front is too thin: the look lies on its top, at the right end
    return { top: true, x0: x1 - LOOK_WIDE - 6, x1: x1 - 8, y0: y0 + 7, y1: y1 - 7, z: z1 };
  }
  const left = shape === 'box' ? x0 : x1 - LOOK_WIDE - 6;
  const inset = view.form === 'layers' && shape === 'box' && !flat ? 0 : 6;
  const high = flat && shape === 'box' ? 0.48 : 1;
  const rise = view.form === 'steps' ? Math.min(6, (z1 - z0) * 0.14) : 0;
  return { x0: left + inset, x1: x1 - inset, y: y0, z0: z0 + rise, z1: z0 + (z1 - z0) * high - rise };
}

/** A part that shows a closed look on its front carries its mark at the back of its top. */
const backOfTop = ({ x0, x1, y0, y1, z1 }, project) => topFace(
  { x0: x0 + 8, x1: x1 - 8, y0: y0 + (y1 - y0) * 0.66, y1: y1 - 4, z: z1 }, project);

const SLAB_MARK = 96; // the stretch at the right end of a slab's front that its mark takes

/** Where a part's mark goes: the front of its box, or the right end of a slab's front, past its name. */
function markFace({ shape, x0, x1, y0, z0, z1 }, project) {
  const left = shape === 'slab' ? Math.max(x0, x1 - SLAB_MARK) : x0;
  const rise = (z1 - z0) * 0.14;
  return frontFace({ x0: left + 6, x1: x1 - 6, y: y0, z0: z0 + rise, z1: z1 - rise }, project);
}

/** Wholly new parts: a thin outline on open ground and a plain label. No slab. */
function openGround(own, { k, m, flat, links }, names, every) {
  const x0 = Math.min(...own.map((n) => n.x0)) - 14;
  const x1 = Math.max(...own.map((n) => n.x1)) + 14;
  let points;
  let x;
  let y;
  if (flat) {
    points = corners([x0, -Math.max(...own.map((n) => n.z1)) - 10, x1, 0]);
    [x, y] = [x0 + 8, -SLAB / 2];
  } else {
    points = [[x0, -48], [x1, -48], [x1, DEPTH + 14], [x0, DEPTH + 14]].map(([a, b]) => [a + k * b, -m * b]);
    [x, y] = [x0 - k * 34 + 10, m * 32];
  }
  const label = 'New, on its own';
  const long = width(label, 13, false);
  for (const c of links.map(({ px }) => px + k * -32).sort((a, b) => a - b)) { // where the lines cross its height
    if (c > x - 8 && c < x + long + 8) x = c + 10;
  }
  names.push([x, y - 8, x + width(label, 13, false), y + 8]);
  every.push(...points);
  const list = points.map(([a, b]) => `${f1(a)},${f1(b)}`).join(' ');
  return `<g class="ground"><polygon points="${list}"/>`
    + `<text class="band" x="${f1(x)}" y="${f1(y)}">${label}</text></g>`;
}

// Lines between parts, with their words.

/** Which side a line should leave and enter by. */
function sides(a, b) {
  if (a.place === 'front' && b.place === 'front') return a.x0 < b.x0 ? [0, 1] : [1, 0];
  if (a.place === 'process') return [0, b.place === 'process' ? null : 2];
  if (a.place === 'behind' || b.place === 'behind') return a.place === 'behind' ? [3, 2] : [2, 3];
  if (a.place === 'front' || b.place === 'front') return a.place === 'front' ? [2, 3] : [3, 2];
  return a.x0 < b.x0 ? [0, 1] : [1, 0];
}

/** Draw order of lines: along the row first, then short before long. */
function lineOrder([source, target], nodes, shapes) {
  const a = bounds(shapes.get(source));
  const b = bounds(shapes.get(target));
  const apart = [source, target].some((id) => ['front', 'behind'].includes(nodes.get(id).place));
  const far = Math.abs(a[0] + a[2] - b[0] - b[2]) + Math.abs(a[1] + a[3] - b[1] - b[3]);
  const outside = nodes.get(source).place === 'behind'; // left to right, so they do not cross
  return [Number(apart), outside ? a[0] : 0, far];
}

/** What the router must go round, and where each part takes a line. */
function prepareRouting(context, { shapes, fronts, names }, labels) {
  const { nodes } = context;
  const allPorts = new Map([...fronts.keys()].map((id) => [id, nodes.get(id).shape === 'person'
    ? personPorts(nodes.get(id), shapes.get(id), fronts.get(id)) : ports(shapes.get(id), fronts.get(id))]));
  const isSlab = (id) => nodes.get(id).shape === 'slab';
  const solid = [...shapes].filter(([id]) => !isSlab(id)).map(([, shape]) => shape);
  const soft = [...shapes].filter(([id]) => isSlab(id)).map(([, shape]) => shape);
  // A part that floor lines also end on takes each line from above at the place kept for it.
  const kept = new Map((context.floor?.above ?? []).map(({ from, to, at }) => [
    `${from} ${to}`, { at, stub: [at[0], at[1] - 18], dir: 2, cost: 0 },
  ]));
  const [x0, y0, x1, y1] = bounds([...shapes.values()].flat());
  const stubs = [...allPorts.values(), [...kept.values()]].flat().map((p) => p.stub);
  const router = new Router([x0 - 130, y0 - 70, x1 + 130, y1 + 70], stubs);
  for (const poly of solid) router.mark(router.blocked, poly, 7);
  for (const rect of [...names, ...labels]) router.mark(router.blocked, corners(rect), 4);
  for (const poly of soft) router.mark(router.slow, poly, 3);
  return { router, allPorts, kept, solid, soft };
}

export function connect(context, drawing, warnings) {
  const { scene, nodes } = context;
  const { shapes, names } = drawing;
  const lines = [];
  const labels = [];
  const notes = [];
  const fed = new Map();
  for (const q of scene.processes) { // what each process takes in
    if (!q.in) continue;
    const [x, y] = bounds(shapes.get(q.id));
    const rect = context.flat ? [x, y - 20, x + width(`in: ${q.in}`, 13, false) + 6, y - 3]
      : nodes.get(q.id).noteBox;
    notes.push({ rect, text: `in: ${q.in}`, from: q.id });
    labels.push(rect);
  }
  const { router, allPorts, kept, solid, soft } = prepareRouting(context, drawing, labels);
  const apartFrom = (p) => lines.every(({ path }) => [path[0], path.at(-1)].every(
    (q) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 18))
    && drawing.laid.every((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= END_GAP);
  const prefer = (id, side) => allPorts.get(id) // a port is used by one line only
    .map((p) => ({ ...p, cost: p.cost + (side !== null && p.dir !== side ? 70 : 0) }))
    .filter((p) => apartFrom(p.at));
  const lying = new Set([...(context.floor?.jobs ?? []), ...context.links, ...(context.between ?? [])]
    .map((j) => `${j.from} ${j.to}`));
  const ordered = joins(scene, context.flat).filter(([a, b]) => !lying.has(`${a} ${b}`))
    .map((join) => [lineOrder(join, nodes, shapes), join])
    .sort((a, b) => compare(a[0], b[0]));
  for (const [, [source, target, verb, heads]] of ordered) {
    const [outSide, inSide] = sides(nodes.get(source), nodes.get(target));
    const place = nodes.get(source).place;
    let ends = prefer(target, inSide);
    if (place === 'behind') { // ends run left to right, so two lines into one part do not cross
      const rightward = ends.filter((p) => p.at[0] > (fed.get(target) ?? -1e9) + 18);
      if (rightward.length) ends = rightward;
    }
    const starts = prefer(source, outSide);
    const reserved = kept.get(`${source} ${target}`);
    const path = (reserved && router.route(starts, [reserved])) || router.route(starts, ends);
    if (!path) {
      warnings.push(`no room for a line ${source} to ${target}`);
      continue;
    }
    const line = { path, heads, from: source, to: [target] };
    lines.push(line);
    if (place === 'behind') fed.set(target, path.at(-1)[0]);
    if (verb) {
      const rect = labelRect(verb, path, { solid, soft, names, labels, lines, lying: drawing.lying }, warnings);
      line.word = { rect, text: verb };
      labels.push(rect);
      router.mark(router.blocked, corners(rect), 3);
    }
  }
  return { lines, notes };
}

function labelRect(verb, path, { solid, soft, names, labels, lines, lying }, warnings) {
  const around = ([a, b]) => [
    Math.min(a[0], b[0]) - 2, Math.min(a[1], b[1]) - 2, Math.max(a[0], b[0]) + 2, Math.max(a[1], b[1]) + 2,
  ];
  const along = lines.flatMap((line) => segments(line.path).map(around));
  const taken = [...names, ...labels, ...along, ...lying];
  const rect = placeLabel(verb, path, solid, soft, taken);
  if (rect) return rect;
  warnings.push(`no clear place for '${verb}'`);
  const [x, y] = path[path.length >> 1];
  return [x, y - 17, x + width(verb, 13, false), y];
}

/**
 * The flat picture: a faint line from each bar down to each part it stands on, kept clear of outside systems and
 * names. The one to where a result lands (`landing`) is a line with its head and its word, laid before the routed
 * lines so that they keep off it.
 */
function drops(context, drawing, lines, landing, warnings) {
  const { shapes, names } = drawing;
  const { scene, nodes } = context;
  const out = [];
  const taken = [];
  const behind = [...shapes].filter(([id]) => nodes.get(id).place === 'behind').map(([, shape]) => shape);
  const bars = scene.processes.map((q) => bounds(shapes.get(q.id)));
  const lineSegments = lines.flatMap(({ path }) => segments(path));
  scene.processes.forEach((q, index) => {
    const bar = bars[index];
    const role = scene.roles.processes.get(q.id);
    for (const used of role.legs.filter((id) => (role.down === id) === landing)) {
      const [x0, y0, x1, y1] = bounds(shapes.get(used));
      const cost = (x) => {
        const strip = [x - 3, bar[3], x + 3, y0];
        return [
          Number(behind.some((p) => hits(strip, p))),
          names.filter((r) => overlap(strip, r)).length,
          Number(taken.some((t) => Math.abs(x - t) < 12)),
          bars.filter((b) => compare(b, bar) !== 0 && b[0] < x && x < b[2] && b[1] > bar[3]).length,
          Number(lineSegments.some(([a, b]) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[0] - x) < 8)),
        ];
      };
      const [first, ...others] = [0.5, 0.65, 0.35, 0.8, 0.2, 0.92, 0.08]
        .map((f) => Math.max(bar[0] + 4, Math.min(bar[2] - 4, x0 + f * (x1 - x0))));
      let x = first;
      let bestCost = cost(x);
      for (const choice of others) {
        const value = cost(choice);
        if (compare(value, bestCost) < 0) [x, bestCost] = [choice, value];
      }
      taken.push(x);
      if (!landing) {
        out.push(`<line class="drop" data-from="${escape(q.id)}" data-to="${escape(used)}" `
          + `x1="${f1(x)}" y1="${f1(bar[3])}" x2="${f1(x)}" y2="${f1((y0 + y1) / 2)}"/>`);
        continue;
      }
      const line = { path: [[x, bar[3]], [x, y0]], heads: 1, from: q.id, to: [used] };
      if (role.word) {
        const around = { solid: [...shapes.values()], soft: [], names, labels: [], lines: out, lying: [] };
        line.word = { rect: labelRect(role.word, line.path, around, warnings), text: role.word };
        names.push(line.word.rect);
      }
      drawing.lying.push(...segments(line.path).flatMap(([a, b]) => samples(a, b)));
      out.push(line);
    }
  });
  return out;
}

/** A line of a drawing without a look: its heads and its path, stopped short under them. */
function headsAndPath({ path, heads }) {
  const out = [];
  const ends = [[path.at(-2), path.at(-1)]];
  if (heads > 1) ends.push([path[1], path[0]]);
  const body = [...path];
  ends.forEach(([[ax, ay], [bx, by]], i) => {
    const size = Math.hypot(bx - ax, by - ay);
    const dx = (bx - ax) / size;
    const dy = (by - ay) / size;
    body[i ? 0 : body.length - 1] = [bx - dx * 8, by - dy * 8];
    out.push(`<polygon class="head" style="stroke:none" points="${f1(bx)},${f1(by)} `
      + `${f1(bx - dx * 10 + dy * 4.5)},${f1(by - dy * 10 - dx * 4.5)} `
      + `${f1(bx - dx * 10 - dy * 4.5)},${f1(by - dy * 10 + dx * 4.5)}"/>`);
  });
  out.push(`<path class="flow" d="${pathData(body)}"/>`);
  return out.join('');
}

const pathData = (path) => `M${path.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' L')}`;

/** The same line as a pipe, over its own centre line, which the checks read. */
const asPipe = ({ path, heads, halves, outlines }) => pipe(path, { halves: halves ?? path.map(() => PIPE / 2), heads, outlines })
  + `<path class="flow" d="${pathData(path)}"/>`;

/** The light under a line at its phase's stop: its pipe's outline once more, to be stroked wide. */
const stripOf = (drawn) => {
  const found = /<path class="(?:way|flow)" d="([^"]*)"/.exec(drawn);
  return found ? `<path class="strip" d="${found[1]}"/>` : '';
};

export const wordSvg = ({ rect, text, at, ground }, ends = '') => `<text class="small"${ends}${at ? ` data-at="${at}"` : ''}${ground ? ` data-ground="${ground}"` : ''} x="${f1((rect[0] + rect[2]) / 2)}" `
  + `y="${f1((rect[1] + rect[3]) / 2)}">${escape(text)}</text>`;

/**
 * One line: its head, path and word in one group that names its ends. `tube` draws it as a pipe, dashed where
 * `line.unbuilt` says an end is not started.
 */
export function lineSvg(line, tube = false, kind = 'line') {
  const classes = tube && line.unbuilt ? `${kind} unbuilt` : kind;
  const phase = line.phase ? ` data-phase="${line.phase}"` : '';
  const drawn = tube ? asPipe(line) : headsAndPath(line);
  return `<g class="${classes}" data-from="${escape(line.from)}" data-to="${escape([line.to].flat().join(' '))}"${phase}>`
    + `${line.phase ? stripOf(drawn) : ''}${drawn}${line.word ? wordSvg(line.word) : ''}</g>`;
}

/** Small boxes along a slanted stretch, so that a routed word keeps off it. */
function samples([ax, ay], [bx, by]) {
  const count = Math.ceil(Math.hypot(bx - ax, by - ay) / 12);
  return Array.from({ length: count + 1 }, (_, i) => [ax + (bx - ax) * i / count, ay + (by - ay) * i / count])
    .map(([x, y]) => [x - 3, y - 3, x + 3, y + 3]);
}

/** The lines that lie on the floor, with their words; routed words and lines then keep off them. */
function layFloorLines(context, drawing, warnings) {
  const solid = [...drawing.shapes].filter(([id]) => context.nodes.get(id).shape !== 'slab').map(([, shape]) => shape);
  const words = floorWords(context.floor.jobs, drawing.names, solid, warnings);
  const lines = context.floor.jobs.map((job) => {
    const rect = words.get(job);
    return { path: floorPath(job, context.projection), heads: job.heads, from: job.from, to: job.to, word: rect && { rect, text: job.verb } };
  });
  drawing.names.push(...words.values());
  drawing.laid.push(...lines.flatMap(({ path }) => [path[0], path.at(-1)]));
  drawing.lying.push(...lines.flatMap(({ path }) => segments(path).flatMap(([a, b]) => samples(a, b))));
  return lines;
}

/** The legs, the lines from plate to plate and the words of the process layer; routed lines keep off them. */
function layProcessLayer(context, drawing, warnings) {
  const legs = legsOf(context, context.plates);
  const strokes = legs.flatMap(({ foot, head, far }) => [[foot, head], ...(far ? [far] : [])]);
  const along = (path) => segments(path).flatMap(([a, b]) => samples(a, b));
  const taken = [...drawing.names, ...drawing.lying, ...strokes.flatMap(along)];
  for (const plate of context.plates.filter((p) => p.note)) {
    plate.noteBox = noteRect(plate, taken);
    taken.push(plate.noteBox);
    drawing.names.push(plate.noteBox);
  }
  const solid = [...drawing.shapes].filter(([id]) => ['box', 'proc'].includes(context.nodes.get(id).shape))
    .map(([, shape]) => shape);
  for (const leg of legs.filter((l) => l.word)) {
    leg.rect = placeLegWord(leg, taken, solid) ?? placeLegWord(leg, drawing.names, solid)
      ?? placeLegWord(leg, drawing.names);
    if (!leg.rect) {
      warnings.push(`no clear place for '${leg.word}'`);
      continue;
    }
    taken.push(leg.rect);
    drawing.names.push(leg.rect);
  }
  const byId = new Map(context.plates.map((plate) => [plate.id, plate]));
  const next = (plate) => byId.get(context.scene.roles.processes.get(plate.id).next);
  const handOns = context.plates.filter(next).map((plate) => {
    const found = handOn(plate, next(plate));
    const line = { path: found.path, heads: 1, from: plate.id, to: [next(plate).id] };
    if (plate.handsOn) {
      line.word = { rect: handOnRect(found, plate.handsOn), text: plate.handsOn };
      drawing.names.push(line.word.rect);
    }
    return line;
  });
  drawing.lying.push(...[...strokes, ...handOns.map((line) => line.path)].flatMap(along));
  return { legs, handOns };
}

/** The lines of the people, lying on the floor and climbing to the row, with their words. */
function layPeopleLines(context, drawing, warnings) {
  const { links } = context;
  const lines = links.map((link) => ({ path: screenPath(link, context.projection), heads: link.heads, from: link.from, to: link.to }));
  const solid = [...drawing.shapes].filter(([id]) => !['slab', 'proc'].includes(context.nodes.get(id).shape))
    .map(([, shape]) => shape);
  const strokes = lines.flatMap(({ path }) => segments(path).flatMap(([a, b]) => samples(a, b)));
  const words = peopleWords(links, lines, [...drawing.names, ...strokes], solid, warnings);
  lines.forEach((line, i) => {
    const rect = words.get(links[i]);
    if (rect) line.word = { rect, text: links[i].verb };
  });
  drawing.names.push(...words.values());
  drawing.laid.push(...lines.flatMap(({ path }) => [path[0], path.at(-1)]));
  drawing.lying.push(...strokes);
  return lines;
}

/** The labelled bands of the flat picture. */
function flatBands(shapes, shown, x0, x1) {
  const bands = [];
  const titles = [[['behind'], 'Outside systems'], [['process'], 'Processes'], [['built', 'own'], 'Parts'], [['base'], 'Base']];
  for (const [places, title] of titles) {
    const group = shown.filter((n) => places.includes(n.place)).map((n) => bounds(shapes.get(n.id)));
    if (!group.length) continue;
    const top = Math.min(...group.map((b) => b[1]));
    const bottom = Math.max(...group.map((b) => b[3]));
    bands.push(`<text class="band" x="${f0(x0)}" y="${f0((top + bottom) / 2)}">${title}</text>`);
    if (places[0] === 'behind' || places[0] === 'process') {
      bands.push(`<line class="rule" x1="${f0(x0)}" y1="${f0(bottom + 12)}" x2="${f0(x1)}" y2="${f0(bottom + 12)}"/>`);
    }
  }
  return bands;
}

export function partGroup(node, drawn, look) {
  const [x0, y0, x1, y1] = bounds([...drawn.shape, ...drawn.names.flatMap(corners)]);
  const main = look ? 'main' : 'focus'; // under the look the focus is a heavier line, not its own tone
  const classes = [node.shape, node.state, node.focus ? main : ''].filter(Boolean).join(' ');
  const storey = node.storey ? ` data-storey="${escape(node.storey)}"` : '';
  const phase = node.phases ? ` data-phase="${node.phases.join(' ')}"` : '';
  const uses = node.level !== undefined && node.uses ? ` data-uses="${escape(node.uses.join(' '))}"` : '';
  const lifts = node.lift ? ` data-lift="${node.lift.up}" data-on="${escape(node.lift.on)}"` : '';
  return `<g id="part-${escape(node.id)}" class="${classes}" data-place="${node.place}"${uses}${lifts} `
    + `data-state="${node.state}"${storey}${phase}${drawn.top ? ` data-top="${pointList(drawn.top)}"` : ''} data-box="${f0(x0)} ${f0(y0)} ${f0(x1 - x0)} ${f0(y1 - y0)}">`
    + `<title>${escape(node.name)}</title>${drawn.svg}</g>`;
}

export const SHOWN = { boxes: ['built', 'own'], layers: PLACES, processes: [...PLACES, 'process'] };
export const ORDER = { behind: 0, base: 1, built: 2, own: 2, entry: 2.5, bench: 3, process: 3, front: 4 };

/** The floor's polygon, where the tilted picture has a person or an outside system to stand on it. */
function floorSvg(context, shown, every) {
  const back = shown.filter((n) => n.place === 'behind');
  const people = shown.filter((n) => n.place === 'front');
  if (context.flat || !(back.length || people.length)) return [];
  const feet = shown.filter((n) => n.place !== 'process');
  const near = people.length ? Math.min(...people.map((n) => n.y0)) - 24 : NEAR;
  const points = floorCorners(feet, back, context.far, near, context.projection);
  every.push(...points);
  return [`<polygon class="floor" points="${pointList(points)}"/>`];
}

/** Each part's group, by the layer it is painted in. */
function drawParts(context, shown, drawing, every) {
  const opens = new Set([...context.scene.parts, ...context.scene.processes].filter((p) => p.opens).map((p) => p.id));
  const parts = { behind: [], bases: [], row: [], plates: [], people: [] };
  const layer = { behind: 'behind', base: 'bases', built: 'row', own: 'row', process: 'plates', front: 'people' };
  for (const node of shown) {
    const drawn = drawNode(node, context);
    drawing.shapes.set(node.id, drawn.shape);
    drawing.fronts.set(node.id, drawn.front);
    drawing.names.push(...drawn.names);
    drawing.labels.set(node.id, bounds(drawn.names.flatMap(corners)));
    every.push(...drawn.shape);
    const list = parts[layer[node.place]];
    list.push(partGroup(node, drawn, false));
    if (opens.has(node.id)) list.push(`<g id="open-${escape(node.id)}" style="display:none"></g>`);
  }
  return parts;
}

/** The made views of the parts on show, each clear of the parts its stops light. */
export function drawViews(scene, nodes, { shapes, labels, flows, model }, { asked, faults, flat, projectFor, camera, state, signs, turned }) {
  const stands = (view) => (view.form === 'gates' ? flows?.has(view.of) : shapes.has(view.of));
  return scene.views.filter(stands).map((view) => {
    const { lit: sets = [], parts = [] } = asked[view.id] ?? {};
    if (view.form === 'gates') {
      const ends = view.of.split('>');
      const avoid = parts.filter((id) => !ends.includes(id) && shapes.has(id)).map((id) => [id, shapes.get(id)]);
      return drawGates(view, flows.get(view.of), {
        sets, avoid, faults, state, camera, marks: scene.marks, shape: ends.flatMap((id) => shapes.get(id)),
        names: model.names.map((name) => [name.id, name.points]),
      });
    }
    const avoid = parts.filter((id) => id !== view.of && shapes.has(id)).map((id) => [id, shapes.get(id)]);
    const node = nodes.get(view.of);
    const shape = node.shape === 'proc' ? corners(labels.get(view.of)) : shapes.get(view.of); // a bar's ends may be cut
    return drawView(view, node, {
      sets, avoid, faults, flat, camera, state, signs, turned, marks: scene.marks, shape, label: labels.get(view.of), at: scene.layout?.[view.id]?.at,
      gap: scene.layout?.[view.id]?.gap, ...(projectFor && { project: projectFor(node) }),
    });
  });
}

const sheetMarks = (view) => view.items.some((item) => [item, ...(item.inside ?? [])].some((sheet) => sheet.mark));

/** A word that only the layout of placed parts draws stops the drawing anywhere else, so no line is lost unsaid. */
function refuseUndrawn(scene, turned) {
  if (turned && placed(scene)) return;
  const faults = placedWords(scene).map(([word, item]) => `scene: ${word} on ${item} is not drawn here. It needs `
    + `"look": "perspective" in design.json (without "flat") and, in scene.json, a part placed 'entry' or 'bench', `
    + `or 'layout.level'. Add what is missing, or take it out`);
  if (faults.length) throw new DesignError(faults.join('\n'));
}

/** The words a scene uses that only the perspective draws. */
function unseenWords({ parts, views, layout = {}, phased }) {
  const items = views.flatMap((view) => view.items);
  return [
    ...['shape', 'figures', 'file'].filter((key) => parts.some((p) => p[key])).map((key) => `'${key}' on a part`),
    ...[
      ["'links' on a view", views.some((view) => view.links)],
      ['"part": "shut" on a view', views.some((view) => view.part)],
      ['"form": "boards"', views.some((view) => view.form === 'boards')],
      ['"lay": "board"', views.some((view) => view.lay)],
      ["'lit_mark' on an item", items.some((item) => item.lit_mark !== undefined)],
      ["'gap' in layout", Object.values(layout).some((entry) => entry.gap !== undefined)],
      ["'layout.level'", layout.level],
      ["'phases'", phased],
    ].filter(([, used]) => used).map(([word]) => word),
  ];
}

/** The SVG text of a loaded scene. */
export function renderScene(scene, options = {}, warnings = []) {
  const { flat = false, step = 'processes', asked = {}, lifts = [], faults = [] } = options;
  if (options.look && flat) warnings.push("the perspective is ignored in a flat drawing");
  const turned = options.look === TURNING && !flat;
  if (!turned && scene.parts.some((p) => ['entry', 'bench'].includes(p.place))) { // only the turning view lays these out
    throw new DesignError(`scene: a part placed 'entry' or 'bench' needs "look": "perspective" in design.json`);
  }
  refuseUndrawn(scene, turned);
  if (turned) return renderTurned(scene, options, warnings);
  warnings.push(...scene.views.filter((view) => view.form === 'gates')
    .map((view) => `view '${view.id}': gates need "look": "perspective", and are not drawn`));
  const unseen = options.look === TURNING ? [] : unseenWords(scene); // a flat drawing has said it ignores the look
  if (unseen.length) warnings.push(`not drawn as written without "look": "perspective" in design.json: ${unseen.join(', ')}`);
  const context = layout(scene, flat, warnings);
  const shown = [...context.nodes.values()]
    .filter((n) => SHOWN[step].includes(n.place))
    .sort((a, b) => ORDER[a.place] - ORDER[b.place] || (a.level ?? 0) - (b.level ?? 0) || a.x0 - b.x0);
  const drawing = { shapes: new Map(), fronts: new Map(), labels: new Map(), names: [], lying: [], laid: [] };
  const every = [];
  const floor = floorSvg(context, shown, every);
  const own = shown.filter((n) => n.place === 'own');
  const ground = own.length && step !== 'boxes' ? [openGround(own, context, drawing.names, every)] : [];
  const parts = drawParts(context, shown, drawing, every);
  const whole = step === 'processes';
  const back = whole && context.floor ? layFloorLines(context, drawing, warnings) : [];
  const layer = whole && !flat ? layProcessLayer(context, drawing, warnings) : { legs: [], handOns: [] };
  const climbing = whole && !flat ? layPeopleLines(context, drawing, warnings) : [];
  const landing = whole && flat ? drops(context, drawing, [], true, warnings) : [];
  const { lines, notes } = whole ? connect(context, drawing, warnings) : { lines: [], notes: [] };
  const faint = whole && flat ? drops(context, drawing, lines, false, warnings) : [];
  const over = [...lines, ...layer.handOns, ...landing];
  for (const line of [...back, ...climbing, ...over]) {
    every.push(...line.path);
    if (line.word) every.push(...corners(line.word.rect));
  }
  for (const leg of layer.legs) every.push(leg.foot, leg.head, ...(leg.rect ? corners(leg.rect) : []));
  for (const note of notes) every.push(...corners(note.rect));
  const lying = (all) => all.map((line) => lineSvg(line, false, 'line on-floor'));
  const out = [
    ...floor, ...ground, ...parts.behind, ...lying(back), ...parts.bases, ...lying(climbing), ...parts.row,
    ...layer.legs.map((leg) => legSvg(leg, false)), ...parts.plates, ...parts.people, ...over.map((line) => lineSvg(line)),
    ...notes.map((n) => wordSvg(n, ` data-from="${escape(n.from)}"`)),
  ];
  const marked = !flat && shown.some((node) => node.mark);
  const views = drawViews(scene, context.nodes, drawing, { asked, faults, flat });
  out.push(...views);
  const looked = shown.some((node) => node.view);
  const art = marked || (views.length && !flat && scene.views.some((view) => sheetMarks(view)));
  const lid = !flat && shown.some((node) => node.place === 'process');
  const composed = whole && !flat && shown.some((node) => ['process', 'front'].includes(node.place));
  const { states, marks } = keyed(scene, shown, drawing.shapes, flat);
  const style = [STYLE, floor.length && FLOOR_STYLE, lid && PLATE_STYLE, looked && LOOK_STYLE,
    views.length && VIEW_STYLE, art && artStyle(out.join('') + keyArt(marks))].filter(Boolean).join('\n');
  return frame({
    flat, step, shown, states, marks, shapes: drawing.shapes, every, below: faint, out, style, composed,
  });
}

/** What the key names: the states of the parts and opened items drawn and, with "key": "marks", the marks in use. */
export function keyed(scene, shown, shapes, flat) {
  const drawnViews = scene.views.filter((view) => (view.form === 'gates' ? view.of.split('>').every((id) => shapes.has(id)) : shapes.has(view.of)));
  const sheets = drawnViews.flatMap((view) => view.items.flatMap((item) => [item, ...(item.inside ?? [])]));
  const drawnParts = scene.parts.filter((part) => shown.some((node) => node.id === part.id)); // these name their mark
  const used = [...drawnParts, ...sheets, ...drawnViews.flatMap((view) => view.links ?? [])].flatMap((each) => [each.mark, each.lit_mark]).filter(Boolean).flatMap((name) => name.split('+'));
  const marks = flat || scene.key !== 'marks' ? [] : [...new Set(used)]
    .map((name) => [name, scene.marks[name]]);
  return { states: new Set([...shown, ...sheets].map((each) => each.state)), marks };
}

/** The key's pictures as markup, so that the drawing has the rules their words need. */
export const keyArt = (marks) => marks
  .map(([, primitives]) => drawMark(frontFace({ x0: 0, x1: 22, y: 0, z0: 0, z1: 14 }), primitives)).join('');

const KEY_ROW = 20;
const KEY_WIDE = 900; // a narrower drawing still has a key this wide

/**
 * With "key": "marks" the marks in use stand after the states on the key's line: each one's picture, then its name. Past `right` they go on
 * a next line from `left`, so that many marks do not widen the drawing. Returns {svg, end, low}.
 */
function markKey(marks, from, top, { left, right }) {
  let [x, y, end] = [from, top, from];
  const svg = marks.map(([name, primitives]) => {
    const long = 27 + width(name, 12, false);
    if (x > left && x + long > right) [x, y] = [left, y + KEY_ROW];
    const face = frontFace({ x0: x, x1: x + 22, y: 0, z0: -(y + 7), z1: -(y - 7) });
    const entry = `<g class="key">${drawMark(face, primitives)}<text class="band" x="${f0(x + 27)}" y="${f0(y)}">${escape(name)}</text></g>`;
    end = Math.max(end, x + long);
    x += long + 16;
    return entry;
  });
  return { svg, end, low: y };
}

const CHIP = 18;

/** The key's line of phases: a numbered tile and name for each, and what no number means. Returns {svg, end, low}. */
function phaseKey(names, left, top, right) {
  let [x, y, end] = [left, top, left];
  const put = (long, make) => {
    if (x > left && x + long > right) [x, y] = [left, y + KEY_ROW + 4];
    const entry = make();
    end = Math.max(end, x + long);
    x += long + 22;
    return entry;
  };
  const svg = names.map((name, i) => put(CHIP + 8 + width(name, 13, false), () => (
    `<g class="key phase-key k${i + 1}" data-n="${i + 1}" role="img" aria-label="Phase ${i + 1}: ${escape(name).replaceAll('"', '&quot;')}">`
    + `${tile(i + 1, [x + CHIP / 2, y], CHIP, 'chip-key')}<text class="band" x="${f0(x + CHIP + 8)}" y="${f0(y)}">${escape(name)}</text></g>`)));
  const none = 'No number: here already.';
  svg.push(put(width(none, 13, false), () => `<g class="key phase-none"><text class="band" x="${f0(x)}" y="${f0(y)}">${none}</text></g>`));
  return { svg, end, low: y };
}

// What a part, an opened view and the turning view write for work in progress: a ring, made a half disc here.
const STARTED = /<circle class="mark" (cx="([^"]+)" cy="([^"]+)" r="4\.5")\/>/g;
const halfDisc = (cx, cy) => `<path class="half" d="M${cx},${f1(cy - 4.5)} a4.5,4.5 0 0 0 0,9 z" style="fill:var(--ink,#23272b);stroke:none"/>`;
const signed = (svg) => svg.replace(STARTED, (all, at, cx, cy) => (
  `<g class="sign" role="img" aria-label="in progress"><circle class="mark" ${at}/>${halfDisc(cx, Number(cy))}</g>`));

/** The same three signs as the page's text, for the key. */
const KEY_SIGNS = {
  exists: (x, y) => `<path d="M${f1(x - 4.5)},${f1(y)} l3,3.5 l6,-7.5" style="fill:none;stroke:var(--done,#3a7d55);stroke-width:1.8"/>`,
  'in-progress': (x, y) => `<circle class="mark" cx="${f1(x)}" cy="${f1(y)}" r="4.5"/>`,  // `signed` halves it
  'not-started': (x, y) => `<circle class="mark ring" cx="${f1(x)}" cy="${f1(y)}" r="4.5"/>`,
};

/** The key's line of states, each sign before its words. Returns {svg, end}. */
function stateKey(words, from, y) {
  let x = from;
  const svg = words.map(([state, word]) => {
    const entry = `<g class="key-sign">${KEY_SIGNS[state](x + 5, y)}</g><text class="band" x="${f0(x + 15)}" y="${f0(y)}">${word}</text>`;
    x += 15 + width(word, 13, false) + 16;
    return entry;
  });
  return { svg, end: x - 16 };
}

export function frame({ flat, step, shown, states, marks, shapes, every, below, out, style, composed, look, placed: given, phases }) {
  let [x0, y0, x1, y1] = bounds(every);
  let bands = [];
  if (flat && step !== 'boxes') { // the same places as labelled bands
    x0 -= 124;
    bands = flatBands(shapes, shown, x0, x1);
  }
  const words = [['in-progress', 'In progress.'], ['not-started', 'Dashed: not started.']]
    .filter(([state]) => states.has(state));
  if (words.length || marks.length) {
    y1 += 26;
    const said = stateKey(words.length ? [['exists', 'Solid: exists.'], ...words] : [], x0, y1);
    const pictured = markKey(marks, words.length ? said.end + 24 : x0, y1, { left: x0, right: Math.max(x1, x0 + KEY_WIDE) });
    bands.push(...said.svg, ...pictured.svg);
    x1 = Math.max(x1, said.end, marks.length ? pictured.end : x0);
    y1 = pictured.low + 8;
  }
  if (phases) {
    const listed = phaseKey(phases, x0, y1 + 18, Math.max(x1, x0 + KEY_WIDE));
    bands.push(...listed.svg);
    [x1, y1] = [Math.max(x1, listed.end), listed.low + 10];
  }
  const [x, y, w, h] = [x0 - 24, y0 - 24, x1 - x0 + 48, y1 - y0 + 48];
  return `<svg xmlns="http://www.w3.org/2000/svg" class="drawing${look ? ` ${look}` : ''}"${composed ? ' data-composition="lid"' : ''}${given ? ' data-placed=""' : ''}${phases ? ` data-phases="${phases.length}"` : ''} viewBox="${f0(x)} ${f0(y)} ${f0(w)} ${f0(h)}" `
    + `width="${f0(w)}" height="${f0(h)}">\n<style>${style}</style>\n${signed([...below, ...bands, ...out].join('\n'))}\n</svg>\n`;
}
