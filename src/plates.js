// The process layer of the tilted picture: a thin plate over the row for each process, on upright legs that stand
// on the parts it uses. World units: x along the row, y back, z up.
import { f1 } from './fmt.js';
import {
  NARROWEST, PARALLEL, escape, pointList, project,
} from './kit.js';
import { hits, overlap, width } from './lines.js';
import { PIPE, pipe } from './pipe.js';
import { legX, topAt } from './shapes.js';

export const PLATE = { near: 23, far: 67 }; // a view sheet's depth
const LIFT = 78; // the lowest plate over the tallest part of the row
const THICK = 8;
const BEAM = 24; // under the turning view a plate is a beam, so that its name has a front
const STEP = 46; // between two levels
export const NAME_SIZE = 15;
export const LOOK_ROOM = 110; // the right end of a plate that opens, kept for its closed look
const OUT = 22; // from a plate's right end to the stretch that drops onto the next
const SHARED = 14; // a second leg on one part stands this far along from the first
const BUILT = ['not-started', 'in-progress', 'exists']; // least built first

const wide = (text, size = 13, bold = false) => (text ? width(text, size, bold) : 0);
const centre = (node) => (node.x0 + node.x1) / 2;

/** The length of a plate: the parts it stands on, and at least its name (and its closed look). */
function stretch(node, q, used) {
  const x0 = used.length ? Math.min(...used.map((u) => u.x0)) : 0;
  const name = wide(q.name, NAME_SIZE, true) + 46;
  const look = node.view ? LOOK_ROOM : 0;
  node.x0 = x0;
  node.x1 = Math.max(x0 + name + look, ...used.map((u) => u.x1));
  node.nameX = Math.min(centre(node), node.x1 - look - name / 2); // the middle, or clear of the closed look
}

/**
 * Levels. A process takes the lowest level where nothing overlaps it; where two of a chain are too close to stand
 * side by side, the later one is lower.
 */
function level(plates, roles, room) {
  const byId = new Map(plates.map((node) => [node.id, node]));
  const next = (node) => byId.get(roles.processes.get(node.id).next);
  const span = (node) => [node.x0 - (node.note ? wide(node.note) + 16 : 0), node.x1 + (next(node) ? OUT : 0)];
  const done = new Set();
  const placed = [];
  const place = (node, waiting) => {
    if (done.has(node) || waiting.has(node)) return;
    waiting.add(node);
    const after = next(node);
    if (after) place(after, waiting);
    let at = 0;
    if (after && done.has(after) && after.x0 < node.x1 + wide(node.handsOn) / room + 40) at = after.level + 1;
    const [a, b] = span(node);
    const taken = (n) => placed.some((other) => {
      const [c, d] = span(other);
      return other.level === n && a < d + 8 && c < b + 8;
    });
    while (taken(at)) at += 1;
    node.level = at;
    done.add(node);
    placed.push(node);
  };
  for (const node of plates) place(node, new Set());
}

/** The plates of a tilted picture. `make` makes a node of the drawing, `high` is the tallest part's top. */
export function layPlates(context, make, high, warnings) {
  const { scene, nodes } = context;
  const plates = scene.processes.map((q) => {
    const role = scene.roles.processes.get(q.id);
    const used = role.legs.map((id) => nodes.get(id));
    const node = make(context, q, 0, 'proc', PLATE.near, PLATE.far);
    const built = used.filter((u) => BUILT.includes(u.state)).map((u) => BUILT.indexOf(u.state));
    node.state = q.state || BUILT[built.length ? Math.min(...built) : 2];
    node.uses = role.legs;
    node.note = q.in ? `in: ${q.in}` : '';
    node.handsOn = role.next ? q.hands_on ?? '' : '';
    stretch(node, q, used);
    return node;
  });
  level(plates, scene.roles, context.turned ? NARROWEST : 1);
  for (const node of plates) {
    node.z0 = high + LIFT + STEP * node.level;
    node.z1 = node.z0 + (context.turned ? BEAM : THICK);
  }
  const stacked = plates.some((node) => plates.filter((o) => o.x0 <= node.x0 && node.x0 < o.x1).length > 2);
  if (stacked) warnings.push('three processes overlap on one stretch: the plates stand in a tower');
  return plates.sort((a, b) => a.level - b.level || a.x0 - b.x0);
}

/** How far back the plates reach on the screen, as a depth on the floor: the back row stands behind it. */
export const plateFar = (plates, { M } = PARALLEL) => (plates.length
  ? PLATE.far + Math.max(...plates.map((node) => node.z1)) / M : 0);

/** A filled head at the last point of a stroke. */
export function headAt([ax, ay], [bx, by]) {
  const size = Math.hypot(bx - ax, by - ay) || 1;
  const [dx, dy] = [(bx - ax) / size, (by - ay) / size];
  return `<polygon class="head" style="stroke:none" points="${pointList([[bx, by],
    [bx - dx * 10 + dy * 4.5, by - dy * 10 - dx * 4.5], [bx - dx * 10 - dy * 4.5, by - dy * 10 + dx * 4.5]])}"/>`;
}

const upright = (kind, [x, y], [, top]) => (
  `<line class="${kind}" x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x)}" y2="${f1(top)}"/>`);

/** Where each leg of each plate stands: {plate, part, foot, head, far, up, down, word}. */
export function legsOf(context, plates, to = project) {
  const { nodes, scene } = context;
  const legs = [];
  for (const plate of plates) { // from the lowest
    const role = scene.roles.processes.get(plate.id);
    const used = role.legs.map((id) => nodes.get(id)).sort((a, b) => a.x0 - b.x0);
    used.forEach((part, i) => {
      const down = role.down === part.id;
      const up = role.up.includes(part.id);
      const beneath = legs.filter((leg) => leg.part === part);
      const headed = down || up || beneath.some((leg) => leg.down || leg.up);
      const along = beneath.length && headed ? SHARED * beneath.length : 0;
      const x = legX(part, part.x0 + along, PLATE.near);
      const at = (y, z) => to(x, y, z);
      const foot = (y) => at(y, topAt(part, x, y));
      const ends = i === 0 || i === used.length - 1;
      legs.push({
        plate, part, down, up,
        foot: foot(PLATE.near),
        head: at(PLATE.near, plate.z0),
        far: ends ? [foot(PLATE.far), at(PLATE.far, plate.z0)] : null,
        word: down ? role.word : '',
      });
    });
  }
  return legs;
}

/** Right of the leg that carries the result (past its second leg), else left of it, at a height with room. */
export function placeLegWord(leg, taken, solid = []) {
  const w = wide(leg.word) + 4;
  const right = (leg.far ? leg.far[0][0] : leg.foot[0]) + 7;
  const left = leg.foot[0] - 7 - w;
  const mid = (leg.foot[1] + leg.head[1]) / 2 - 6;
  const rects = [0, 14, -14, -24, 26, -34].flatMap((dy) => [right, left].map((x) => [x, mid + dy - 8, x + w, mid + dy + 8]));
  return rects.find((rect) => !taken.some((other) => overlap(other, rect)) && !solid.some((shape) => hits(rect, shape)))
    ?? null;
}

/** One leg: its stroke to the part's top, its second stroke, its heads and its word, in one group naming its ends. */
export function legSvg({ plate, part, foot, head, far, up, down, rect, word, at, half = PIPE / 2, along = [1, 0], phase }, look = false) {
  const tube = look && (up || down); // what passes along it flows: a pipe, from the plate down to the part
  const way = down ? [head, foot] : [foot, head];
  const text = rect ? `<text class="small"${at ? ` data-at="${at}"` : ''} x="${f1((rect[0] + rect[2]) / 2)}" y="${f1((rect[1] + rect[3]) / 2)}">`
    + `${escape(word)}</text>` : '';
  const heads = [
    down ? headAt(head, foot) : '', // first, as in a line's group
    !up ? '' : down && far ? headAt(far[0], [far[1][0], head[1] + 3]) : headAt(foot, head), // two heads on one stroke would read as both ways
  ];
  const strokes = [
    ...(tube ? [pipe(way, { halves: [half, half], heads: up && down ? 2 : 1, edges: [along, along] })] : heads),
    far ? upright('far', far[0], far[1]) : '',
    upright('near', foot, head),
    text,
  ];
  const headed = tube ? ' headed' : ''; // under the look only a leg with a head is a pipe
  const when = phase ? ` data-phase="${phase}"` : '';
  return `<g class="leg${headed}" data-from="${escape(plate.id)}" data-to="${escape(part.id)}"${when}>${strokes.join('')}</g>`;
}

/** The line along the layer from one process to the next: out of its right end and down onto the next plate. */
export function handOn(from, to, { project: at, thick } = { project, thick: THICK }) {
  const y = (PLATE.near + PLATE.far) / 2;
  const out = at(from.x1, y, from.z1 - thick / 2);
  if (to.level < from.level) {
    const land = Math.max(from.x1 + OUT, to.x0 + OUT);
    if (land <= to.x1 - 8) {
      const down = at(land, y, to.z1);
      return { path: [out, [down[0], out[1]], down], at: [down[0] + 9, out[1] - 1], side: 1 };
    }
  }
  if (to.level === from.level && to.x0 > from.x1) {
    const end = at(to.x0, y, to.z1 - thick / 2);
    return { path: [out, end], at: [(out[0] + end[0]) / 2, out[1] - 11], side: 0 };
  }
  const end = at(to.x1, y, to.z1 - thick / 2);
  const x = Math.max(out[0], end[0]) + OUT;
  return { path: [out, [x, out[1]], [x, end[1]], end], at: [x + 9, (out[1] + end[1]) / 2], side: 1 };
}

export function handOnRect({ at: [x, y], side }, word) {
  const w = wide(word) + 4;
  const left = side ? x - 2 : x - w / 2;
  return [left, y - 8, left + w, y + 8];
}

/** The note of what a plate takes in: left of it, or where a line or a word is there, above its left end. */
export function noteRect(plate, taken = []) {
  const [x, y] = project(plate.x0, PLATE.near, plate.z1);
  const long = wide(plate.note);
  const left = [x - 8 - long, y - 14, x - 6, y + 3];
  const [fx, fy] = project(plate.x0, PLATE.far, plate.z1);
  const above = [fx, fy - 20, fx + long + 4, fy - 3];
  return [left, above].find((rect) => !taken.some((other) => overlap(other, rect))) ?? left;
}
