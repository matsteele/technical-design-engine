// The lines of the turning view as points in the world. Each is a function of the strength, since a line that ends
// behind a box must be cut anew for each view of it.
import { TURNED } from './kit.js';
import { bounds, hull, segments } from './lines.js';
import { NEAR } from './people.js';
import { PLATE, handOn, legsOf } from './plates.js';
import { connect } from './scene.js';
import { boxesOf, flatly, nameCorners, nameOf, onBox, onPlane } from './turned-world.js';

const world = (x, y, z = 0) => [x, y, z];
const fixed = (points) => () => points;
const LEAD = 40; // the stretch that leaves a back box, as the layout drew it
const WALK = 48; // and a person's plinth
const LANE = 16;
const CLEAR = 3; // a line stops this far behind the edge it meets
const INSET = 12;
const FOOT = -3; // the front foot of a part, just before its face
const FOOT_UP = 6; // a line that ends on a foot runs this far over the floor of it
const OVERLAP = 8; // two boxes share this much height, or the line between them is routed

/**
 * The floor's x of the line that passes behind `node` at this share of its top back edge, and the y where the box
 * hides it: found for each strength, so that the head stays at one share of the edge in every view.
 */
export function cutBehind(node, share, camera, s) {
  const edge = camera.at(node.x0 + share * (node.x1 - node.x0), node.y1, node.z1, s);
  const [x, y] = camera.under(edge, s);
  return [x, y + CLEAR];
}

const within = (node, x) => x >= node.x0 + INSET - 0.5 && x <= node.x1 - INSET + 0.5;

/** How far a line's moving end travels between the two views, and whether it can stay straight as it does. */
const moves = (ends, straight, box) => ({
  low: Math.min(...ends), high: Math.max(...ends), step: straight && !ends.every((x) => within(box, x)),
});

function floorRoutes(context, camera, reach) {
  return (context.floor?.jobs ?? []).map((job) => {
    const { back, fore, lane, toBack } = job;
    const share = (job.foreX + (TURNED.K / TURNED.M) * fore.z1 - fore.x0) / (fore.x1 - fore.x0);
    const straight = lane === null;
    reach.set(`${job.from} ${job.to}`, moves([1, 0].map((s) => cutBehind(fore, share, camera, s)[0]), straight, back));
    const way = (s) => {
      const [x, y] = cutBehind(fore, share, camera, s);
      const step = back.y0 - LEAD - LANE * lane;
      const points = [[straight ? x : job.backX, back.y0, 0],
        ...(straight ? [] : [[job.backX, step, 0], [x, step, 0]]), [x, y, 0]];
      return toBack ? points.reverse() : points;
    };
    return { from: job.from, to: job.to, heads: job.heads, verb: job.verb, kind: 'floor', cut: { node: fore, share }, way };
  });
}

/** A person's line leaves from behind the plinth's top and ends at the foot of a part, or of a base's front. */
function walkRoutes(context, camera, reach) {
  return context.links.map((link) => {
    const { person, fore, sx, px, lane, toPerson } = link;
    const shift = (TURNED.K / TURNED.M) * person.z1;
    const share = (sx + shift - person.x0) / (person.x1 - person.x0);
    const straight = lane === undefined;
    const ends = [1, 0].map((s) => cutBehind(person, share, camera, s)[0]);
    reach.set(`${link.from} ${link.to}`, moves(ends, straight, fore));
    const way = (s) => {
      const [x, y] = cutBehind(person, share, camera, s);
      const foot = straight ? x : px;
      const step = person.y1 + person.z1 / TURNED.M + WALK + LANE * lane;
      const points = [[x, y, 0], ...(straight ? [] : [[x, step, 0], [foot, step, 0]]), [foot, NEAR, 0]];
      if (fore.place !== 'base') {
        if (fore.z0 > 0) points.push([foot, NEAR, fore.z0]);
        points.push([foot, FOOT, fore.z0]);
      }
      return toPerson ? points.reverse() : points;
    };
    return { from: link.from, to: link.to, heads: link.heads, verb: link.verb, kind: 'walk', cut: { node: person, share }, way };
  });
}

/**
 * Where a line in the plane of the fronts clears the box it leaves: past the far upright of its right side, or
 * past that side's lower edge, whichever it meets.
 */
function leaves(node, z, camera, s, limit) {
  const [e, f, g] = [[node.x1, node.y0, node.z0], [node.x1, node.y1, node.z0], [node.x1, node.y1, node.z1]]
    .map((p) => camera.at(...p, s));
  const under = ([x, y]) => {
    const across = (a, b) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    return x < f[0] && across(e, f) < 0 && x < g[0];
  };
  let x = node.x1;
  while (x < limit && under(camera.at(x, node.y0, z, s))) x += 1;
  return x;
}

/** Each flow between neighbours of the row: straight, in the plane of their fronts, from one side to the next. */
export function betweenRoutes(context, shown, camera) {
  const row = shown.filter((node) => node.place === 'built' || node.place === 'own');
  const taken = new Set();
  return context.scene.roles.joins.flatMap(([from, to, verb, heads]) => {
    const [a, b] = [from, to].map((id) => row.findIndex((node) => node.id === id));
    const pair = Math.min(a, b);
    if (a < 0 || b < 0 || Math.abs(a - b) !== 1 || taken.has(pair)) return [];
    const [left, right] = [row[pair], row[pair + 1]];
    const low = Math.max(left.z0 + (left.course ?? 0), right.z0 + (right.course ?? 0));
    const high = Math.min(left.z1, right.z1);
    if (high - low < OVERLAP) return [];
    taken.add(pair);
    context.between.push({ from, to });
    // A lifted part leaves only its foot behind: the line ends there, not on a face that has gone up.
    const z = left.lift || right.lift ? low + FOOT_UP : low + 0.45 * (high - low);
    const way = (s) => {
      const start = leaves(left, z, camera, s, right.x0 - 2 * INSET); // on the face: a pipe leaves no gap
      const points = [[start, 0, z], [right.x0, 0, z]];
      return a < b ? points : points.reverse();
    };
    return [{ from, to, heads, verb, kind: 'between', way }];
  });
}

/** A person's outline on the screen: its plinth and the figure on top, `size` as large as it is drawn there. */
export function figureOf([x, y], size) {
  return [[x - 17 * size, y], [x - 11 * size, y - 47 * size], [x + 11 * size, y - 47 * size], [x + 17 * size, y]];
}

/** The drawing as the router reads it: each part's outline, front and name in the settled projection. */
function flatDrawing(context, shown, lying) {
  const drawing = { shapes: new Map(), fronts: new Map(), labels: new Map(), names: [], lying: [], laid: [] };
  for (const node of shown) {
    const { x0, x1, y0, y1, z0, z1 } = node;
    const points = boxesOf(node).flatMap((box) => [box.x0, box.x1].flatMap((x) => [box.y0, box.y1]
      .flatMap((y) => [box.z0, box.z1].map((z) => flatly(x, y, z)))));
    if (node.shape === 'person') {
      node.figure = flatly((x0 + x1) / 2, (y0 + y1) / 2, z1);
      node.back = [flatly(x0, y1, z1), flatly(x1, y1, z1)];
      points.push(...figureOf(node.figure, 1));
    }
    drawing.shapes.set(node.id, hull(points));
    drawing.fronts.set(node.id, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([x, z]) => flatly(x, y0, z)));
    const name = bounds(nameCorners(nameOf(node)).map((p) => flatly(...p)));
    drawing.names.push(name);
    drawing.labels.set(node.id, name);
    if (node.shape === 'proc') node.noteBox = [name[0], name[1] - 20, name[0] + 1, name[1] - 19];
  }
  for (const path of lying.map((points) => points.map((p) => flatly(...p)))) {
    drawing.laid.push(path[0], path.at(-1));
    for (const [a, b] of segments(path)) {
      const count = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 12);
      for (let i = 0; i <= count; i += 1) {
        const [x, y] = [0, 1].map((k) => a[k] + ((b[k] - a[k]) * i) / count);
        drawing.lying.push([x - 3, y - 3, x + 3, y + 3]);
      }
    }
  }
  return drawing;
}

/**
 * A routed line, solved in the settled projection, back in the world: its ends on the boxes they meet, and its way
 * between them on the plane of the row's fronts, or of an outside system's.
 */
function unflatten(context, { path, from, to }) {
  const [source, target] = [from, to[0]].map((id) => context.nodes.get(id));
  const behind = [source, target].find((node) => node.place === 'behind');
  const plane = behind ? behind.y0 : 0;
  const [start, end] = [onBox(source, path[0]), onBox(target, path.at(-1))];
  // The stubs that leave each box stay at its depth, where there is a bend between them to take up the change.
  const reach = path.length > 3 ? 1 : 0;
  return path.map((point, i) => {
    if (i <= reach) return onPlane(point, start[1]);
    return onPlane(point, i >= path.length - 1 - reach ? end[1] : plane);
  });
}

/**
 * Every line of the drawing: {from, to, heads, verb, kind, way}, `way(s)` giving its points in the world at one
 * strength. `reach` says how far the cut ends move, which the layout needs for the lanes of their steps.
 */
export function routesOf(context, shown, camera, warnings) {
  const reach = new Map();
  const floor = floorRoutes(context, camera, reach);
  const walk = walkRoutes(context, camera, reach);
  const between = betweenRoutes(context, shown, camera);
  const byId = new Map(context.plates.map((plate) => [plate.id, plate]));
  const middle = (PLATE.near + PLATE.far) / 2;
  const hand = context.plates.flatMap((plate) => {
    const next = byId.get(context.scene.roles.processes.get(plate.id).next);
    if (!next) return [];
    const { path } = handOn(plate, next, { project: TURNED.project, thick: plate.z1 - plate.z0 });
    return [{
      from: plate.id, to: next.id, heads: 1, verb: plate.handsOn, kind: 'hand',
      way: fixed(path.map((point) => onPlane(point, middle))),
    }];
  });
  const drawing = flatDrawing(context, shown, [...floor, ...walk, ...between].map((route) => route.way(0)));
  const over = connect(context, drawing, warnings).lines.map((line) => ({
    from: line.from, to: line.to[0], heads: line.heads, verb: line.word?.text, kind: 'over',
    way: fixed(unflatten(context, line)),
  }));
  return { routes: { floor, walk, between, hand, over }, reach };
}

/** The legs, with their feet and heads in the world. */
export const legsIn = (context) => legsOf(context, context.plates, world);
