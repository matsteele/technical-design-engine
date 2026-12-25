// What the turning view stands in the world: the boxes, names and floor of a layout made for it, and where the
// lines run before they meet the camera. x along the row, y back, z up.
import { NEAR } from './people.js';
import { TURNED, camera } from './kit.js';
import { width } from './lines.js';

export const PITCH = 19; // between two lines of a name
const BESIDE = [34, 30]; // floor past the outermost box, left and right
const BEHIND = 26; // floor past the last thing, where there is no back row
const EDGE = 24; // floor in front of the bases
const OVER = 12; // floor past what a box's top hides
const BAY = [86, 30]; // the floor under the people: beside them and in front of them

export const sizeOf = (node) => (node.shape === 'proc' ? 15 : 16);
const startedRoom = (node) => (node.state === 'in-progress' ? 14 : 0);

/**
 * A part's name on its front: {x, y, z} is where it is anchored, `align` how, and `from`, `to`, `low`, `high` the
 * stretch of the front it covers, the open circle of a part in progress included.
 */
export function nameOf(node) {
  const size = sizeOf(node);
  const wide = Math.max(...node.lines.map((line) => width(line, size)));
  const left = node.shape === 'slab';
  const x = { slab: node.x0 + (node.nameShift ?? (startedRoom(node) ? 22 : 12)), proc: node.nameX }[node.shape]
    ?? (node.x0 + node.x1) / 2;
  // A casing's name stands below its window; a cloud's on its own face, which is behind the box's front.
  const [y, z] = (node.form === 'casing' && [node.y0, node.z0 + 22])
    || (node.form === 'cloud' && [(node.y0 + node.y1) / 2 - 14, node.z0 + 0.4 * (node.z1 - node.z0)])
    || [node.y0, (node.z0 + node.z1) / 2];
  const from = (left ? x : x - wide / 2) - startedRoom(node);
  const tall = size + PITCH * (node.lines.length - 1);
  return {
    x, y, z, size, align: left ? 'start' : 'middle', wide,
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

/** The floor: a rectangle, with a bay under the people so that the near corner is not left empty. */
export function floorOf(context, shown) {
  const places = (place) => shown.filter((node) => node.place === place);
  const [back, people] = [places('behind'), places('front')];
  if (!(back.length || people.length)) return null;
  const feet = shown.filter((node) => node.place !== 'process');
  // Boxes stand wholly on the floor, tops included: on the screen a top reaches left over floor further back.
  const reach = (node) => node.x0 - (TURNED.K / TURNED.M) * node.z1 - OVER;
  const left = (nodes) => Math.min(...nodes.map((node) => Math.min(node.x0 - BESIDE[0], reach(node))));
  const x0 = left(feet);
  const x1 = Math.max(...feet.map((node) => node.x1)) + BESIDE[1];
  const rest = feet.filter((node) => node.place !== 'front');
  const near = Math.min(NEAR, ...rest.map((node) => node.y0)) - EDGE;
  const far = back.length ? context.far : Math.max(...shown.map((node) => node.y1)) + BEHIND;
  if (!people.length) return { x0, x1, near, far, bay: null };
  const bay = {
    x0: Math.max(x0, Math.min(...people.map((node) => Math.min(node.x0 - BAY[0], reach(node))))),
    x1: Math.min(x1, Math.max(...people.map((node) => node.x1)) + BAY[0]),
    near: Math.min(...people.map((node) => node.y0)) - BAY[1],
  };
  return { x0, x1, near, far, bay };
}

/** The floor's outline, from its near left corner and back to it, the near side first. */
export function floorOutline({ x0, x1, near, far, bay }) {
  const front = bay ? [[bay.x0, near], [bay.x0, bay.near], [bay.x1, bay.near], [bay.x1, near]] : [];
  const all = [[x0, near], ...front, [x1, near], [x1, far], [x0, far]];
  return all.filter((p, i) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);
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
