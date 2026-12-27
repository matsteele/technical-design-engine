// What the turning view stands in the world: the boxes, names and floor of a layout made for it, and where the
// lines run before they meet the camera. x along the row, y back, z up.
import { NEAR } from './people.js';
import { placed } from './placed.js';
import { TURNED, camera } from './kit.js';
import { width } from './lines.js';
import { bodyOf } from './phase-art.js';

export const PITCH = 19; // between two lines of a name
const EDGE = 24; // the floor ends this far past what stands on it, on every side
const OVER = 12; // and this far past what a box's top hides
const APART = 120; // the back of the floor begins this far before the outside systems, clear of their lines' steps

export const sizeOf = (node) => (node.shape === 'proc' ? 15 : 16);
const startedRoom = (node) => (node.state === 'in-progress' ? 14 : 0);

/**
 * A part's name on its front: {x, y, z} is where it is anchored, `align` how, and `from`, `to`, `low`, `high` the
 * stretch of the front it covers, the open circle of a part in progress included.
 */
export function nameOf(part) {
  const node = bodyOf(part);
  const fit = node.fit ?? {}; // where a covered name was moved to on its own face: see fitNames
  const size = fit.size ?? sizeOf(node);
  const wide = Math.max(...node.lines.map((line) => width(line, size)));
  const left = node.shape === 'slab';
  const x = { slab: node.x0 + (node.nameShift ?? (startedRoom(node) ? 22 : 12)), proc: node.nameX }[node.shape]
    ?? (node.x0 + node.x1) / 2;
  // A casing's name stands below its window; a cloud's on its own face, which is behind the box's front.
  const [y, face] = (node.form === 'casing' && [node.y0, node.z0 + 22])
    || (node.form === 'cloud' && [(node.y0 + node.y1) / 2 - 14, node.z0 + 0.4 * (node.z1 - node.z0)])
    || [node.y0, (node.z0 + node.z1) / 2];
  const [at, z] = [x + (fit.dx ?? 0), face + (fit.dz ?? 0)];
  const from = (left ? at : at - wide / 2) - startedRoom(node);
  const tall = size + PITCH * (node.lines.length - 1);
  return {
    x: at, y, z, size, align: left ? 'start' : 'middle', wide,
    from, to: from + wide + startedRoom(node), low: z - tall / 2, high: z + tall / 2,
  };
}

/** The corners of a name on its front, in the world. */
export const nameCorners = ({ y, from, to, low, high }) => [[from, y, low], [to, y, low], [to, y, high], [from, y, high]];

/**
 * People are one size on the screen, that of the middle one of their row, each about its own foot. Per part, the
 * factor at this strength and the move it makes of a screen point; a part not listed is drawn as the camera has it.
 */
export function sizesOf(shown, camera, s) {
  const row = shown.filter((node) => node.place === 'front').sort((a, b) => a.x0 - b.x0);
  const centre = ({ x0, x1, y0, y1 }) => [(x0 + x1) / 2, (y0 + y1) / 2];
  const middle = row[Math.floor((row.length - 1) / 2)];
  return new Map(row.map((node) => {
    const factor = camera.scale(...centre(middle), s) / camera.scale(...centre(node), s);
    const foot = camera.at(...centre(node), 0, s);
    return [node.id, { factor, move: (p) => p.map((value, i) => foot[i] + (value - foot[i]) * factor) }];
  }));
}

/** A raised slab stands on legs down to the floor where it passes what is under it. */
export function boxesOf(node) {
  const { x0, x1, y0, y1, z0, z1 } = node;
  const legs = (node.under ?? []).flatMap((under) => (!node.level || under.level !== 0 ? []
    : [[x0, Math.min(x1, under.x0)], [Math.max(x0, under.x1), x1]].filter(([a, b]) => b > a)
      .map(([a, b]) => ({ x0: a, x1: b, y0, y1, z0: 0, z1: z0 }))));
  return [...legs, { x0, x1, y0, y1, z0, z1 }];
}

/**
 * The floor: the front, under the row and what extends it, and behind it the back, under the outside systems and
 * what their lines run to, each no wider than what stands there. A bay under the people stands out in front.
 */
export function floorOf(context, shown) {
  const places = (place) => shown.filter((node) => node.place === place);
  const [back, people] = [places('behind'), places('front')];
  if (!(back.length || people.length)) return null;
  // Boxes stand wholly on the floor, tops included: on the screen a top reaches left over floor further back.
  const reach = (node) => node.x0 - (TURNED.K / TURNED.M) * node.z1 - OVER;
  const span = (nodes) => [
    Math.min(...nodes.map((node) => Math.min(node.x0 - EDGE, reach(node)))),
    Math.max(...nodes.map((node) => node.x1)) + EDGE,
  ];
  // A placed design's people stand past the ends of its row, so its floor is one piece under all of them; a bench is up.
  const whole = placed(context.scene);
  const stands = shown.filter((node) => !['process', 'bench', 'behind', ...(whole ? [] : ['front'])].includes(node.place));
  const front = span(stands.length ? stands : back);
  const near = Math.min(NEAR, ...stands.map((node) => node.y0)) - EDGE;
  // A top reaches back over the floor as far as it is high.
  const far = Math.max(...(back.length ? back : shown).map((node) => node.y1 + (back.length ? node.z1 / TURNED.M : 0))) + EDGE;
  const fed = (context.floor?.jobs ?? []).map((job) => job.fore);
  const rear = back.length ? span([...back, ...fed]) : front;
  const split = back.length
    ? Math.min(far, Math.max(near + EDGE, Math.min(...back.map((node) => node.y0)) - APART,
      ...stands.map((node) => node.y1 + EDGE)))
    : far;
  const floor = { x0: front[0], x1: front[1], near, split, far, rear: { x0: rear[0], x1: rear[1] }, bay: null };
  if (!people.length || whole) return floor;
  const [from, to] = span(people);
  floor.bay = {
    x0: Math.max(floor.x0, from), x1: Math.min(floor.x1, to),
    near: Math.min(...people.map((node) => node.y0)) - EDGE,
  };
  return floor;
}

/** The floor's outline, from its near left corner and back to it, the near side first. */
export function floorOutline({ x0, x1, near, split, far, rear, bay }) {
  const front = bay ? [[bay.x0, near], [bay.x0, bay.near], [bay.x1, bay.near], [bay.x1, near]] : [];
  const all = [[x0, near], ...front, [x1, near], [x1, split], [rear.x1, split], [rear.x1, far],
    [rear.x0, far], [rear.x0, split], [x0, split]];
  return all.filter((p, i) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1])
    .filter((p, i, list) => {
      const [a, b] = [list[(i + list.length - 1) % list.length], list[(i + 1) % list.length]];
      return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
    });
}

/** The camera over the floor, or over the footprint where nothing stands on one. */
export function cameraOf(floor, shown) {
  if (floor) return camera(floorOutline(floor));
  return camera(shown.flatMap((node) => [[node.x0, node.y0], [node.x1, node.y0], [node.x1, node.y1], [node.x0, node.y1]]));
}

/** The settled projection the router and the ports work in, and back again from a plane at depth `y`. */
export const flatly = (x, y, z = 0) => TURNED.project(x, y, z);
export const onPlane = ([X, Y], y) => [X - TURNED.K * y, y, -Y - TURNED.M * y];

const corners = ({ x0, x1, y0, y1, z0, z1 }) => [x0, x1].flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => [x, y, z])));
const EDGES = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];

/** The point of a box, on its outline, that the settled projection shows at `p`: the nearest one to the reader. */
export function onBox(node, p) {
  const all = corners(node);
  const found = EDGES.flatMap(([i, j]) => {
    const [a, b] = [flatly(...all[i]), flatly(...all[j])];
    const long = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    const t = long ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / long)) : 0;
    const off = Math.hypot(a[0] + t * (b[0] - a[0]) - p[0], a[1] + t * (b[1] - a[1]) - p[1]);
    return off < 1 ? [all[i].map((value, k) => value + t * (all[j][k] - value))] : [];
  });
  if (!found.length) return onPlane(p, (node.y0 + node.y1) / 2); // a person's head
  return found.sort((a, b) => a[1] - b[1])[0];
}
