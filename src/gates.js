// Gates on a flow: shut, small upright plates across the line, which stay; opened, the same number lifts out over
// them, larger, the line passing through each and a name on a stem above it. World units: x along, y back, z up.
import { outline, overshoot } from './drawn-stack.js';
import { f1 } from './fmt.js';
import { drawFace, escape, pointList } from './kit.js';
import { bounds, corners, hull, width } from './lines.js';
import { NAME_SIZE } from './opened.js';

export const GATE = {
  shut: { wide: 28, high: 36, step: 8, lift: 0 },
  open: { wide: 52, high: 64, step: 38, lift: 118 },
  thick: 2,
  lead: 28, // of the lifted line, before the first gate and past the last
  lower: [96, 76, 60], // and the lifts tried where the first would cover a part
  stem: 16, // from the highest gate to the lowest name
  row: 18, // from one name to the next above it
  higher: [142, 166, 190], // tried where today's lifts would lay a gate on a name
};
const LONG = 4; // on a stretch this many times the opened gates' length they stand nearer where the line runs to
const NEARER = 2 / 3;
/** How far back towards where the line runs from, as a share of the stretch, the last resort stands the gates. */
export const BACK = 1 / 3;
const HEAD = 7;

const line = (name, points) => `<polyline class="${name}" points="${pointList(points)}"/>`;
const face = (name, points) => `<polygon class="${name}" points="${pointList(points)}"/>`;

/** The middle of the longest stretch of a flow's path in the world, and the way the flow runs there. */
export function middleOf(path, share = 0.5) {
  const long = ([ax, ay], [bx, by]) => Math.hypot(bx - ax, by - ay);
  const stretches = path.slice(1).map((b, i) => [path[i], b]);
  const [a, b] = stretches.reduce((best, each) => (long(...each) > long(...best) ? each : best));
  const length = long(a, b) || 1;
  return { at: a.map((value, i) => value + (b[i] - value) * share), along: [(b[0] - a[0]) / length, (b[1] - a[1]) / length] };
}

/** Where the gates of a view stand on a flow: midway, or nearer its end where the stretch is long; `back` of it. */
function placeOf(view, path, back = 0) {
  const stretch = path.slice(1).map((b, i) => Math.hypot(b[0] - path[i][0], b[1] - path[i][1]));
  const open = (view.items.length - 1) * GATE.open.step + GATE.open.wide;
  return middleOf(path, (Math.max(...stretch) > LONG * open ? NEARER : 0.5) - back);
}

/** The point so far along the flow, across it (towards the back of a row) and above it. */
const frameOf = ({ at: [x, y, z], along: [dx, dy] }, project) => (along, across, up) => (
  project(x + along * dx - across * dy, y + along * dy + across * dx, z + up));

/** Gates from the far one to the near one, as they are painted: the camera looks from the front and the right. */
const farFirst = (count, { along: [dx, dy] }) => {
  const order = Array.from({ length: count }, (_, i) => i);
  return dx - dy >= 0 ? order : order.reverse();
};

const offset = (i, count, step) => (i - (count - 1) / 2) * step;

/** One gate standing at `along`, its corners and its three faces that show. */
function plate(place, along, size, P) {
  const { along: [dx, dy] } = place;
  const toRight = dx - dy >= 0 ? 1 : -1; // the broad face that shows
  const nearEnd = -dx - dy >= 0 ? 1 : -1; // and the narrow one: towards the front or the right
  const [half, low, high] = [size.wide / 2, size.lift - size.high / 2, size.lift + size.high / 2];
  const near = (toRight * GATE.thick) / 2;
  const far = -near;
  const end = nearEnd * half;
  const c = (a, across, up) => P(along + a, across, up);
  const broad = [c(near, -half, low), c(near, half, low), c(near, half, high), c(near, -half, high)];
  const corners = {
    lnb: broad[0], rnb: broad[1], rfb: c(far, half, low), rft: c(far, half, high), lft: c(far, -half, high), lnt: broad[3],
  };
  const top = [c(near, -half, high), c(near, half, high), c(far, half, high), c(far, -half, high)];
  const side = [c(near, end, low), c(far, end, low), c(far, end, high), c(near, end, high)];
  // A mark runs left to right across the broad face, whichever way the flow runs.
  const sign = P(along, 1, size.lift)[0] >= P(along, -1, size.lift)[0] ? 1 : -1;
  const onFace = {
    wide: size.wide, deep: size.high,
    at: (u, v) => c(near, sign * (u - 0.5) * size.wide, low + v * size.high),
  };
  return { faces: face('side', side) + face('top', top) + face('front', broad), corners, onFace, points: [...broad, ...top, ...side] };
}

/** The shut gates of one view on its flow, as the drawing has them at every picture. */
export function shutGates(view, path, project) {
  const place = placeOf(view, path);
  const P = frameOf(place, project);
  const count = view.items.length;
  const drawn = farFirst(count, place).map((i) => {
    const gate = plate(place, offset(i, count, GATE.shut.step), GATE.shut, P);
    return { svg: `<g class="gate ${view.items[i].state}">${gate.faces}</g>`, points: gate.points };
  });
  return {
    svg: `<g class="gates" data-gates="${view.id}">${drawn.map((d) => d.svg).join('')}</g>`,
    points: drawn.flatMap((d) => d.points),
  };
}

function arrowHead([ax, ay], [bx, by]) {
  const size = Math.hypot(bx - ax, by - ay) || 1;
  const [dx, dy] = [(bx - ax) / size, (by - ay) / size];
  const [x, y] = [bx - dx * HEAD, by - dy * HEAD];
  return face('head', [[bx, by], [x + dy * 4, y - dx * 4], [x - dy * 4, y + dx * 4]]);
}

/** A name over its gate, on a stem; the first stands highest, so that no stem crosses one. */
function stem(item, foot, y, shown, cls, left) {
  const [x] = foot;
  const [from, to] = [x + (left ? -5 : 5), x + (left ? -1 : 1) * (5 + width(item.name, NAME_SIZE, true))];
  return {
    svg: `<g class="label" opacity="${shown}"><line class="leader" x1="${f1(x)}" y1="${f1(foot[1])}" x2="${f1(x)}" y2="${f1(y)}"/>`
      + `<text${cls && ` class="${cls}"`} x="${f1(from)}" y="${f1(y)}"${left ? ' style="text-anchor:end"' : ''}>`
      + `${escape(item.name)}</text></g>`,
    points: [[x, y - NAME_SIZE * 0.6], [to, y + NAME_SIZE * 0.6]],
  };
}

/**
 * The picture of one view of gates along a flow's `path`, shut on it or `open` over it, for one lit set:
 * {svg, points, gates, names}, the last two the outline of each gate and each name. `context` is {project, marks, lit},
 * and as the choice of a clear place has it: {lift, left, back}.
 */
export function gatesPicture(view, path, pose, context) {
  const open = pose === 'open';
  const size = open ? { ...GATE.open, lift: context.lift ?? GATE.open.lift } : GATE.shut;
  const place = placeOf(view, path, open ? context.back : 0);
  const P = frameOf(place, context.project);
  const count = view.items.length;
  const at = (i) => offset(i, count, size.step);
  const gates = view.items.map((_, i) => plate(place, at(i), size, P));
  const reach = at(count - 1) + (open ? GATE.lead : 0);
  const [start, end] = [P(-reach, 0, size.lift), P(reach, 0, size.lift)];
  const shown = open ? 1 : 0;
  const centre = (i) => P(at(i), 0, size.lift);
  const names = view.items.map((item, i) => {
    const lit = context.lit.includes(item.id);
    const any = view.items.some((each) => context.lit.includes(each.id));
    const tops = gates.map((g) => Math.min(g.corners.lft[1], g.corners.rft[1]));
    // Names to the left of their stems stack the other way, so that no stem crosses one.
    const y = Math.min(...tops) - GATE.stem - (context.left ? i : count - 1 - i) * GATE.row;
    return stem(item, gates[i].corners.rft, y, shown, any && !lit ? 'dim' : '', context.left);
  });
  const body = farFirst(count, place).map((i, n, order) => {
    const item = view.items[i];
    const lit = context.lit.includes(item.id);
    const gate = gates[i];
    const mark = item.mark ? drawFace(gate.onFace, context.marks[item.mark]) : '';
    const over = lit ? `${face('outline', outline(gate.corners))}${overshoot(gate.corners)}` : '';
    const classes = ['item', 'gate', item.state, lit && 'lit-item'].filter(Boolean).join(' ');
    // The line leaves this gate for the next one nearer the reader, so it is painted over this face and under that.
    const on = order[n + 1] === undefined ? '' : line('link through', [centre(i), centre(order[n + 1])]);
    return `<g class="${classes}" data-item="${view.id}.${item.id}" data-key="${view.id}.${item.id}">`
      + `${gate.faces}${over}<g class="shows" opacity="${shown}">${mark}</g></g>`
      + `<g data-key="${view.id}.${item.id}:on" opacity="${shown}">${on}</g>`;
  });
  const flows = farFirst(2, place)[0] === 0; // whether the flow runs towards the reader
  const before = line('link through', [start, centre(flows ? 0 : count - 1)]);
  const after = line('link through', [centre(flows ? count - 1 : 0), end]);
  const head = arrowHead(centre(count - 1), end);
  const [first, last] = flows ? [before, `${after}${head}`] : [`${after}${head}`, before];
  const ties = [[-12, start], [12, end]].map(([a, to]) => line('tie', [P(a, 0, GATE.shut.high / 2), to])).join('');
  return {
    svg: `<g data-key="${view.id}:part:tie" opacity="${shown}">${ties}</g>`
      + `<g data-key="${view.id}:arrows" opacity="${shown}">${first}</g>${body.join('')}`
      + `<g data-key="${view.id}:out" opacity="${shown}">${last}</g>`
      + [...names].reverse().map((n) => n.svg).join(''),
    points: [...gates.flatMap((g) => g.points), ...(open ? [start, end, ...names.flatMap((n) => n.points)] : [])],
    gates: gates.map((g) => hull(g.points)),
    names: names.map(({ points }) => corners(bounds(points))),
  };
}
