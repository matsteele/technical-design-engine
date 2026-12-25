// Text sizes, shapes, and lines that go round boxes and names. Points are [x, y], rectangles [x0, y0, x1, y1].
import { sum } from './fmt.js';

const DIRS = [[1, 0], [-1, 0], [0, -1], [0, 1]]; // right, left, up, down
const DONE = [-1, -1, -1];
const GRID = 9;
const UNREACHED = 1e18;
const WORD_SIZE = 13;
const WORD_HEIGHT = 17;

/** Close enough to Helvetica to size a box around a name. */
export function width(text, size = 16, bold = true) {
  const ems = [...text].map((c) => {
    if ("iIl.,:;'| !j".includes(c)) return 0.28;
    if ('frt()-'.includes(c)) return 0.36;
    if ('mwMW'.includes(c)) return 0.86;
    return c !== c.toLowerCase() && c === c.toUpperCase() ? 0.70 : 0.56;
  });
  return sum(ems) * size * (bold ? 1.07 : 1.0);
}

/** The first item with the smallest key. */
function least(items, key) {
  let best;
  let bestKey = Infinity;
  for (const item of items) {
    const value = key(item);
    if (value < bestKey) [best, bestKey] = [item, value];
  }
  return best;
}

export function compare(a, b) {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
}

export function hull(points) {
  const unique = new Map();
  for (const p of points) if (!unique.has(`${p[0]},${p[1]}`)) unique.set(`${p[0]},${p[1]}`, p);
  const sorted = [...unique.values()].sort(compare);
  const turnsRight = (o, a, p) => (a[0] - o[0]) * (p[1] - o[1]) - (a[1] - o[1]) * (p[0] - o[0]) <= 0;
  const half = (sequence) => {
    const out = [];
    for (const p of sequence) {
      while (out.length > 1 && turnsRight(out.at(-2), out.at(-1), p)) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(sorted), ...half([...sorted].reverse())];
}

export function bounds(points) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

export const corners = (r) => [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]];
export const overlap = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const edges = (poly) => poly.map((a, i) => [a, poly[(i + 1) % poly.length]]);
export const segments = (path) => path.slice(1).map((b, i) => [path[i], b]);

/** Separating axes: a rectangle against a convex polygon. */
export function hits(rect, poly) {
  if (!overlap(rect, bounds(poly))) return false;
  return !edges(poly).some(([[ax, ay], [bx, by]]) => corners(rect).every(
    ([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax) <= 0));
}

/** Points on a part's outline where a line may leave or arrive, with the way out: {at, stub, dir, cost}. */
export function ports(shape, front) {
  const [fx0, fy0, fx1, fy1] = bounds(front);
  const out = [];
  DIRS.forEach(([dx, dy], dir) => {
    for (const [frac, cost] of [[0.5, 0], [0.25, 14], [0.75, 14], [0.12, 30], [0.88, 30]]) {
      const axis = dx ? 1 : 0;
      const at = dx ? fy0 + frac * (fy1 - fy0) : fx0 + frac * (fx1 - fx0);
      const found = edges(shape)
        .filter(([a, b]) => a[axis] !== b[axis] && Math.min(a[axis], b[axis]) <= at && at <= Math.max(a[axis], b[axis]))
        .map(([a, b]) => a[1 - axis] + (at - a[axis]) / (b[axis] - a[axis]) * (b[1 - axis] - a[1 - axis]));
      if (!found.length) continue;
      const edge = dx + dy > 0 ? Math.max(...found) : Math.min(...found);
      const p = dx ? [edge, at] : [at, edge];
      out.push({ at: p, stub: [p[0] + dx * 18, p[1] + dy * 18], dir, cost });
    }
  });
  return out;
}

/** A line meets the head or the plinth, never the empty air inside the outline. */
export function personPorts(node, shape, front) {
  const [cx, cy] = node.figure;
  const [left, right] = node.back;
  const up = [[cx, cy - 46, 0]];
  for (const x of [left[0] + 6, right[0] - 6]) if (Math.abs(x - cx) > 22) up.push([x, left[1], 20]);
  const above = up.map(([x, y, cost]) => ({ at: [x, y], stub: [x, y - 18], dir: 2, cost }));
  return [...ports(shape, front).filter((p) => p.dir !== 2), ...above];
}

/** How many items of a sorted list are below the value (or, with orEqual, not above it). */
function countBelow(list, value, orEqual) {
  let low = 0;
  let high = list.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (list[mid] < value || (orEqual && list[mid] === value)) low = mid + 1;
    else high = mid;
  }
  return low;
}

const upperBound = (list, value) => countBelow(list, value, true);
const lowerBound = (list, value) => countBelow(list, value, false);

/** A minimum heap of number lists, compared item by item. */
class Heap {
  items = [];

  push(item) {
    const items = this.items;
    let i = items.push(item) - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (compare(items[i], items[parent]) >= 0) break;
      [items[i], items[parent]] = [items[parent], items[i]];
      i = parent;
    }
  }

  pop() {
    const items = this.items;
    const top = items[0];
    const last = items.pop();
    if (!items.length) return top;
    items[0] = last;
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= items.length) return top;
      if (child + 1 < items.length && compare(items[child + 1], items[child]) < 0) child += 1;
      if (compare(items[child], items[i]) >= 0) return top;
      [items[i], items[child]] = [items[child], items[i]];
      i = child;
    }
  }
}

const cell = (i, j) => i * 100000 + j;

/** Grid lines: the ones asked for, plus one every GRID units where none is near. */
function gridAxis(low, high, wanted) {
  const out = [...new Set(wanted)].sort((a, b) => a - b);
  for (let step = 0; step <= Math.trunc((high - low) / GRID); step += 1) {
    const value = low + GRID * step;
    const i = upperBound(out, value);
    const near = [i - 1, i].some((j) => j >= 0 && j < out.length && Math.abs(value - out[j]) <= 4);
    if (!near) out.splice(i, 0, value);
  }
  return out;
}

/** Right-angled lines that go round boxes and names (A* on a grid). */
export class Router {
  constructor(area, stubs) {
    this.xs = gridAxis(area[0], area[2], stubs.map((s) => s[0]));
    this.ys = gridAxis(area[1], area[3], stubs.map((s) => s[1]));
    this.blocked = new Set();
    this.slow = new Set();
    this.used = new Map();
  }

  mark(into, poly, pad) {
    const [x0, y0, x1, y1] = bounds(poly);
    const sign = sum(edges(poly).map(([a, b]) => a[0] * b[1] - b[0] * a[1])) > 0 ? 1 : -1;
    const sides = edges(poly).map(([a, b]) => [a, b, ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5]);
    for (let i = upperBound(this.xs, x0 - pad); i < upperBound(this.xs, x1 + pad); i += 1) {
      for (let j = upperBound(this.ys, y0 - pad); j < upperBound(this.ys, y1 + pad); j += 1) {
        const within = sides.every(([a, b, size]) => !size
          || sign * ((b[0] - a[0]) * (this.ys[j] - a[1]) - (b[1] - a[1]) * (this.xs[i] - a[0])) >= -pad * size);
        if (within) into.add(cell(i, j));
      }
    }
  }

  node([x, y]) {
    const nearest = (list, value) => least(list.keys(), (i) => Math.abs(list[i] - value));
    return [nearest(this.xs, x), nearest(this.ys, y)];
  }

  isBlocked(point) {
    return this.blocked.has(cell(...this.node(point)));
  }

  /** Take a line's segments and the lane beside them, so no other line runs along it. */
  occupy(path) {
    for (const [[ax, ay], [bx, by]] of segments(path)) {
      const axis = Math.abs(ay - by) < 0.5 ? 0 : 1;
      const [wide, tall] = axis === 0 ? [0, 10] : [10, 0];
      for (let i = lowerBound(this.xs, Math.min(ax, bx) - wide); i < upperBound(this.xs, Math.max(ax, bx) + wide); i += 1) {
        for (let j = lowerBound(this.ys, Math.min(ay, by) - tall); j < upperBound(this.ys, Math.max(ay, by) + tall); j += 1) {
          if (!this.used.has(cell(i, j))) this.used.set(cell(i, j), new Set());
          this.used.get(cell(i, j)).add(axis);
        }
      }
    }
  }

  route(starts, ends) {
    const path = this.search(starts, ends, true) ?? this.search(starts, ends, false); // shared only if it must be
    if (path) this.occupy(path);
    return path;
  }

  search(starts, ends, strict) {
    const open = starts.filter((p) => !this.isBlocked(p.stub));
    const goals = new Map();
    for (const p of ends) {
      if (this.isBlocked(p.stub)) continue;
      const [i, j] = this.node(p.stub);
      goals.set(`${i},${j},${p.dir ^ 1}`, { i, j, port: p });
    }
    if (!open.length || !goals.size) return null;
    const targets = [...goals.values()];
    const guess = (i, j) => Math.min(...targets.map(
      (t) => Math.abs(this.xs[i] - this.xs[t.i]) + Math.abs(this.ys[j] - this.ys[t.j])));
    const heap = new Heap();
    const best = new Map();
    const came = new Map();
    const push = (state, cost, previous, port, ahead = 0) => {
      const key = state.join();
      if (cost >= (best.get(key) ?? UNREACHED)) return;
      best.set(key, cost);
      came.set(key, [previous, port]);
      heap.push([cost + ahead, cost, ...state]);
    };
    for (const p of open) {
      const [i, j] = this.node(p.stub);
      push([i, j, p.dir], p.cost, null, p, guess(i, j));
    }
    while (heap.items.length) {
      const [, cost, i, j, d] = heap.pop();
      if (d === DONE[2]) break;
      if (cost > best.get([i, j, d].join())) continue;
      this.expand({ i, j, d, cost }, { goals, strict, guess, push });
    }
    return came.has(DONE.join()) ? this.trace(came) : null;
  }

  expand({ i, j, d, cost }, { goals, strict, guess, push }) {
    const state = [i, j, d];
    DIRS.forEach(([dx, dy], e) => {
      if (e === (d ^ 1)) return;
      const turn = e === d ? 0 : 28;
      const goal = goals.get(`${i},${j},${e}`);
      if (goal) push(DONE, cost + goal.port.cost + turn, state, goal.port);
      const a = i + dx;
      const b = j + dy;
      const onGrid = a >= 0 && a < this.xs.length && b >= 0 && b < this.ys.length;
      if (!onGrid || this.blocked.has(cell(a, b))) return;
      let step = Math.abs(this.xs[a] - this.xs[i]) + Math.abs(this.ys[b] - this.ys[j]);
      step = step * (this.slow.has(cell(a, b)) ? 1.3 : 1) + turn;
      const used = this.used.get(cell(a, b));
      if (used) {
        const along = used.has(e >> 1);
        if (strict && along) return;
        step += along ? 120 : 45;
      }
      push([a, b, e], cost + step, state, null, guess(a, b));
    });
  }

  trace(came) {
    let [state, end] = came.get(DONE.join());
    const path = [end.at, end.stub];
    let start;
    while (state) {
      path.push([this.xs[state[0]], this.ys[state[1]]]);
      [state, start] = came.get(state.join());
    }
    path.push(start.stub, start.at);
    path.reverse();
    return straighten(path);
  }
}

/** Drop repeats and points inside a straight run. */
function straighten(path) {
  const clean = [path[0]];
  for (const p of path.slice(1)) {
    if (Math.abs(p[0] - clean.at(-1)[0]) + Math.abs(p[1] - clean.at(-1)[1]) < 0.5) continue;
    const inRun = clean.length > 1 && [0, 1].some(
      (c) => Math.abs(clean.at(-2)[c] - p[c]) < 0.5 && Math.abs(clean.at(-1)[c] - p[c]) < 0.5);
    if (inRun) clean.pop();
    clean.push(p);
  }
  return clean;
}

/** Beside the line's own longest free stretch, touching no name, box or line. */
export function placeLabel(text, path, solid, soft, taken) {
  const w = width(text, WORD_SIZE, false) + 6;
  const h = WORD_HEIGHT;
  const length = ([a, b]) => -Math.abs(b[0] - a[0]) - Math.abs(b[1] - a[1]);
  const longest = segments(path).sort((s, t) => length(s) - length(t));
  const both = [...solid, ...soft];
  for (const [avoid, away] of [[both, 0], [solid, 0], [both, 16], [solid, 16], [solid, 34]]) {
    for (const [a, b] of longest) {
      for (const t of [0.5, 0.3, 0.7, 0.15, 0.85]) {
        const x = a[0] + t * (b[0] - a[0]);
        const y = a[1] + t * (b[1] - a[1]);
        for (const side of [-1, 1]) {
          const level = Math.abs(a[1] - b[1]) < 0.5;
          const [cx, cy] = level ? [x, y + side * (h / 2 + 4 + away)] : [x + side * (w / 2 + 5 + away), y];
          const rect = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
          if (!taken.some((r) => overlap(rect, r)) && !avoid.some((p) => hits(rect, p))) return rect;
        }
      }
    }
  }
  return null;
}

/** Separating axes: do two convex polygons share any ground? Touching is not sharing. */
export function meets(a, b) {
  return [a, b].every((poly) => edges(poly).every(([[ax, ay], [bx, by]]) => {
    const along = ([x, y]) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    const range = (points) => [Math.min(...points.map(along)), Math.max(...points.map(along))];
    const [[low, high], [from, to]] = [range(a), range(b)];
    return (bx === ax && by === ay) || (low < to - 1e-6 && from < high - 1e-6);
  }));
}
