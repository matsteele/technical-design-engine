// The signs of the phases in a drawing: numbered courses, tiles, beads and pools, and their entries in the key.
import { f1, fixed } from './fmt.js';
import { pointList } from './kit.js';
import { footOf } from './shapes.js';

export const COURSE_ONE = 14;
export const COURSE_EACH = 12; // where a part grows, one of these for each phase
export const TILE = 24;
export const BEAD = 8;
const POOL_GROWN = [23, 10]; // the wider and paler first
const ARC = 4; // steps round one corner of a pool

// The digits as strokes about (0, 0), 9 high: a course is a sign, not a name, and nothing may crop or read it as one.
const DIGITS = {
  1: 'M-2,-2.6 L0.6,-4.5 V4.5',
  2: 'M-2.6,-2.4 C-2.6,-5.3 2.6,-5.3 2.6,-2.2 C2.6,-0.4 -0.6,1.6 -2.6,4.5 H2.8',
  3: 'M-2.5,-3.2 C-1.5,-5.3 2.6,-5 2.5,-2.4 C2.4,-0.8 1,-0.2 -0.6,-0.2 C1.3,-0.2 2.8,0.6 2.8,2.2 C2.8,5.2 -1.8,5.4 -2.7,3.1',
  4: 'M1.4,4.5 V-4.5 L-3,1.9 H3',
  5: 'M2.4,-4.5 H-1.9 L-2.4,-0.4 C-0.6,-1.7 2.8,-1.2 2.8,1.8 C2.8,5.1 -1.6,5.5 -2.7,3.3',
};

export const digit = (n, transform) => `<path class="digit" transform="${transform}" d="${DIGITS[n]}"/>`;
const at = ([x, y]) => `translate(${f1(x)} ${f1(y)})`;

/** The height a part's courses add under its body. A process is too thin for one: it has a tile. */
export const courseHigh = (phases, shape) => {
  if (!phases || shape === 'proc') return 0;
  return phases.length > 1 ? COURSE_EACH * phases.length : COURSE_ONE;
};

/** A part as its body is drawn: standing on its courses. */
export const bodyOf = (node) => (node.course ? { ...node, z0: node.z0 + node.course } : node);

/** A digit on the upright plane y(x), taking the slope and size of the front there. */
function onFront(n, x, depth, z, sheet) {
  const [left, right] = [sheet.at(x - 0.5, depth(x - 0.5), z), sheet.at(x + 0.5, depth(x + 0.5), z)];
  const [e, f] = sheet.at(x, depth(x), z);
  const size = sheet.camera.scale(x, depth(x), sheet.s);
  const matrix = [right[0] - left[0], right[1] - left[1], 0, size, e, f].map((value) => fixed(value, 4)).join(',');
  return digit(n, `matrix(${matrix})`);
}

/** The half of a round foot the reader sees, from left to right: the same points in every view. */
function nearArc(foot) {
  const [cx, cy] = [0, 1].map((k) => foot.reduce((sum, p) => sum + p[k], 0) / foot.length);
  return foot.filter(([x, y]) => y - cy <= 0.01 || (x > cx && y - cy < (x - cx) * 0.2)).sort((a, b) => a[0] - b[0]);
}

/** One course of a part: its faces, or for a shaped part a low band about its foot. */
function course(node, n, low, high, pen, sheet) {
  const round = node.form === 'cylinder' && nearArc(footOf({ ...node, z0: low }));
  let [x, depth] = [node.x0 + 11, () => node.y0];
  if (round) {
    const [cx, cy, rx, ry] = [(node.x0 + node.x1) / 2, (node.y0 + node.y1) / 2, (node.x1 - node.x0) / 2, (node.y1 - node.y0) / 2];
    x = node.x0 + 16;
    depth = (px) => cy - ry * Math.sqrt(Math.max(0, 1 - ((px - cx) / rx) ** 2));
    pen.poly('c-front', [...round.map(([px, py]) => [px, py, low]), ...round.toReversed().map(([px, py]) => [px, py, high])]);
  } else {
    const { x0, x1, y0, y1 } = node;
    pen.poly('c-side', [[x1, y0, low], [x1, y1, low], [x1, y1, high], [x1, y0, high]]);
    pen.poly('c-front', [[x0, y0, low], [x1, y0, low], [x1, y0, high], [x0, y0, high]]);
  }
  pen.raw(onFront(n, x, depth, (low + high) / 2, sheet));
}

/** Every course of a part, or the tiles of a process, the first phase lowest or at the near end. */
export function drawCourses(node, pen, sheet) {
  if (!node.phases) return;
  const { x0, y0, z0, z1 } = node;
  node.phases.forEach((n, i) => {
    pen.open(`course p${n}`, ` data-phase="${n}"`);
    if (node.shape === 'proc') {
      const [a, b] = [x0 + i * TILE, x0 + (i + 1) * TILE];
      pen.poly('c-front', [[a, y0, z0], [b, y0, z0], [b, y0, z1], [a, y0, z1]]);
      pen.raw(onFront(n, (a + b) / 2, () => y0, (z0 + z1) / 2, sheet));
    } else {
      const high = node.course / node.phases.length;
      course(node, n, z0 + i * high, z0 + (i + 1) * high, pen, sheet);
    }
    pen.close();
  });
}

/** A footprint grown by `grown`, its corners rounded, at the height the part stands on. */
function grownFoot({ x0, x1, y0, y1, z0 }, grown) {
  const corners = [[x1, y0, -90], [x1, y1, 0], [x0, y1, 90], [x0, y0, 180]];
  return corners.flatMap(([x, y, from]) => Array.from({ length: ARC + 1 }, (_, i) => {
    const turn = ((from + (90 * i) / ARC) * Math.PI) / 180;
    return [x + grown * Math.cos(turn), y + grown * Math.sin(turn), z0];
  }));
}

/** The light under a part at its phase's stop: two flat steps. A process, in the air, has none. */
export function pool(node, sheet) {
  if (!node.phases || node.shape === 'proc') return '';
  const steps = POOL_GROWN.map((grown, i) => `<polygon class="${i ? 'inner' : 'outer'}" `
    + `points="${pointList(grownFoot(node, grown).map((p) => sheet.at(...p)))}"/>`);
  return `<g class="pool" data-pool="${node.id}" data-phase="${node.phases.join(' ')}">${steps.join('')}</g>`;
}

/** A numbered bead, on a line that comes later than both its ends. */
export const bead = (n, point) => `<g class="chip bead p${n}" data-phase="${n}">`
  + `<circle cx="${f1(point[0])}" cy="${f1(point[1])}" r="${BEAD}"/>${digit(n, at(point))}</g>`;

/** A numbered tile about a point on the screen, `size` square. */
export function tile(n, [x, y], size = 14, cls = 'tile') {
  const h = size / 2;
  const square = pointList([[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]]);
  const phase = cls === 'tile' ? ` data-phase="${n}"` : ''; // the key's own are told by its entry
  return `<g class="chip ${cls} p${n}"${phase}><polygon points="${square}"/>${digit(n, at([x, y]))}</g>`;
}

/** Whether a disc at `point` lies over an outline on the screen, taken as its hull's box. */
export function discOver([x, y], radius, points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return x + radius > Math.min(...xs) && x - radius < Math.max(...xs)
    && y + radius > Math.min(...ys) && y - radius < Math.max(...ys);
}

