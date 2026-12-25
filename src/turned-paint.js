// One view of the turning view: the layout through the camera at one strength, as SVG and as what lies over what.
import { f1, fixed } from './fmt.js';
import { drawMark, escape, frontFace, pointList, topFace } from './kit.js';
import { bounds, corners, hull, segments } from './lines.js';
import { PIPE } from './pipe.js';
import { legSvg } from './plates.js';
import { closedLook } from './views.js';
import { ORDER, SHOWN, lineSvg, partGroup, wordSvg } from './scene.js';
import { figureOf, legsIn } from './turned-routes.js';
import { PITCH, boxesOf, floorOutline, nameCorners, nameOf } from './turned-world.js';

const LOOK_WIDE = 100; // the window of a closed look on a slab or a plate
const CLEAR_NAME = 6; // a seam on a front stops this far short of the name
const SLAB_MARK = 96; // the stretch at the right end of a slab's front that its mark takes
const EDGE_DEEP = 7; // the floor's edge on its near sides

export const shownIn = (context) => [...context.nodes.values()].filter((n) => SHOWN.processes.includes(n.place))
  .sort((a, b) => ORDER[a.place] - ORDER[b.place] || (a.level ?? 0) - (b.level ?? 0) || a.x0 - b.x0);

const polygon = (name, points) => `<polygon class="${name}" points="${pointList(points)}"/>`;

/** The three faces of a box that show: its right side, its top and its front. */
export function facesOf({ x0, x1, y0, y1, z0, z1 }, at) {
  return [
    ['side', [at(x1, y0, z0), at(x1, y1, z0), at(x1, y1, z1), at(x1, y0, z1)]],
    ['top', [at(x0, y0, z1), at(x1, y0, z1), at(x1, y1, z1), at(x0, y1, z1)]],
    ['front', [at(x0, y0, z0), at(x1, y0, z0), at(x1, y0, z1), at(x0, y0, z1)]],
  ];
}

/** A name painted on its front: it takes the front's slope and its size there. */
function painted(node, spec, sheet) {
  const { camera, s, at } = sheet;
  const [left, right] = [at(spec.x - 0.5, spec.y, spec.z), at(spec.x + 0.5, spec.y, spec.z)];
  const [e, f] = at(spec.x, spec.y, spec.z);
  const matrix = [right[0] - left[0], right[1] - left[1], 0, camera.scale(spec.x, spec.y, s), e, f]
    .map((value) => fixed(value, 4)).join(',');
  const anchor = spec.align === 'start' ? ' style="text-anchor:start"' : '';
  const circle = node.state === 'in-progress'
    ? `<circle class="mark" cx="${f1(spec.from - spec.x + 5)}" cy="0" r="4.5"/>` : '';
  const lines = node.lines.map((line, i) => (
    `<text${anchor} y="${f1((i - (node.lines.length - 1) / 2) * PITCH)}">${escape(line)}</text>`));
  return `<g class="name" transform="matrix(${matrix})">${circle}${lines.join('')}</g>`;
}

/** A mark: on the top of a box, or on the right end of a slab's front, past its name. */
function markOf(node, sheet) {
  const { x0, x1, y0, y1, z0, z1 } = node;
  const rise = (z1 - z0) * 0.14;
  if (node.shape === 'slab') {
    const left = Math.max(x0, x1 - SLAB_MARK) + 6;
    return frontFace({ x0: left, x1: x1 - 6, y: y0, z0: z0 + rise, z1: z1 - rise }, sheet.at);
  }
  const back = node.view && { y0: y0 + (y1 - y0) * 0.66, y1: y1 - 4 };
  return topFace({ x0: x0 + 8, x1: x1 - 8, y0: y0 + 8, y1: y1 - 8, ...back, z: z1 }, sheet.at);
}

/** The stretch of a part a closed look takes: all of a box, the right end of a slab or a plate. */
const lookSpan = ({ shape, x0, x1 }) => (shape === 'box' ? [x0, x1] : [x1 - LOOK_WIDE - 6, x1 - 8]);

/**
 * A closed view, in its own form's shape. Layers: the box is its layers, shut, a seam round its front and side
 * for each boundary. Steps: a chain of nodes along the top, forks and the way back included.
 */
function lookOf(node, spec, sheet) {
  if (!node.view) return '';
  const { x0, x1, y0, y1, z0, z1 } = node;
  const [from, to] = lookSpan(node);
  if (node.view.form !== 'layers') {
    const top = { top: true, x0: from + 6, x1: to - 6, y0, y1, z: z1 };
    return closedLook(node.view, top, { K: 1, M: 1, project: sheet.at });
  }
  const line = (a, b) => {
    const [[ax, ay], [bx, by]] = [sheet.at(...a), sheet.at(...b)];
    return `<line class="seam" x1="${f1(ax)}" y1="${f1(ay)}" x2="${f1(bx)}" y2="${f1(by)}"/>`;
  };
  const count = node.view.items.length;
  const seams = Array.from({ length: count - 1 }, (_, i) => {
    const z = z0 + ((i + 1) * (z1 - z0)) / count;
    const crosses = z > spec.low - 3 && z < spec.high + 3;
    const spans = crosses ? [[from, spec.from - CLEAR_NAME], [spec.to + CLEAR_NAME, to]] : [[from, to]];
    const front = spans.filter(([a, b]) => b - a > 1).map(([a, b]) => line([a, y0, z], [b, y0, z]));
    return `${front.join('')}${line([x1, y0, z], [x1, y1, z])}`;
  });
  return `<g class="look">${seams.join('')}</g>`;
}

/** A lifted part's footprint and ties, and its body, raised as far as its height is drawn at its middle. */
function liftable(node, body, sheet) {
  const { x0, x1, y0, y1, z0, lift: { up } } = node;
  const corner = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const ties = corner.slice(0, 3).map(([x, y]) => {
    const [[ax, ay], [bx, by]] = [sheet.at(x, y, z0), sheet.at(x, y, z0 + up)];
    return `<line class="tie" x1="${f1(ax)}" y1="${f1(ay)}" x2="${f1(bx)}" y2="${f1(by)}"/>`;
  });
  const rise = Math.round(up * sheet.camera.scale((x0 + x1) / 2, (y0 + y1) / 2, sheet.s));
  const print = polygon('print', corner.map(([x, y]) => sheet.at(x, y, z0)));
  return { rise, svg: `<g class="lift">${print}${ties.join('')}</g><g class="body" style="--up:${-rise}px">${body}</g>` };
}

/** A part's faces, figure, mark and name. Notes what it covers, and its name, in the order they are painted. */
function drawPart(node, sheet) {
  const { at, camera, s, model } = sheet;
  const out = [];
  const points = [];
  for (const box of boxesOf(node)) {
    const faces = facesOf(box, at);
    for (const [name, corner] of faces) out.push(polygon(name, corner));
    const outline = hull(faces.flatMap(([, corner]) => corner));
    points.push(...outline);
    // Face by face: a word must not lie across an edge inside the outline either.
    for (const [, corner] of faces) model.solids.push({ id: node.id, place: node.place, order: model.order, points: corner });
  }
  if (node.shape === 'person') {
    const [x, y] = [(node.x0 + node.x1) / 2, (node.y0 + node.y1) / 2];
    const foot = at(x, y, node.z1);
    const size = camera.scale(x, y, s);
    const [cx, cy] = foot;
    const k = (value) => f1(value * size);
    out.push(`<path class="figure" d="M${f1(cx - 17 * size)},${f1(cy)} q0,${k(-26)} ${k(17)},${k(-26)} `
      + `q${k(17)},0 ${k(17)},${k(26)} z"/><circle class="figure" cx="${f1(cx)}" cy="${f1(cy - 36 * size)}" r="${k(10)}"/>`);
    const figure = figureOf(foot, size);
    points.push(...figure);
    model.solids.push({ id: node.id, place: node.place, order: model.order, points: figure, figure: true });
  }
  const spec = nameOf(node);
  out.push(lookOf(node, spec, sheet));
  if (node.mark) out.push(drawMark(markOf(node, sheet), node.mark));
  out.push(painted(node, spec, sheet));
  const quad = nameCorners(spec).map((p) => at(...p));
  model.names.push({ id: node.id, place: node.place, order: model.order, points: quad });
  points.push(...quad);
  model.order += 1;
  const body = out.join('');
  if (!node.lift) return { svg: body, shape: hull(points), names: [bounds(quad)], quad };
  const lifted = liftable(node, body, sheet);
  return { svg: lifted.svg, rise: lifted.rise, shape: hull(points), names: [bounds(quad)], quad };
}

/** A line's screen path, and what it lies over, at this strength. */
function drawRoute(route, sheet) {
  const { at, model } = sheet;
  const path = route.way(sheet.s).map((p) => at(...p));
  const id = `${route.from} ${route.to}`;
  for (const [a, b] of segments(path)) model.strokes.push({ id, from: route.from, to: route.to, order: model.order, points: [a, b] });
  model.order += 1;
  return path;
}

/** A part's box on the screen, without a person's figure: where a pipe's end meets it. */
const outlineOf = (node, sheet) => hull(boxesOf(node)
  .flatMap((box) => facesOf(box, sheet.at).flatMap(([, corner]) => corner)));

function lineGroup(route, sheet, kind) {
  const { model } = sheet;
  model.hosts.set(route, { order: model.order, path: null, text: route.verb, line: true });
  const path = drawRoute(route, sheet);
  model.hosts.get(route).path = path;
  const word = sheet.words?.get(route);
  sheet.every.push(...path);
  if (word) sheet.every.push(...corners(word.rect));
  const halves = route.way(sheet.s).map(([x, y]) => (PIPE / 2) * sheet.camera.scale(x, y, sheet.s));
  const ends = [route.from, route.to].map((id) => sheet.nodes.get(id));
  const unbuilt = ends.some((node) => node.state === 'not-started');
  const outlines = ends.map((node) => outlineOf(node, sheet));
  return lineSvg({ path, halves, outlines, unbuilt, heads: route.heads, from: route.from, to: [route.to], word }, true, kind);
}

function floorSvg(floor, sheet) {
  const { at, every } = sheet;
  const outline = floorOutline(floor);
  const points = outline.map(([x, y]) => at(x, y));
  // The near sides, seen from in front and from the right: those that run along the row, and those that run back
  // with the floor on their left.
  const edges = outline.flatMap(([x, y], i) => {
    const [a, b] = outline[(i + 1) % outline.length];
    const front = a > x && b === y;
    const right = a === x && b > y;
    if (!front && !right) return [];
    const low = [at(a, b, -EDGE_DEEP), at(x, y, -EDGE_DEEP)];
    every.push(...low);
    return [polygon('edge', [at(x, y), at(a, b), ...low])];
  });
  every.push(...points);
  for (const [a, b] of segments([...points, points[0]])) sheet.model.strokes.push({ id: 'floor', order: 0, points: [a, b] });
  return [...edges, polygon('floor', points)];
}

/** Wholly new parts: a thin outline on open ground and a plain label. No slab. */
function groundSvg(sheet) {
  const ground = sheet.ground;
  if (!ground) return [];
  const points = ground.corners.map(([x, y]) => sheet.at(x, y));
  const path = [...points, points[0]];
  sheet.model.hosts.set(ground, { order: sheet.model.order, path, text: ground.label });
  for (const [a, b] of segments(path)) sheet.model.strokes.push({ id: 'ground', order: sheet.model.order, points: [a, b] });
  sheet.model.order += 1;
  const word = sheet.words?.get(ground);
  sheet.every.push(...points);
  if (word) sheet.every.push(...corners(word.rect));
  const text = word ? wordSvg(word) : '';
  return [`<g class="ground">${polygon('outline', points)}${text}</g>`];
}

/**
 * The whole drawing at strength `s`. `scene` holds what does not depend on the strength: {context, shown, floor,
 * ground, camera, routes}. `words` places the floating words. Returns the SVG pieces in painting order, the points
 * they cover, the outline of each part, and the model of what lies over what.
 */
export function paint(scene, s, words = null) {
  const { context, shown, floor, camera, routes, ground } = scene;
  const sheet = {
    s, camera, words, ground, every: [], nodes: context.nodes, at: (x, y, z = 0) => camera.at(x, y, z, s),
    model: { order: 0, solids: [], names: [], strokes: [], hosts: new Map() },
  };
  const drawing = { shapes: new Map(), labels: new Map() };
  const parts = { behind: [], bases: [], row: [], plates: [], people: [] };
  const layer = { behind: 'behind', base: 'bases', built: 'row', own: 'row', process: 'plates', front: 'people' };
  const opens = new Set([...context.scene.parts, ...context.scene.processes].filter((p) => p.opens).map((p) => p.id));
  const group = (node) => {
    const drawn = drawPart(node, sheet);
    drawing.shapes.set(node.id, drawn.shape);
    drawing.labels.set(node.id, bounds(drawn.quad));
    sheet.every.push(...drawn.shape);
    const list = parts[layer[node.place]];
    const raised = node.lift ? { ...node, lift: { ...node.lift, up: drawn.rise } } : node;
    list.push(partGroup(raised, drawn, true, null));
    if (opens.has(node.id)) list.push(`<g id="open-${escape(node.id)}" style="display:none"></g>`);
  };
  const on = (places) => shown.filter((node) => places.includes(node.place));
  const ways = (list, kind) => list.map((route) => lineGroup(route, sheet, kind));
  const under = floor ? floorSvg(floor, sheet) : [];
  const open = groundSvg(sheet);
  on(['behind']).forEach(group);
  const lying = ways(routes.floor, 'line on-floor');
  on(['base']).forEach(group);
  const climbing = ways(routes.walk, 'line on-floor');
  on(['built', 'own']).forEach(group);
  const legs = legsIn(context).map((leg) => {
    const [foot, head] = [leg.foot, leg.head].map((p) => sheet.at(...p));
    const far = leg.far && leg.far.map((p) => sheet.at(...p));
    const key = `${leg.plate.id} ${leg.part.id}`;
    sheet.model.hosts.set(key, { order: sheet.model.order, path: [foot, head], text: leg.word, line: true });
    const word = sheet.words?.get(key);
    for (const [k, stroke] of [[foot, head], ...(far ? [far] : [])].entries()) {
      const thin = k > 0 || !(leg.up || leg.down); // a leg nothing passes along is a plain support
      sheet.model.strokes.push({ id: `leg ${leg.plate.id}`, from: leg.plate.id, to: leg.part.id, order: sheet.model.order, points: stroke, thin });
    }
    sheet.model.order += 1;
    sheet.every.push(foot, head, ...(word ? corners(word.rect) : []));
    const half = (PIPE / 2) * sheet.camera.scale(leg.part.x0, leg.part.y0, sheet.s);
    const [a, b] = [0, 1].map((x) => sheet.at(leg.part.x0 + x, leg.part.y0, leg.part.z1));
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const along = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]; // a face's edge along the row, as drawn here
    return legSvg({ ...leg, foot, head, far, half, along, rect: word?.rect, at: word?.at }, true);
  });
  on(['process']).forEach(group);
  on(['front']).forEach(group);
  const over = ['between', 'over', 'hand'].flatMap((kind) => ways(routes[kind], 'line'));
  const notes = context.plates.filter((plate) => plate.note).flatMap((plate) => {
    const end = sheet.at(plate.x0, plate.y0, (plate.z0 + plate.z1) / 2);
    sheet.model.hosts.set(plate, { order: sheet.model.order, path: [end], text: plate.note, kind: 'end' });
    const word = sheet.words?.get(plate);
    if (!word) return [];
    sheet.every.push(...corners(word.rect));
    return [wordSvg(word, ` data-from="${escape(plate.id)}"`)];
  });
  const out = [
    ...under, ...open, ...parts.behind, ...lying, ...parts.bases, ...climbing, ...parts.row, ...legs,
    ...parts.plates, ...parts.people, ...over, ...notes,
  ];
  return { out, every: sheet.every, model: sheet.model, ...drawing };
}

