// The lines of the turning view as points in the world. Each is a function of the strength, since a line that ends
// behind a box must be cut anew for each view of it.
import { floorPath } from './floor.js';
import { TURNED } from './kit.js';
import { bounds, hull, segments } from './lines.js';
import { screenPath } from './people.js';
import { PLATE, handOn, legsOf } from './plates.js';
import { connect } from './scene.js';
import { boxesOf, flatly, nameCorners, nameOf, onBox, onPlane } from './turned-world.js';

const world = (x, y, z = 0) => [x, y, z];
const LYING = { project: world, M: TURNED.M };
const fixed = (points) => () => points;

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
  return path.map((point, i) => {
    if (i < 2) return onPlane(point, start[1]);
    return onPlane(point, i >= path.length - 2 ? end[1] : plane);
  });
}

/** Every line of the drawing: {from, to, heads, verb, kind, way}, `way` giving its points in the world. */
export function routesOf(context, shown, warnings) {
  const floor = (context.floor?.jobs ?? []).map((job) => ({
    from: job.from, to: job.to, heads: job.heads, verb: job.verb, kind: 'floor', job,
    way: fixed(floorPath(job, LYING).map(([x, y]) => [x, y, 0])),
  }));
  const walk = context.links.map((link) => ({
    from: link.from, to: link.to, heads: link.heads, verb: link.verb, kind: 'walk', link,
    way: fixed(screenPath(link, { project: world })),
  }));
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
  const drawing = flatDrawing(context, shown, [...floor, ...walk].map((route) => route.way(0)));
  const routed = connect(context, drawing, warnings).lines.map((line) => ({
    from: line.from, to: line.to[0], heads: line.heads, verb: line.word?.text, kind: 'over',
    way: fixed(unflatten(context, line)),
  }));
  return { floor, walk, hand, over: routed };
}

/** The legs, with their feet and heads in the world. */
export const legsIn = (context) => legsOf(context, context.plates, world);

