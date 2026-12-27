// The layout of a design that has a way in or a bench, or whose places a decider approved (`layout.level`): the
// people's ways in stand between them and the row, the processes stand on a floor of their own over it, and every
// line is routed on the floor it runs on. World units: x along the row, y back, z up.

import { TURNED, nameHigh } from './kit.js';
import { hull, meets, width } from './lines.js';

export const placed = (scene) => Boolean(scene.layout?.level) || scene.parts.some((p) => ['entry', 'bench'].includes(p.place));

/** What a scene says that only this layout draws, each as [word, item]. */
export function placedWords({ parts, processes, flows }) {
  return [
    ...flows.flatMap((f) => ['tie', 'both', 'quiet'].filter((key) => f[key]).map((key) => [`'${key}'`, `the flow '${f.from}>${f.to}'`])),
    ...processes.flatMap((q) => [
      [q.also?.length, "a list in 'to'"], [q.token, "'mark' in 'hands_on'"], [q.usesName, "'name' in 'uses'"],
    ].filter(([used]) => used).map(([, word]) => [word, `the process '${q.id}'`])),
    ...parts.filter((p) => p.front_of).map((p) => ["'front_of'", `the part '${p.id}'`]),
  ];
}

const SLAB = 32;
const MARK_ROOM = 60;
const DEEP = { base: [-70, 90], row: [-45, 45], behind: [-35, 35], entry: [-30, 30], front: [-23, 23], deck: [-30, 30] };
const HIGH = { entry: 30, front: 30, deck: 36, behind: 44 };
const Y = { base: 0, row: 0, entry: -200, front: -400, behind: 340, deck: 20 };
const GAP = 40; // between two parts of one level
const DECK_UP = 130; // the floor of the processes over the tallest part of the row
const DECK_THICK = 8;
const OUT = 26; // between two lines that leave one edge
const CLEAR = 14; // a line passes a box this far from it

const LEVEL = { base: 'base', built: 'row', own: 'row', behind: 'behind', entry: 'entry', front: 'front', bench: 'deck' };
const middle = (node) => (node.x0 + node.x1) / 2;
const centre = (node) => (node.y0 + node.y1) / 2;
const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0);

function stand(node, x, y, level) {
  const wide = node.x1 - node.x0;
  const [near, far] = DEEP[level];
  const deep = far - near;
  [node.x0, node.x1, node.y0, node.y1] = [x - wide / 2, x + wide / 2, y - deep / 2, y + deep / 2];
}

/** Each in its wanted place, then pushed right until none overlaps the one before. */
function spread(nodes, want) {
  let edge = -Infinity;
  for (const node of nodes) {
    const half = (node.x1 - node.x0) / 2;
    const x = Math.max(want(node), edge + GAP + half);
    [node.x0, node.x1] = [x - half, x + half];
    edge = node.x1;
  }
}

/** The bases that abut, a storey aside: the boundary between two is shared by what each needs. */
function abut(bases, need) {
  const row = [...bases].sort((a, b) => a.x - b.x);
  const edges = row.slice(1).map((b, i) => row[i].x + ((b.x - row[i].x) * need(row[i])) / (need(row[i]) + need(b)));
  row.forEach((b, i) => {
    const left = edges[i - 1] ?? b.x - Math.max(need(b) / 2, (edges[i] ?? b.x + need(b) / 2) - b.x);
    // The last base has nothing on its right: it reaches as far as its name and mark need.
    const right = edges[i] ?? Math.max(b.x + need(b) / 2, left + need(b));
    [b.node.x0, b.node.x1] = [left, right];
  });
}

/** The corners of a box as the settled view shows them. */
const seen = ({ x0, x1, y0, y1, z0, z1 }) => hull([x0, x1]
  .flatMap((x) => [y0, y1].flatMap((y) => [z0, z1].map((z) => TURNED.project(x, y, z)))));

/** A base's name stands along its front where nothing nearer the reader hides it: from the left, else further on. */
function clearSlabNames(slabs, nearer) {
  const covers = nearer.map(seen);
  for (const slab of slabs) {
    const long = width(slab.name);
    const room = Math.max(0, slab.x1 - slab.x0 - long - 24);
    const shifts = [0, 1, 0.75, 0.5, 0.25].map((share) => 12 + share * room);
    const hidden = (shift) => {
      const [a, b] = [slab.x0 + shift, slab.x0 + shift + long];
      const name = [[a, slab.z0 + 8], [b, slab.z0 + 8], [b, slab.z1 - 8], [a, slab.z1 - 8]]
        .map(([x, z]) => TURNED.project(x, slab.y0, z));
      return covers.filter((shape) => meets(name, shape)).length;
    };
    slab.nameShift = shifts.reduce((best, shift) => (hidden(shift) < hidden(best) ? shift : best));
  }
}

/**
 * The nodes of a placed design. `make(item, minWidth, shape)` makes one; `tall(node)` its height in the row.
 * Every part of one level is given a place, or none of them; the others are solved round the given ones.
 */
export function layPlaced(context, make, tall) {
  const { scene, nodes } = context;
  const at = scene.layout?.level?.at ?? {};
  const parts = [...scene.parts].sort(byOrder);
  const of = (level) => parts.filter((p) => LEVEL[p.place] === level);
  const minimum = { row: 104, base: 0, behind: 112, entry: 104, front: 96, deck: 104 };
  for (const p of parts) make(p, minimum[LEVEL[p.place]], p.place === 'base' ? 'slab' : p.place === 'front' ? 'person' : 'box');
  for (const q of scene.processes) make(q, 96, 'proc');
  const given = (item) => at[item.id];
  const put = (items, level, want) => {
    const list = items.map((p) => nodes.get(p.id));
    const fixed = items.every(given);
    if (!fixed) spread(list, (node) => want(items.find((p) => p.id === node.id)));
    items.forEach((p, i) => stand(list[i], fixed ? given(p)[0] : middle(list[i]), fixed ? given(p)[1] : Y[level], level));
    return list;
  };

  // The row, side by side; a given one stands where it is given.
  let cursor = 0;
  put(of('row'), 'row', (p) => {
    const node = nodes.get(p.id);
    const x = cursor + (node.x1 - node.x0) / 2;
    cursor += node.x1 - node.x0 + 80;
    return x;
  });
  const row = of('row').map((p) => nodes.get(p.id));

  // Bases: a storey spans the parts that extend it, and stands on the base it names.
  const bases = of('base');
  const users = (b) => parts.filter((p) => (p.extends ?? []).includes(b.id));
  const under = (b) => bases.find((other) => (b.extends ?? []).includes(other.id));
  const spanned = (b) => [...users(b).flatMap((p) => (bases.includes(p) ? spanned(p) : [nodes.get(p.id)]))];
  const ground = bases.filter((b) => !under(b));
  const span = (b) => {
    const all = spanned(b);
    // As wide as its name, at least, and the mark that stands after the name.
    const own = nodes.get(b.id).x1 + (b.mark ? MARK_ROOM : 0);
    return all.length ? Math.max(own, Math.max(...all.map((n) => n.x1)) - Math.min(...all.map((n) => n.x0)) + 24) : own;
  };
  const wide = new Map(bases.map((b) => [b.id, span(b)]));
  if (ground.every(given)) {
    abut(ground.map((b) => ({ node: nodes.get(b.id), x: given(b)[0], id: b.id })), (b) => wide.get(b.id));
  } else {
    let left = null;
    for (const b of ground) {
      const all = spanned(b);
      const x = left ?? (all.length ? Math.min(...all.map((n) => n.x0)) - 12 : 0);
      const node = nodes.get(b.id);
      [node.x0, node.x1] = [x, x + wide.get(b.id)];
      left = node.x1;
    }
  }
  for (const b of ground) {
    const node = nodes.get(b.id);
    [node.y0, node.y1] = DEEP.base.map((v) => v + (given(b)?.[1] ?? 0));
    [node.z0, node.z1] = [0, SLAB + (node.course ?? 0)];
  }
  for (const b of bases.filter(under)) { // a storey, set in a little from the base it stands on
    const [node, below] = [nodes.get(b.id), nodes.get(under(b).id)];
    [node.x0, node.x1, node.y0, node.y1] = [below.x0, below.x1, below.y0 + 12, below.y1 - 12];
    [node.z0, node.z1] = [below.z1, below.z1 + SLAB + (node.course ?? 0)];
    node.storey = under(b).id; // a line to the base it stands on ends against it
  }
  for (const p of of('row')) {
    const node = nodes.get(p.id);
    const beneath = bases.map((b) => nodes.get(b.id))
      .filter((b) => (p.extends ?? []).includes(b.id) || (users(b).some((u) => u.id === p.id)));
    node.z0 = p.place === 'built' && beneath.length ? Math.max(...beneath.map((b) => b.z1)) : 0;
    node.z1 = node.z0 + tall(node) + (node.course ?? 0);
  }

  const near = (p, ids) => {
    const found = ids.map((id) => nodes.get(id)).filter(Boolean);
    return found.length ? found.reduce((sum, n) => sum + middle(n), 0) / found.length : (row[0] ? middle(row[0]) : 0);
  };
  const joined = (p) => (p.front_of ? [p.front_of] : scene.flows.flatMap((f) => (
    f.from === p.id ? [f.to] : f.to === p.id ? [f.from] : [])));
  for (const level of ['entry', 'front', 'behind']) {
    const items = of(level);
    put(items, level, (p) => near(p, joined(p)));
    // A plinth holds its name, or the name spills over what stands on it.
    const under = level === 'behind' ? 0 : 15;
    const high = Math.max(HIGH[level], ...items.map((p) => (context.turned ? nameHigh(nodes.get(p.id).lines) - under : 0)));
    for (const p of items) [nodes.get(p.id).z0, nodes.get(p.id).z1] = [0, high + (nodes.get(p.id).course ?? 0)];
  }

  // A name no place on its front clears: the first base, with nothing on its left, reaches further that way.
  const [first] = ground.map((b) => nodes.get(b.id)).sort((a, b) => a.x0 - b.x0);
  if (first) first.x0 -= context.push?.first ?? 0;

  context.far = Math.max(...[...nodes.values()].map((n) => n.y1)) + 40;

  clearSlabNames(bases.map((b) => nodes.get(b.id)), [...nodes.values()].filter((n) => ['entry', 'front'].includes(n.place)));

  // The floor of the processes: the bench first, then the processes side by side in order.
  const bench = of('deck');
  const deck = [...bench, ...scene.processes];
  if (!deck.length) return context;
  let along = row.length ? Math.min(...row.map((n) => n.x0)) : 0;
  put(deck, 'deck', (item) => {
    const node = nodes.get(item.id);
    const x = along + (node.x1 - node.x0) / 2;
    along += node.x1 - node.x0 + 90;
    return x;
  });
  // The floor of the processes stands where it would without the courses.
  const high = Math.max(SLAB, ...row.map((n) => n.z1 - (n.course ?? 0))) + DECK_UP;
  const stood = deck.map((p) => nodes.get(p.id));
  for (const node of stood) {
    const benched = bench.some((p) => p.id === node.id);
    [node.z0, node.z1] = [high, high + (benched ? tall(node) + (node.course ?? 0) : HIGH.deck)];
    if (!benched) {
      node.nameX = middle(node);
      const item = scene.processes.find((q) => q.id === node.id);
      if (!item.state) node.state = 'exists';
    }
  }
  context.deck = {
    x0: Math.min(...stood.map((n) => n.x0)) - 30, x1: Math.max(...stood.map((n) => n.x1)) + 60,
    y0: Math.min(...stood.map((n) => n.y0)) - 50, y1: Math.max(...stood.map((n) => n.y1)) + 70,
    z0: high - DECK_THICK, z1: high,
  };
  return context;
}

// Lines.

const inside = (x, node) => x > node.x0 - CLEAR && x < node.x1 + CLEAR;

/** An x for a straight run down the floor: within both ends and past no box in between, or null. */
function straight(a, b, boxes, from) {
  const [low, high] = [Math.max(a.x0, b.x0) + 14, Math.min(a.x1, b.x1) - 14];
  if (high < low) return null;
  const tries = [from, (low + high) / 2, low, high, low + (high - low) * 0.25, low + (high - low) * 0.75];
  return tries.find((x) => x >= low && x <= high && !boxes.some((box) => inside(x, box))) ?? null;
}

/**
 * Where the lines of one part's edge leave it: in the order of their other ends, spread about the middle, or, for
 * a base, each as near its other end as the base reaches.
 */
function slots(links) {
  const ports = new Map();
  for (const link of links) {
    for (const [node, other, side] of [[link.near, link.far, 'back'], [link.far, link.near, 'front']]) {
      const key = `${node.id} ${side}`;
      ports.set(key, [...(ports.get(key) ?? []), { link, other, node, side }]);
    }
  }
  for (const list of ports.values()) {
    list.sort((a, b) => middle(a.other) - middle(b.other));
    let edge = -Infinity;
    for (const [i, port] of list.entries()) {
      const { node, other } = port;
      const room = node.x1 - node.x0;
      const even = middle(node) + (i - (list.length - 1) / 2) * Math.min(OUT, (room - 20) / list.length);
      const want = node.place === 'base' ? Math.max(node.x0 + 16, Math.min(node.x1 - 16, middle(other))) : even;
      const x = Math.max(want, edge + OUT);
      edge = x;
      port.link[port.side === 'back' ? 'nearX' : 'farX'] = x;
    }
  }
}

/** The floor point a line ends on at the far part: its front foot, over a base's top where the part stands on one. */
function arrive(x, far, under) {
  const base = under.find((b) => x > b.x0 && x < b.x1 && b.z1 <= far.z0 + 0.5);
  if (!base || far.place === 'base') return [[x, far.y0, far.z0]];
  return [[x, base.y0, 0], [x, base.y0, far.z0], [x, far.y0, far.z0]];
}

/** A line from a part nearer the reader to one further back: straight where it can be, else one step along. */
function stepped({ near, far, nearX, farX }, boxes, bases) {
  const between = boxes.filter((b) => b !== near && b !== far && b.y0 >= near.y1 - 1 && b.y1 <= far.y0 + 1);
  const x = straight(near, far, between, nearX);
  const [a, b] = x === null ? [nearX, farX] : [x, x];
  const front = far.place === 'base' ? far.y0 : Math.min(far.y0, ...bases.filter((s) => s.x0 < b && s.x1 > b).map((s) => s.y0));
  // A line that leaves a raised part runs back over the base under it and down its far side.
  const under = near.place !== 'base' && near.z0 > 0 && bases.find((s) => a > s.x0 && a < s.x1);
  const start = under
    ? [[a, near.y1, near.z0], [a, under.y1, near.z0], [a, under.y1, 0]] : [[a, near.y1, near.z0]];
  const end = arrive(b, far, bases);
  if (a === b) return [...start, ...end];
  const from = start.at(-1)[1];
  const nearest = Math.min(front, ...between.map((n) => n.y0));
  const turn = (from + Math.max(from, nearest)) / 2;
  return [...start, [a, turn, 0], [b, turn, 0], ...end];
}

/** Side by side on one level: straight across from one to the other. */
function across(a, b) {
  const [left, right] = middle(a) < middle(b) ? [a, b] : [b, a];
  const y = Math.max(left.y0, right.y0) + Math.min(left.y1 - left.y0, right.y1 - right.y0) / 2;
  const z = Math.max(left.z0 + (left.course ?? 0), right.z0 + (right.course ?? 0))
    + (left.z0 === 0 ? 0 : left.lift || right.lift ? 6 : 14);
  const points = [[left.x1, y, z], [right.x0, y, z]];
  return left === a ? points : points.reverse();
}

const RANK = { front: 0, entry: 1, built: 2, own: 2, base: 2, behind: 3 };

/** The lines on the ground: every join between two parts that do not stand on the floor of processes. */
function groundRoutes(context, joins) {
  const { nodes } = context;
  const lying = [...nodes.values()].filter((n) => !['process', 'bench'].includes(n.place));
  const bases = lying.filter((n) => n.place === 'base');
  const boxes = lying.filter((n) => n.place !== 'base');
  const links = joins.flatMap(([from, to, verb, heads, more]) => {
    const [a, b] = [nodes.get(from), nodes.get(to)];
    if (!a || !b || !(a.place in RANK) || !(b.place in RANK)) return [];
    const forward = RANK[a.place] <= RANK[b.place];
    const [near, far] = forward ? [a, b] : [b, a];
    const level = RANK[a.place] === RANK[b.place] && a.place !== 'base' && b.place !== 'base';
    return [{ from, to, verb, heads, more, near, far, forward, level }];
  });
  slots(links.filter((link) => !link.level));
  return links.map((link) => {
    const { from, to, verb, heads, more, near, far, forward, level } = link;
    const points = level ? across(nodes.get(from), nodes.get(to)) : stepped(link, boxes, bases);
    if (!level && !forward) points.reverse();
    const climbs = points.some(([, , z]) => z > 0) || near.place === 'base' || far.place === 'base';
    return { from, to, verb, heads, ...more, kind: climbs ? 'walk' : 'floor', way: () => points };
  });
}

/** A process's own lines and every flow to or from the floor of the processes. */
function deckRoutes(context) {
  const { nodes, scene, deck } = context;
  if (!deck) return [];
  const z = deck.z1;
  const out = [];
  const add = (from, to, verb, points, more = {}) => out.push({ from, to, verb, heads: 1, kind: 'deck', way: () => points, ...more });
  const rail = deck.y1 - 24;
  const front = deck.y0 + 22;
  const tokens = [];
  for (const q of scene.processes) {
    const node = nodes.get(q.id);
    for (const id of q.uses ?? []) {
      const used = nodes.get(id);
      if (used?.place !== 'bench') continue; // the row's own parts are reached by the drops
      const x = middle(used) + 8;
      add(id, q.id, q.usesName?.[id] ?? '', [[x, used.y1, z], [x, rail, z], [middle(node), rail, z], [middle(node), node.y1, z]]);
    }
    const targets = [q.to, ...(q.also ?? [])].filter(Boolean);
    targets.forEach((id, i) => {
      const target = nodes.get(id);
      if (!target) return;
      const word = i === 0 ? q.hands_on ?? '' : '';
      let points;
      if (scene.processes.some((other) => other.id === id) || target.place === 'bench') {
        const right = middle(target) > middle(node);
        const y = centre(node) - 12;
        points = [[right ? node.x1 : node.x0, y, z], [right ? target.x0 : target.x1, y, z]];
      } else {
        // A drop: off the front of the floor, over the part and down onto its top.
        const x = Math.max(target.x0 + 20, Math.min(target.x1 - 20, middle(node) - 24));
        const over = centre(target);
        points = [[middle(node) - 24, node.y0, z], [middle(node) - 24, front, z], [x, front, z], [x, over, z], [x, over, target.z1]];
      }
      add(q.id, id, word, points);
      if (i === 0 && q.token) tokens.push({ from: q.id, to: id, id: q.tokenId, mark: q.token, at: points[1] });
    });
  }
  // A flow to or from the floor of processes is drawn as written: a process may hand something to a person.
  for (const { from, to, verb = '', both, tie, quiet } of scene.flows) {
    const [a, b] = [nodes.get(from), nodes.get(to)];
    if (!a || !b) continue;
    const up = (n) => n.place === 'process' || n.place === 'bench';
    if (up(a) === up(b)) continue;
    const [low, high] = up(a) ? [b, a] : [a, b];
    const x = middle(low);
    const edge = low.y0 > high.y1 ? high.y1 : high.y0;
    const turn = low.y0 > high.y1 ? deck.y1 - 8 : deck.y0 + 8;
    const points = [[x, low.y0 > high.y1 ? low.y0 : low.y1, low.z1], [x, low.y0 > high.y1 ? low.y0 : low.y1, z],
      [x, turn, z], [middle(high), turn, z], [middle(high), edge, z]];
    add(from, to, verb, up(a) ? points.reverse() : points, { heads: both ? 2 : 1, ...(tie && { tie }), ...(quiet && { quiet }) });
  }
  context.tokens = tokens;
  return out;
}

/** Every line of a placed design, in the shape the turning view paints: {floor, walk, deck}. */
export function placedRoutes(context) {
  const { scene } = context;
  const flows = new Map(scene.flows.map((f) => [`${f.from} ${f.to}`, f]));
  const own = new Set(scene.processes.flatMap((q) => [q.to, ...(q.also ?? [])].map((to) => `${q.id} ${to}`)));
  const joins = scene.roles.joins.filter(([from, to]) => !own.has(`${from} ${to}`)).map(([from, to, verb, heads]) => {
    const flow = flows.get(`${from} ${to}`) ?? {};
    return [from, to, verb, flow.both ? 2 : heads, { ...(flow.tie && { tie: true }), ...(flow.quiet && { quiet: true }) }];
  });
  const ground = groundRoutes(context, joins);
  return {
    floor: ground.filter((r) => r.kind === 'floor'), walk: ground.filter((r) => r.kind === 'walk'),
    between: [], hand: [], over: [], deck: deckRoutes(context),
  };
}
