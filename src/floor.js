// Outside systems on the row's own ground: where their boxes stand, the lines that lie on the floor, and the floor.
// Everything here is in floor coordinates, x along the row and y back, until `project` turns it into the screen.
import { sum } from './fmt.js';
import { PARALLEL } from './kit.js';
import { hits, overlap, width } from './lines.js';

const LEAD = 40; // the stretch that leaves a back box, long enough for its word
const LANE = 16; // between two steps along the row
const SEEN = 40; // of the last stretch, shown before the row hides the rest
const CLEAR = 3; // a line stops this far behind the edge it meets
const INSET = 12; // a line leaves a box no nearer than this to its corners
export const END_GAP = 14; // two arrow heads on one edge are at least this far apart
const JOG = 14; // two ends closer than this along the row are joined straight
const SIDE = 30; // floor past the row and the back row
const LEFT_MARGIN = 16;
const FAR_MARGIN = 24;
const NEAR = -48; // the bases' near edge
const BETWEEN = 18; // open floor between two back boxes, past their right faces
const WORD_GAP = 9; // between a lead and its word
export const BACK_HIGH = 44;
export const BACK_LONG = 112;
export const BACK_DEEP = 70;
export const WORD_LIMIT = 150; // a word on the floor wider than this can touch its neighbour
const ROW = ['base', 'built', 'own'];

const middle = (node) => (node.x0 + node.x1) / 2;
const length = (node) => node.x1 - node.x0;
const mean = (values) => sum(values) / values.length;
/** Where a floor line must run, along the row, to meet the middle of the top back edge of `node`. */
const aim = (node, { K, M }) => middle(node) - (K / M) * node.z1;
const moveTo = (node, x0) => { [node.x0, node.x1] = [x0, x0 + length(node)]; };

/** The joins that lie on the floor: one end an outside system, the other a part of the row or a base. */
export function floorJobs(joins, nodes) {
  return joins.flatMap(([from, to, verb, heads]) => {
    const [a, b] = [nodes.get(from), nodes.get(to)];
    const toBack = b?.place === 'behind';
    const [back, fore] = toBack ? [b, a] : [a, b];
    const onFloor = back?.place === 'behind' && ROW.includes(fore?.place);
    return onFloor ? [{ from, to, back, fore, verb, heads, toBack }] : [];
  });
}

/** The one row part a back box serves and is alone in serving, if there is one. */
function soleTarget(node, jobs) {
  const targets = new Set(jobs.filter((j) => j.back === node).map((j) => j.fore));
  if (targets.size !== 1) return null;
  const [target] = targets;
  return jobs.every((j) => j.fore !== target || j.back === node) ? target : null;
}

/** Stand the back boxes along the row: a sole feeder where its line is straight, the others pushed clear of it. */
function placeAlong(back, jobs, { right, fallback, projection = PARALLEL }) {
  const { K } = projection;
  const wanted = new Map(back.map((node) => {
    const aims = jobs.filter((j) => j.back === node).map((j) => aim(j.fore, projection));
    return [node, aims.length ? mean(aims) : fallback(node)];
  }));
  for (const node of back) moveTo(node, wanted.get(node) - length(node) / 2);
  const ordered = [...back].sort((a, b) => wanted.get(a) - wanted.get(b));
  const gap = (node) => K * (node.y1 - node.y0) + BETWEEN;
  let limit = right;
  for (const node of [...ordered].reverse()) { // none that is free to move sticks out past the row
    if (!soleTarget(node, jobs) && node.x1 > limit) moveTo(node, limit - length(node));
    limit = node.x0 - gap(node);
  }
  ordered.slice(1).forEach((node, i) => {
    const least = ordered[i].x1 + gap(ordered[i]);
    if (node.x0 < least) moveTo(node, least);
  });
}

/** Where the `i`th of `n` ends stands on an edge, as a share of it: evenly, and wider apart on a crowded one. */
const slot = (i, n, long) => (long / (n + 1) >= END_GAP ? (i + 1) / (n + 1) : (i + 0.5) / n);

/** Every end on one part's top back edge, floor lines and lines from above alike, is one set along that edge. */
function spreadFore(jobs, arrivals, projection) {
  const { K, M, project } = projection;
  for (const fore of new Set(jobs.map((j) => j.fore))) {
    // Each end's place in floor terms, so that lines from behind and from above sort along one edge without crossing.
    const lines = jobs.filter((j) => j.fore === fore).map((job) => ({ job, at: middle(job.back) }));
    const above = arrivals.filter((a) => a.fore === fore)
      .map((arrival) => ({ arrival, at: middle(arrival.bar) - K * fore.y1 - (K / M) * fore.z1 }));
    const all = [...lines, ...above].sort((a, b) => a.at - b.at);
    all.forEach(({ job, arrival }, i) => {
      const t = slot(i, all.length, length(fore));
      if (job) job.foreX = aim(fore, projection) + (t - 0.5) * length(fore);
      else arrival.at = project(fore.x0 + t * length(fore), fore.y1, fore.z1);
    });
  }
}

/** Ends along a back box's front edge, in the order of the parts at their other end. */
function spreadBack(jobs) {
  for (const back of new Set(jobs.map((j) => j.back))) {
    const group = jobs.filter((j) => j.back === back).sort((a, b) => a.fore.x0 - b.fore.x0);
    group.forEach((job, i) => { job.backX = back.x0 + ((i + 1) / (group.length + 1)) * length(back); });
  }
}

const overEdge = (node, x) => x >= node.x0 + INSET && x <= node.x1 - INSET;

/** Where each line leaves and arrives along the row, and the lane of its one step. Returns the count of lanes. */
function routeAlong(jobs, arrivals, projection, reach) {
  spreadBack(jobs);
  spreadFore(jobs, arrivals, projection);
  for (const job of jobs) {
    const alone = !arrivals.some((a) => a.fore === job.fore);
    if (alone && soleTarget(job.back, jobs) === job.fore && Math.abs(middle(job.back) - aim(job.fore, projection)) < 0.5) {
      const own = jobs.filter((j) => j.back === job.back);
      const t = (own.indexOf(job) + 1) / (own.length + 1);
      job.backX = job.foreX = middle(job.back) + (t - 0.5) * Math.min(length(job.back), length(job.fore));
    } else if (jobs.filter((j) => j.back === job.back).length === 1 && overEdge(job.back, job.foreX)) {
      job.backX = job.foreX; // the one line of a box can leave anywhere along its edge, so it need not step
    } else if (Math.abs(job.backX - job.foreX) < JOG && jobs.filter((j) => j.fore === job.fore).length === 1) {
      job.backX = job.foreX;
    }
  }
  return laneSteps(jobs, reach);
}

/** `reach` holds, for the turning view, how far a line's end moves between its two cuts, and whether it must step. */
function laneSteps(jobs, reach = new Map()) {
  const lanes = [];
  for (const job of [...jobs].sort((a, b) => a.back.x0 - b.back.x0)) {
    job.lane = null;
    const moves = reach.get(`${job.from} ${job.to}`);
    if (job.backX === job.foreX && !moves?.step) continue;
    const spans = [job.backX, job.foreX, ...(moves ? [moves.low, moves.high] : [])];
    const [low, high] = [Math.min(...spans), Math.max(...spans)];
    const free = (steps) => steps.every(([a, b]) => b + LANE / 2 <= low || high + LANE / 2 <= a);
    let lane = lanes.findIndex(free);
    if (lane < 0) lane = lanes.push([]) - 1;
    lanes[lane].push([low, high]);
    job.lane = lane;
  }
  return lanes.length;
}

/** The back row. Along the row first, since the lanes its lines need set how far back it stands. */
export function layBackRow(back, jobs, rowNodes, places, arrivals = []) {
  const projection = places.projection ?? PARALLEL;
  const { M } = projection;
  placeAlong(back, jobs, places);
  const lanes = routeAlong(jobs, arrivals, projection, places.reach);
  const hidden = Math.max(0, ...rowNodes.map((node) => node.y1 + node.z1 / M));
  const front = Math.round(Math.max(hidden + SEEN, places.over ?? 0) + LANE * lanes + LEAD + (places.push ?? 0));
  for (const node of back) {
    [node.y0, node.y1] = [front, front + node.y1 - node.y0];
    [node.z0, node.z1] = [0, (places.high?.(node) ?? BACK_HIGH) + (node.course ?? 0)];
  }
  const above = arrivals.filter((a) => a.at);
  const high = Math.max(...back.map((node) => node.z1));
  return { jobs, above, far: Math.max(...back.map((node) => node.y1)) + high / M + FAR_MARGIN };
}

/** The floor's four corners on the screen. `feet` is every box that stands on it, the back row among them. */
export function floorCorners(feet, back, far, near = NEAR, { K, M, project } = PARALLEL) {
  // Past the top of the first back box too.
  const past = Math.min(...back.map((n) => n.x0 - (K / M) * BACK_HIGH - LEFT_MARGIN));
  const left = Math.min(Math.min(...feet.map((n) => n.x0)) - SIDE, past);
  const right = Math.max(...feet.map((n) => n.x1)) + SIDE;
  return [[left, near], [right, near], [right, far], [left, far]].map(([x, y]) => project(x, y));
}

/** The screen path of one floor line: the lead, at most one step along the row, then straight to the part. */
export function floorPath({ back, fore, backX, foreX, lane, toBack }, { M, project } = PARALLEL) {
  const path = [[backX, back.y0]];
  if (lane !== null) {
    const step = back.y0 - LEAD - LANE * lane;
    path.push([backX, step], [foreX, step]);
  }
  path.push([foreX, fore.y1 + fore.z1 / M + CLEAR]);
  const screen = path.map(([x, y]) => project(x, y));
  return toBack ? screen.reverse() : screen;
}

/** The rectangle of a word beside the lead of its line, `side` -1 to the left and 1 to the right. */
function wordRect({ verb, back, backX }, side) {
  const { project } = PARALLEL; // the turning view places its own words
  const [x, y] = project(backX, back.y0 - LEAD / 2);
  const wide = width(verb, 13, false) + 6;
  const near = x + side * WORD_GAP;
  return side > 0 ? [near, y - 8, near + wide, y + 9] : [near - wide, y - 8, near, y + 9];
}

/** A place for each word: right of its lead, and left for the first of the lines of a box that has two. */
export function floorWords(jobs, names, solid, warnings) {
  const rects = new Map();
  for (const job of jobs.filter((j) => j.verb)) {
    const own = jobs.filter((j) => j.back === job.back).sort((a, b) => a.backX - b.backX);
    const preferred = own.length > 1 && own[0] === job ? -1 : 1;
    const taken = [...names, ...rects.values()];
    const clear = (rect) => !taken.some((other) => overlap(other, rect)) && !solid.some((shape) => hits(rect, shape));
    const found = [preferred, -preferred].map((side) => wordRect(job, side)).find(clear);
    if (!found) warnings.push(`no clear place for '${job.verb}'`);
    rects.set(job, found ?? wordRect(job, preferred));
  }
  return rects;
}
