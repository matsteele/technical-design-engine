// People stand on the floor in front of the row. Their lines lie on it, climb the front of a base and cross its
// top to the front foot of a part: the back row's rule, turned round. World units: x along, y back, z up.
import { SHAPE_HIGH } from './shapes.js';
import { END_GAP } from './floor.js';
import { sum } from './fmt.js';
import { NARROWEST, PARALLEL, nameHigh } from './kit.js';
import { hits, overlap, width } from './lines.js';

export const NEAR = -48; // the bases' near edge
const HIGH = 30;
const DEEP = 46;
const WORD = 30; // open floor in front of the base, for a word
const LANE = 16;
const LEAD = 48; // long enough to clear the figure
const CLEAR = 3; // a line stops this far behind the edge it meets
const APART = 40; // between two people
const SPREAD = 24; // between two ends on one part's foot, so that both words read
const FOOT = -3; // the front foot of a part, just before its face
const INSET = 12;
const JOG = 14;
const SLOTS = { 1: [0.76], 2: [0.62, 0.9], 3: [0.6, 0.75, 0.9] }; // ends along the top back edge, right of the figure
/** A floor x left of the screen column of a point on the plinth's top. */
const backShift = ({ K, M }, high) => (K / M) * high;
const ROW = ['built', 'own', 'base'];

const middle = (node) => (node.x0 + node.x1) / 2;
const moveTo = (node, x0) => { [node.x0, node.x1] = [x0, x0 + node.x1 - node.x0]; };
const slot = (i, n) => SLOTS[n]?.[i] ?? 0.58 + (0.36 * i) / (n - 1);
const onBase = (base, x) => Math.max(base.x0 + INSET, Math.min(base.x1 - INSET, x));

/** The joins between a person and the row, or a base: {person, fore, verb, heads, toPerson}. */
function floorLinks(joins, nodes) {
  return joins.flatMap(([from, to, verb, heads]) => {
    const [a, b] = [nodes.get(from), nodes.get(to)];
    const toPerson = b?.place === 'front';
    const [person, fore] = toPerson ? [b, a] : [a, b];
    const stands = person?.place === 'front' && ROW.includes(fore?.place);
    return stands ? [{ from, to, person, fore, verb, heads, toPerson }] : [];
  });
}

/** Ends that meet one part's foot stand apart, in the order their people stand, so that they do not cross. */
function spreadFeet(links, shift) {
  for (const fore of new Set(links.map((link) => link.fore))) {
    const group = links.filter((link) => link.fore === fore)
      .sort((a, b) => middle(a.person) - middle(b.person) || Number(a.toPerson) - Number(b.toPerson));
    const room = fore.x1 - fore.x0 - 2 * INSET;
    const gap = Math.max(END_GAP, group.length > 1 ? Math.min(SPREAD, room / (group.length - 1)) : SPREAD);
    group.forEach((link, i) => { // onto a base a line runs straight up to the foot of its front
      const aim = fore.place === 'base' ? onBase(fore, middle(link.person) - shift) : middle(fore);
      link.px = aim + (i - (group.length - 1) / 2) * gap;
    });
  }
}

/** Where a person would stand so that their one line runs straight, or near the middle of what they use. */
function wanted(node, links, partners, x, shift) {
  const own = links.filter((link) => link.person === node);
  const long = node.x1 - node.x0;
  const feet = own.map((link) => link.px ?? (link.fore.place === 'base' ? null : middle(link.fore)))
    .filter((v) => v !== null);
  // Lines that all end on one part run straight: the box stands where its slots are over its feet.
  if (feet.length && feet.length === own.length && own.every((link) => link.fore === own[0].fore)) {
    const middleSlot = sum(own.map((_, i) => slot(i, own.length))) / own.length;
    return sum(feet) / feet.length + shift - (middleSlot - 0.5) * long;
  }
  if (feet.length) return sum(feet) / feet.length + shift;
  const near = partners.map((id) => x.get(id)).filter((v) => v !== undefined);
  return near.length ? sum(near) / near.length + 1 : x.get('row');
}

/** Stand the boxes along the row, left to right, each near its own, none on another. */
function placeAlong(people, links, joins, rowMiddle, { K }, shift, turned) {
  const partners = new Map(people.map((node) => [node, joins.flatMap(([a, b]) => {
    if (a === node.id) return [b];
    return b === node.id ? [a] : [];
  })]));
  const x = new Map([['row', rowMiddle]]);
  const used = (node) => links.some((link) => link.person === node);
  for (const node of [...people.filter(used), ...people.filter((p) => !used(p))]) {
    x.set(node.id, wanted(node, links, partners.get(node), x, shift));
  }
  const ordered = [...people].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || x.get(a.id) - x.get(b.id));
  const mine = (node) => links.filter((link) => link.person === node);
  const crowd = (a, b) => mine(a).some((one) => mine(b).some((other) => other.fore === one.fore));
  const gaps = ordered.map((node, at) => {
    const previous = ordered[at - 1];
    if (!previous) return 0;
    const words = joins.filter(([a, b]) => (a === previous.id && b === node.id) || (a === node.id && b === previous.id))
      .map(([, , verb]) => (verb ? (width(verb, 13, false) + 30) / (turned ? NARROWEST : 1) + K * DEEP : 0));
    // Two who meet at one part leave room for the left one's word beside their own lines.
    const beside = crowd(previous, node)
      ? mine(previous).map((link) => (width(link.verb, 13, false) + 4) / (turned ? NARROWEST : 1)) : [];
    return Math.max(APART, ...words, ...beside);
  });
  stand(ordered, gaps, ordered.map((node) => x.get(node.id) - (node.x1 - node.x0) / 2), ordered.map(used));
  return ordered;
}

/**
 * Stand boxes in this order, `gaps` apart at least. Those that would meet stand as one group, centred on where the
 * ones with a line want to be, so that each line stays short.
 */
function stand(ordered, gaps, wants, pulls) {
  const groups = [];
  const start = (group) => (group.weight ? group.total / group.weight : null);
  ordered.forEach((node, i) => {
    let group = {
      from: i, long: node.x1 - node.x0, weight: Number(pulls[i]), total: pulls[i] ? wants[i] : 0, free: wants[i],
    };
    let before = groups.at(-1);
    while (before && (start(group) ?? group.free) < (start(before) ?? before.free) + before.long + gaps[group.from]) {
      groups.pop();
      const offset = before.long + gaps[group.from];
      group = {
        from: before.from,
        long: offset + group.long,
        weight: before.weight + group.weight,
        total: before.total + group.total - offset * group.weight,
        free: before.free,
      };
      before = groups.at(-1);
    }
    groups.push(group);
  });
  groups.forEach((group, g) => {
    const last = groups[g + 1]?.from ?? ordered.length;
    let at = start(group) ?? group.free;
    for (let i = group.from; i < last; i += 1) {
      moveTo(ordered[i], at);
      at = ordered[i].x1 + (gaps[i + 1] ?? 0);
    }
  });
}

/** Each line's end on its person's top back edge: in the order of their other ends, so they do not cross. */
function ends(people, links, shift) {
  for (const node of people) {
    const own = links.filter((link) => link.person === node).sort((a, b) => a.px - b.px);
    own.forEach((link, i) => {
      link.sx = node.x0 + slot(i, own.length) * (node.x1 - node.x0) - shift;
      if (own.length === 1 && link.fore.place === 'base') link.px = onBase(link.fore, link.sx);
      const clear = links.every((other) => other === link || other.fore !== link.fore
        || Math.abs(other.px - link.sx) >= END_GAP);
      if (clear && Math.abs(link.sx - link.px) < JOG) link.px = link.sx;
    });
  }
}

/** The lane of each line's one step: of two that overlap, the one further along its own way steps nearer its person. */
function lanes(links, reach = new Map()) {
  const moves = (link) => reach.get(`${link.from} ${link.to}`);
  const steps = links.filter((link) => Math.abs(link.sx - link.px) >= 0.5 || moves(link)?.step);
  const placed = [];
  const order = (link) => (link.px > link.sx ? -link.sx : link.sx);
  for (const link of [...steps].sort((a, b) => order(a) - order(b))) {
    const spans = [link.sx, link.px, ...(moves(link) ? [moves(link).low, moves(link).high] : [])];
    const [low, high] = [Math.min(...spans), Math.max(...spans)];
    const under = placed.filter((other) => other.low < high + LANE / 2 && low < other.high + LANE / 2);
    link.lane = under.length ? Math.max(...under.map((other) => other.lane)) + 1 : 0;
    placed.push({ low, high, lane: link.lane });
  }
  return placed.length ? Math.max(...placed.map((step) => step.lane)) + 1 : 0;
}

/** Stand the people and route their lines. Returns the lines' links; each carries its world path. */
export function layPeople(context, people, rowNodes) {
  const { joins } = context.scene.roles;
  const links = floorLinks(joins, context.nodes);
  const projection = context.projection ?? PARALLEL;
  const { M } = projection;
  // Under the turning view the name stands on the plinth's front, which a long one makes taller.
  const high = context.turned ? Math.max(HIGH, ...people.map((node) => nameHigh(node.lines) - 15)) : HIGH;
  const shift = backShift(projection, high);
  const rowMiddle = rowNodes.length
    ? (Math.min(...rowNodes.map((n) => n.x0)) + Math.max(...rowNodes.map((n) => n.x1))) / 2 + shift : 0;
  const order = placeAlong(people, links, joins, rowMiddle, projection, shift, context.turned);
  spreadFeet(links, shift);
  placeAlong(order, links, joins, rowMiddle, projection, shift, context.turned);
  ends(people, links, shift);
  const count = lanes(links, context.push?.reach);
  const far = NEAR - WORD - LANE * count - LEAD - high / M - (context.push?.front ?? 0);
  for (const node of people) [node.y0, node.y1, node.z0, node.z1] = [far - DEEP, far, 0, Math.max(high, SHAPE_HIGH[node.form] ?? 0) + (node.course ?? 0)];
  for (const link of links) link.path = pathOf(link, far, M, high + (link.person.course ?? 0));
  return links;
}

/** A line's corners in the world, from its person to the front foot of a part, or of a base's front. */
function pathOf({ sx, px, lane, fore }, far, M, high) {
  const start = far + high / M;
  const path = [[sx, start + CLEAR, 0]];
  if (lane !== undefined) {
    const step = start + LEAD + LANE * lane;
    path.push([sx, step, 0], [px, step, 0]);
  }
  path.push([px, NEAR, 0]);
  if (fore.place === 'base') return path;
  if (fore.z0 > 0) path.push([px, NEAR, fore.z0]);
  path.push([px, FOOT, fore.z0]);
  return path;
}

/** The screen path of one person's line, its head where the flow goes. */
export function screenPath({ path, toPerson }, { project } = PARALLEL) {
  const screen = path.map((point) => project(...point));
  return toPerson ? screen.reverse() : screen;
}

/** Points every few units along a screen path. */
const walk = (path) => path.slice(1).flatMap(([bx, by], i) => {
  const [ax, ay] = path[i];
  const count = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 4));
  return Array.from({ length: count + 1 }, (_, n) => [ax + ((bx - ax) * n) / count, ay + ((by - ay) * n) / count]);
});

const away = ([x0, y0, x1, y1], points) => Math.min(...points.map(
  ([x, y]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1))));

/** Places beside each stretch of a line, on either side of it. */
function beside(path, wide) {
  return path.slice(1).flatMap(([bx, by], i) => {
    const [ax, ay] = path[i];
    const level = Math.abs(ay - by) < 0.5;
    return [0.5, 0.3, 0.7, 0.15, 0.85].flatMap((t) => [1, -1].map((side) => {
      const [x, y] = [ax + t * (bx - ax), ay + t * (by - ay)];
      const [cx, cy] = level ? [x, y + side * 13] : [x + side * (wide / 2 + 9), y];
      return [cx - wide / 2, cy - 8, cx + wide / 2, cy + 9];
    }));
  });
}

/**
 * A place for each word: in front of the base, right of its line, or left, or further forward. Where many lines
 * meet one part and that stretch is full, anywhere clear beside its own line. A word is nearer its own line than
 * any other, so that it cannot be read as a neighbour's.
 */
export function peopleWords(links, lines, taken, solid, warnings) {
  const rects = new Map();
  const walked = lines.map((line) => walk(line.path));
  for (const [i, link] of links.entries()) {
    if (!link.verb) continue;
    const same = links.filter((l) => l.fore === link.fore).sort((a, b) => a.px - b.px);
    const first = same.length > 1 && same[0] === link ? -1 : 1;
    const wide = width(link.verb, 13, false) + 6;
    const front = (depth, side) => {
      const [x, y] = PARALLEL.project(link.px, depth);
      const from = side > 0 ? x + 10 : x - 10 - wide;
      return [from, y - 8, from + wide, y + 9];
    };
    const depth = NEAR - WORD / 2;
    const tries = [front(depth, first), front(depth, -first), front(depth - 14, first), front(depth - 14, -first),
      ...beside(lines[i].path, wide)];
    const others = [...taken, ...rects.values()];
    const clear = (r) => !others.some((o) => overlap(o, r)) && !solid.some((shape) => hits(r, shape));
    const own = (r) => {
      const near = away(r, walked[i]) + 5;
      return walked.every((points, n) => n === i || away(r, points) > near);
    };
    const found = tries.find((r) => clear(r) && own(r)) ?? tries.find(clear);
    if (!found) warnings.push(`no clear place for '${link.verb}'`);
    rects.set(link, found ?? tries[0]);
  }
  return rects;
}
