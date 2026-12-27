// One view of the turning view: the layout through the camera at one strength, as SVG and as what lies over what.
import { f1, fixed, sum } from './fmt.js';
import { drawMark, escape, frontFace, pointList, topFace } from './kit.js';
import { MARK_ON } from './phase-colours.js';
import { bounds, corners, hull, segments } from './lines.js';
import { PIPE } from './pipe.js';
import { legSvg } from './plates.js';
import { closedLook } from './views.js';
import { ORDER, SHOWN, lineSvg, partGroup, wordSvg } from './scene.js';
import { figureOf, legsIn } from './turned-routes.js';
import { PITCH, boxesOf, floorOutline, nameCorners, nameOf, sizesOf } from './turned-world.js';
import { drawShape, drawVersions, footOf, topOf } from './shapes.js';
import { BEAD, bead, bodyOf, discOver, drawCourses, pool } from './phase-art.js';
import { shutGates } from './gates.js';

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
    const left = Math.max(Math.max(x0, x1 - SLAB_MARK) + 6, Math.min(nameOf(node).to + 14, x1 - 16));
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
  // A shape shows what it holds itself; only a cylinder has a top for a chain.
  if (!node.view || (node.form && (node.form !== 'cylinder' || node.view.form === 'layers' || node.view.form === 'steps'))) return '';
  const { x0, x1, y0, y1, z0, z1 } = node;
  // Steps are sheets one under the other when they open: shut, they are the part's strata, as layers are.
  const sheets = node.view.form === 'layers' || node.view.form === 'steps';
  const [from, to] = node.view.form === 'steps' ? [x0, x1] : lookSpan(node);
  if (!sheets) {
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

/**
 * What a part is drawn with: faces, lines, figures and marks, each counted as covering what was painted before it.
 */
function penOf(node, sheet, out, points) {
  const { at, camera, s, model } = sheet;
  const solid = (outline, more) => model.solids.push({ id: node.id, place: node.place, order: model.order, points: outline, ...more });
  const poly = (name, world) => {
    const corner = world.map((p) => at(...p));
    out.push(polygon(name, corner));
    points.push(...corner);
    solid(corner);
  };
  return {
    at,
    poly,
    open: (name, more = '') => out.push(`<g class="${name}"${more}>`),
    close: () => out.push('</g>'),
    raw: (svg) => out.push(svg),
    box(box) {
      const faces = facesOf(box, at);
      for (const [name, corner] of faces) out.push(polygon(name, corner));
      points.push(...hull(faces.flatMap(([, corner]) => corner)));
      // Face by face: a word must not lie across an edge inside the outline either.
      for (const [, corner] of faces) solid(corner);
    },
    line(a, b, onScreen = false) {
      const [[x1, y1], [x2, y2]] = onScreen ? [a, b] : [at(...a), at(...b)];
      out.push(`<line class="seam" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`);
    },
    figure(x, y, z) {
      const foot = at(x, y, z);
      const size = camera.scale(x, y, s);
      const [cx, cy] = foot;
      const k = (value) => f1(value * size);
      out.push(`<path class="figure" d="M${f1(cx - 17 * size)},${f1(cy)} q0,${k(-26)} ${k(17)},${k(-26)} `
        + `q${k(17)},0 ${k(17)},${k(26)} z"/><circle class="figure" cx="${f1(cx)}" cy="${f1(cy - 36 * size)}" r="${k(10)}"/>`);
      const figure = figureOf(foot, size);
      points.push(...figure);
      solid(figure, { figure: true });
    },
    mark(face, primitives, on) {
      const drawn = drawMark(face, primitives, primitives === node.mark ? node.turn : undefined);
      out.push(standsOn(drawn, on, sheet.phased));
    },
  };
}

/** In a design with phases a mark says what it stands on, and its ink follows. */
function standsOn(mark, on, phased) {
  if (!MARK_ON[on]) throw new Error(`a mark stands on '${on}': give MARK_ON its ink and faces`);
  return phased ? mark.replace('class="art"', `class="art" data-on="${on}"`) : mark;
}

/** The sheet as one part sees it: a person is drawn at the size of its row, about its own foot. */
function sizedSheet(node, sheet) {
  const size = sheet.sizes.get(node.id);
  if (!size) return sheet;
  const camera = { ...sheet.camera, scale: (x, y, s) => sheet.camera.scale(x, y, s) * size.factor };
  return { ...sheet, camera, at: (x, y, z = 0) => size.move(sheet.at(x, y, z)) };
}

/** A part's faces, figure, mark and name. Notes what it covers, and its name, in the order they are painted. */
function drawPart(node, whole) {
  const sheet = sizedSheet(node, whole);
  const { at, model } = sheet;
  const out = [];
  const points = [];
  const pen = penOf(node, sheet, out, points);
  // The body stands on the part's courses; legs stop at the foot of the lowest.
  const body3 = bodyOf(node);
  const boxes = boxesOf(node);
  for (const box of boxes.slice(0, -1)) pen.box(box);
  if (node.shape !== 'proc') drawCourses(node, pen, sheet);
  // A shape draws its own box.
  if (node.form) drawShape(pen, body3, sheet.marks);
  else {
    pen.box({ ...boxes.at(-1), z0: body3.z0 });
    if (node.shape === 'person') pen.figure((node.x0 + node.x1) / 2, (node.y0 + node.y1) / 2, node.z1);
  }
  // Hidden until a stop asks, so it covers nothing; the frame still has room for it.
  if (node.file) drawVersions(penOf({ ...node, turn: undefined }, { ...sheet, model: { ...model, solids: [] } }, out, points), node);
  const spec = nameOf(node);
  out.push(lookOf(body3, spec, sheet));
  if (node.mark && !node.form) pen.mark(markOf(body3, sheet), node.mark, node.shape === 'slab' ? 'front' : 'top');
  if (node.shape === 'proc') drawCourses(node, pen, sheet);
  out.push(painted(node, spec, sheet));
  const quad = nameCorners(spec).map((p) => at(...p));
  model.names.push({ id: node.id, place: node.place, order: model.order, points: quad });
  points.push(...quad);
  whole.model.order += 1;
  const body = out.join('');
  const drawn = { shape: hull(points), names: [bounds(quad)], quad, top: topOf(node).map((p) => at(...p)) };
  if (!node.lift) return { svg: body, ...drawn };
  const lifted = liftable(node, body, sheet);
  return { svg: lifted.svg, rise: lifted.rise, ...drawn };
}

/** How far along the stretch from `a` to `b`, past `b`, it first meets this outline. */
function meeting([a, b], outline) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const found = segments([...outline, outline[0]]).flatMap(([p, q]) => {
    const [ex, ey] = [q[0] - p[0], q[1] - p[1]];
    const across = dx * ey - dy * ex;
    if (Math.abs(across) < 1e-9) return [];
    const t = ((p[0] - a[0]) * ey - (p[1] - a[1]) * ex) / across;
    const u = ((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / across;
    return t >= 1 && u >= 0 && u <= 1 ? [t] : [];
  });
  return found.length ? Math.min(...found) : null;
}

/** A line runs on along its last stretch until it meets a round shape's foot, or else the shape's outline. */
function runOn(path, end, node, at) {
  const foot = node && footOf(node);
  if (!foot) return;
  const last = end ? path.length - 1 : 0;
  const stretch = [path[end ? last - 1 : 1], path[last]];
  const low = foot.map((p) => at(...p));
  const outline = () => hull([...low, ...foot.map(([x, y]) => at(x, y, node.z1))]);
  const onFoot = meeting(stretch, low);
  const t = onFoot ?? meeting(stretch, outline());
  if (t !== null) path[last] = stretch[0].map((value, i) => value + t * (stretch[1][i] - value));
  return onFoot === null ? outline() : hull(low); // what the line was run on to
}

/** A part's box on the screen, without a person's figure: where a pipe's end meets it. */
const outlineOf = (node, sheet) => {
  const { at } = sizedSheet(node, sheet);
  return hull(boxesOf(node).flatMap((box) => facesOf(box, at).flatMap(([, corner]) => corner)));
};

/** A line's screen path, the outline of the part at each end, and what it lies over, at this strength. */
function drawRoute(route, sheet) {
  const { at, model, sizes, nodes } = sheet;
  const path = route.way(sheet.s).map((p) => at(...p));
  const outlines = [route.from, route.to].map((id, end) => {
    const last = end ? path.length - 1 : 0;
    const size = sizes.get(id);
    if (size) path[last] = size.move(path[last]);
    return runOn(path, end, nodes.get(id), at) ?? outlineOf(nodes.get(id), sheet);
  });
  const id = `${route.from} ${route.to}`;
  for (const [a, b] of segments(path)) model.strokes.push({ id, from: route.from, to: route.to, order: model.order, points: [a, b], quiet: Boolean(route.quiet) });
  model.order += 1;
  return { path, outlines };
}

/**
 * A line's group. A flow with gates has them shut across it in every picture that shows it, under its word, and
 * they take no room in the layout.
 */
function lineGroup(route, sheet, kind) {
  const name = `${route.from}>${route.to}`;
  sheet.flows.set(name, route);
  const gates = sheet.views.filter((view) => view.of === name).map((view) => {
    const drawn = shutGates(view, route.way(sheet.s), sheet.at);
    sheet.every.push(...drawn.points);
    sheet.model.shut.push({ flow: route, outline: hull(drawn.points) }); // no word may lie on them
    return drawn.svg;
  }).join('');
  const phased = sheet.phased;
  const phase = phased?.line(route.from, route.to);
  let group = bareLine(route, sheet, kind);
  if (phase && phased.own.get(name)) group = group.replace(/<\/g>$/, `${beadOn(route, sheet, phased.own.get(name))}</g>`);
  if (!gates) return group;
  const word = group.indexOf('<text');
  const at = word < 0 ? group.lastIndexOf('</g>') : word;
  const shut = phase ? gates.replace('<g class="gates"', `<g class="gates" data-phase="${phase}"`) : gates;
  return group.slice(0, at) + shut + group.slice(at);
}

const BEAD_AT = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88];

/** A line's bead, at the middle of its path where that is clear of words, names, parts, gates and tablets. */
export function beadOn(route, sheet, n) {
  const path = sheet.model.hosts.get(route).path;
  const long = segments(path).map(([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]));
  const at = (share) => {
    let left = share * sum(long);
    const i = long.findIndex((length) => (left -= length) <= 0);
    const k = i < 0 ? long.length - 1 : i;
    const t = long[k] ? (long[k] + Math.min(0, left)) / long[k] : 0;
    return path[k].map((value, j) => value + t * (path[k + 1][j] - value));
  };
  const word = [...sheet.words?.values() ?? []].map(({ rect }) => corners(rect));
  const taken = [...word, ...sheet.taken, ...sheet.model.shut.map((shut) => shut.outline)];
  const clear = BEAD_AT.map(at).find((point) => taken.every((outline) => !discOver(point, BEAD + 1, outline)));
  return bead(n, clear ?? at(0.5));
}

function bareLine(route, sheet, kind) {
  const { model } = sheet;
  model.hosts.set(route, { order: model.order, path: null, text: route.verb, line: true });
  const { path, outlines } = drawRoute(route, sheet);
  model.hosts.get(route).path = path;
  const word = sheet.words?.get(route);
  sheet.every.push(...path);
  if (word) sheet.every.push(...corners(word.rect));
  const phase = sheet.phased?.line(route.from, route.to);
  const halves = route.way(sheet.s).map(([x, y]) => (PIPE / 2) * sheet.camera.scale(x, y, sheet.s));
  const ends = [route.from, route.to].map((id) => sheet.nodes.get(id));
  const unbuilt = ends.some((node) => node.state === 'not-started');
  if (route.tie || route.quiet) {
    const group = lineSvg({ path, halves, outlines, unbuilt, heads: route.heads, from: route.from, to: [route.to], word, phase },
      !route.tie, route.quiet ? `${kind} quiet` : `${kind} tied`);
    return route.tie ? group.replace(/<polygon class="head"[^>]*>/g, '') : group;
  }
  // A store's drawer that reaches the next part stands for the line to it, where the line has no word.
  const docked = [[route.from, route.to], [route.to, route.from]].some(([a, b]) => sheet.nodes.get(a)?.docks === b);
  return lineSvg({ path, halves, outlines, unbuilt, heads: route.heads, from: route.from, to: [route.to], word, phase }, true,
    docked && !word ? `${kind} docked` : kind);
}

/** The floor of the processes: a thin slab over the row, tied to the ground at its front left corner. */
function deckSvg(deck, sheet) {
  const { at, every } = sheet;
  const faces = facesOf(deck, at);
  every.push(...faces.flatMap(([, corner]) => corner), at(deck.x0, deck.y0, 0));
  const [[x1, y1], [x2, y2]] = [at(deck.x0, deck.y0, deck.z0), at(deck.x0, deck.y0, 0)];
  return [`<line class="tie" x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}"/>`,
    `<g class="deck">${faces.map(([name, corner]) => polygon(name, corner)).join('')}</g>`];
}

/** What a process hands on, as a tablet lying on its line. */
function tokenSvg({ from, to, id, mark, at: [x, y, z] }, sheet) {
  const box = { x0: x - 17, x1: x + 17, y0: y - 12, y1: y + 12, z0: z, z1: z + 6 };
  const shown = facesOf(box, sheet.at);
  // It lies over its line, so a word must not be put under it.
  sheet.model.order += 1;
  for (const [, corner] of shown) sheet.model.solids.push({ id: `tablet ${from}`, order: sheet.model.order, points: corner });
  const faces = shown.map(([name, corner]) => polygon(name, corner)).join('');
  const art = mark && sheet.marks[mark]
    ? standsOn(drawMark(topFace({ x0: box.x0 + 4, x1: box.x1 - 4, y0: box.y0 + 3, y1: box.y1 - 3, z: box.z1 }, sheet.at), sheet.marks[mark]), 'top', sheet.phased) : '';
  const own = id ? ` data-token="${escape(id)}"` : '';
  const phase = sheet.phased?.line(from, to);
  const when = phase ? ` data-phase="${phase}"` : '';
  return `<g class="token" data-item="${escape(from)}&gt;${escape(to)}"${own}${when}>${faces}${art}</g>`;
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
    const right = a === x && b > y; // a side running back with the floor on its left
    if (!front && !right) return [];
    const low = [at(a, b, -EDGE_DEEP), at(x, y, -EDGE_DEEP)];
    every.push(...low);
    return [polygon('edge', [at(x, y), at(a, b), ...low])];
  });
  every.push(...points);
  sheet.model.grounds?.push({ kind: 'floor', points });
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

const REACH = 130; // a drawer is drawn out no further than this

/** Each store's drawer reaches the next part of the row that a flow joins it to, when that stands near enough. */
function dockStores(context, shown) {
  const joined = (a, b) => context.between.some(({ from, to }) => (from === a && to === b) || (from === b && to === a));
  for (const node of shown.filter((n) => n.form === 'store')) {
    const next = shown.filter((other) => ['built', 'own'].includes(other.place) && other.x0 >= node.x1)
      .sort((a, b) => a.x0 - b.x0)[0];
    if (!next || next.x0 - node.x1 > REACH || !joined(node.id, next.id)) continue;
    Object.assign(node, { dock: next.x0, docks: next.id });
  }
}

/** The layers parts are painted in, back to front. */
const LAYERS = [['behind'], ['base'], ['built', 'own'], ['entry'], ['front'], ['bench', 'process']];

/** What the parts alone cover at strength `s`, in the order they are painted: no floor, line or word. */
export function bodiesOf({ context, shown, camera }, s) {
  const sheet = {
    sizes: sizesOf(shown, camera, s), nodes: context.nodes, marks: context.scene.marks, s, camera,
    at: (x, y, z = 0) => camera.at(x, y, z, s), model: { order: 0, solids: [], names: [], strokes: [] },
  };
  for (const places of LAYERS) for (const node of shown.filter((n) => places.includes(n.place))) drawPart(node, sheet);
  return sheet.model.solids;
}

/**
 * The whole drawing at strength `s`. `scene` holds what does not depend on the strength: {context, shown, floor,
 * ground, camera, routes}. `words` places the floating words. Returns the SVG pieces in painting order, the points
 * they cover, the outline of each part, and the model of what lies over what.
 */
export function paint(scene, s, words = null) {
  const { context, shown, floor, camera, routes, ground } = scene;
  dockStores(context, shown);
  const sheet = {
    sizes: sizesOf(shown, camera, s), nodes: context.nodes, marks: context.scene.marks,
    s, camera, words, ground, every: [], at: (x, y, z = 0) => camera.at(x, y, z, s),
    model: { order: 0, solids: [], shut: [], names: [], strokes: [], hosts: new Map() },
    flows: new Map(), views: context.scene.views.filter((view) => view.form === 'gates'),
    phased: context.scene.phased,
  };
  // What lies under a word, for its halo: at a phase stop the floor and the slabs are no longer the colour of paper.
  if (sheet.phased) sheet.model.grounds = [];
  // What a bead keeps off, besides words: every part's outline and name, and the tablets.
  if (sheet.phased?.own.size) {
    const boxed = (node) => hull(boxesOf(node).flatMap((box) => facesOf(box, sheet.at).flatMap(([, corner]) => corner)));
    sheet.taken = [
      ...shown.map(boxed),
      ...(context.tokens ?? []).map(({ at: [x, y, z] }) => boxed({ x0: x - 17, x1: x + 17, y0: y - 12, y1: y + 12, z0: z, z1: z + 6 })),
    ];
  }
  const drawing = { shapes: new Map(), labels: new Map() };
  const parts = { behind: [], bases: [], row: [], entry: [], plates: [], people: [] };
  // Pools lie under the parts and the lines at their height: on the floor, on the bases, on the floor of processes.
  const pools = { floor: [], raised: [], deck: [] };
  const layer = {
    behind: 'behind', base: 'bases', built: 'row', own: 'row', entry: 'entry', bench: 'plates', process: 'plates', front: 'people',
  };
  const opens = new Set([...context.scene.parts, ...context.scene.processes].filter((p) => p.opens).map((p) => p.id));
  const group = (node) => {
    const drawn = drawPart(node, sheet);
    drawing.shapes.set(node.id, drawn.shape);
    if (node.place === 'base') {
      const slab = boxesOf(node).flatMap((box) => facesOf(box, sheet.at));
      sheet.model.grounds?.push(...slab.map(([, points]) => ({ kind: 'slab', points })));
    }
    drawing.labels.set(node.id, bounds(drawn.quad));
    sheet.every.push(...drawn.shape);
    const list = parts[layer[node.place]];
    const raised = node.lift ? { ...node, lift: { ...node.lift, up: drawn.rise } } : node;
    list.push(partGroup(raised, drawn, true));
    const height = (layer[node.place] === 'plates' && 'deck') || (node.z0 > 0 ? 'raised' : 'floor');
    pools[height].push(pool(node, sizedSheet(node, sheet)));
    if (opens.has(node.id)) list.push(`<g id="open-${escape(node.id)}" style="display:none"></g>`);
  };
  const on = (places) => shown.filter((node) => places.includes(node.place));
  // Quiet lines first: drawn only while lit, they must not run over the words of the others.
  const ways = (list, kind) => [...list].sort((a, b) => Boolean(b.quiet) - Boolean(a.quiet))
    .map((route) => lineGroup(route, sheet, kind));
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
    const phase = sheet.phased?.line(leg.plate.id, leg.part.id);
    return legSvg({ ...leg, foot, head, far, half, along, rect: word?.rect, at: word?.at, phase }, true);
  });
  on(['entry']).forEach(group);
  on(['front']).forEach(group);
  const deck = context.deck ? deckSvg(context.deck, sheet) : [];
  const carried = ways(routes.deck ?? [], 'line');
  const tokens = (context.tokens ?? []).map((token) => tokenSvg(token, sheet));
  on(['bench', 'process']).forEach(group);
  const over = ['between', 'over', 'hand'].flatMap((kind) => ways(routes[kind], 'line'));
  const notes = context.plates.filter((plate) => plate.note).flatMap((plate) => {
    const end = sheet.at(plate.x0, plate.y0, (plate.z0 + plate.z1) / 2);
    sheet.model.hosts.set(plate, { order: sheet.model.order, path: [end], text: plate.note, kind: 'end' });
    const word = sheet.words?.get(plate);
    if (!word) return [];
    sheet.every.push(...corners(word.rect));
    const phase = sheet.phased?.line(plate.id, plate.id);
    return [wordSvg(word, ` data-from="${escape(plate.id)}"${phase ? ` data-phase="${phase}"` : ''}`)];
  });
  const out = [
    ...under, ...open, ...pools.floor, ...parts.behind, ...lying, ...parts.bases, ...pools.raised, ...climbing,
    ...parts.row, ...legs, ...parts.entry, ...parts.people, ...deck, ...pools.deck, ...carried, ...tokens,
    ...parts.plates, ...over, ...notes,
  ].filter(Boolean);
  return { out, every: sheet.every, model: sheet.model, flows: sheet.flows, ...drawing };
}

