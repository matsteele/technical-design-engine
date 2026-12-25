// What each process and person is to the parts: which parts a process stands on, where its result lands, the part
// a person starts it through, and the lines that follow from that. A person is never joined to a process.
export const ROW = ['built', 'own'];

export const listed = (value) => (!value ? [] : Array.isArray(value) ? value : [value]);
export const pair = (a, b) => JSON.stringify([a, b].sort());

const byId = (scene) => new Map([...scene.parts, ...scene.processes].map((item) => [item.id, item]));

/** Every line the scene itself names, as [from, to, word, heads]: its flows, and `feeds` where nothing else joins. */
function namedJoins(scene) {
  const extending = new Set(scene.parts.flatMap((p) => (p.extends ?? []).map((base) => pair(p.id, base))));
  const out = scene.flows.filter((f) => !extending.has(pair(f.from, f.to)))
    .map((f) => [f.from, f.to, f.verb ?? '', 1]);
  const pairs = new Set([...out.map((j) => pair(j[0], j[1])), ...extending]);
  for (const q of scene.processes) {
    for (const other of [q.to, ...listed(q.by)]) if (other) pairs.add(pair(q.id, other));
  }
  for (const p of scene.parts) {
    for (const target of listed(p.feeds)) {
      if (!pairs.has(pair(p.id, target))) out.push([p.id, target, p.verb ?? '', p.both ? 2 : 1]);
    }
  }
  return out;
}

/** True where a line runs from `from` to `to`, a two-headed one counting both ways. */
const runs = (joins, from, to) => joins.some(
  ([a, b, , heads]) => (a === from && b === to) || (heads > 1 && a === to && b === from));

/**
 * {joins, processes}. `joins` are the lines between parts (with `to` and `by` turned into the lines they become).
 * `processes` maps a process id to {legs, down, up, word, next, other}: the parts it stands on, the leg that
 * carries the result's head, the legs a person starts it through, the word by the result's head, the process it
 * hands on to, and the lines of it that end on something it does not stand on, as [from, to, word, heads].
 */
export function resolveRoles(scene, warnings = []) {
  const items = byId(scene);
  const place = (id) => items.get(id)?.place ?? 'process';
  const person = (id) => place(id) === 'front';
  const process = (id) => place(id) === 'process';
  const named = namedJoins(scene);
  const joins = named.filter(([a, b]) => !(person(a) && process(b)) && !(process(a) && person(b)));
  const processes = new Map();
  for (const q of scene.processes) {
    const uses = q.uses ?? [];
    const legs = uses.filter((id) => ROW.includes(place(id)));
    for (const id of uses) {
      if (![...ROW, 'bench'].includes(place(id))) warnings.push(`'${q.id}' uses '${id}', which is not in the row: it gets no leg`);
    }
    const role = { legs: [...new Set(legs)], down: null, up: [], word: '', next: null, other: [] };
    processes.set(q.id, role);
  }

  const floorLine = (from, to, verb) => { if (!runs(joins, from, to)) joins.push([from, to, verb, 1]); };
  /** The result goes to a person: it rests in the last part used, and the person takes it from there. */
  const toPerson = (q, who, word) => {
    const role = processes.get(q.id);
    const home = role.legs.at(-1);
    if (!home) {
      if ((q.uses ?? []).some((id) => place(id) === 'bench')) return; // the bench draws it from its own floor
      warnings.push(`'${q.id}' hands on to '${who}' and uses no part of the row: its result has no home to draw`);
      return;
    }
    warnings.push(`'${q.id}' hands on to a person, so its result has no home named: drawn in '${home}', `
      + 'the last part it uses');
    role.down = home;
    if (runs(joins, home, who)) role.word = word;
    else joins.push([home, who, word, 1]);
  };
  /** A person starts a process through a part: the first it uses that they already have a flow to. */
  const startedBy = (q, who, verb = 'starts') => {
    const role = processes.get(q.id);
    const entry = role.legs.find((id) => runs(joins, who, id)) ?? role.legs[0];
    if (!entry) {
      warnings.push(`'${who}' starts '${q.id}', which uses no part of the row: nothing shows it`);
      return;
    }
    if (!role.up.includes(entry)) role.up.push(entry);
    floorLine(who, entry, verb);
  };

  for (const q of scene.processes) {
    const role = processes.get(q.id);
    if (q.to) {
      const word = q.hands_on ?? '';
      if (process(q.to)) role.next = q.to;
      else if (person(q.to)) toPerson(q, q.to, word);
      else if (ROW.includes(place(q.to))) {
        if (!role.legs.includes(q.to)) role.legs.push(q.to);
        role.down = q.to;
        role.word = word;
      } else role.other.push([q.id, q.to, word, 1]);
    }
  }
  for (const q of scene.processes) {
    const role = processes.get(q.id);
    for (const who of listed(q.by)) {
      if (person(who)) startedBy(q, who);
      else if (role.legs.includes(who)) role.up.push(who);
      else role.other.push([who, q.id, 'starts', 1]);
    }
  }
  for (const [a, b, verb] of named) { // a flow written between a person and a process
    if (person(a) && process(b)) startedBy(items.get(b), a, verb || 'starts');
    else if (process(a) && person(b)) toPerson(items.get(a), b, verb);
  }
  for (const [a, b] of joins) {
    const [who, other] = person(a) ? [a, b] : [b, a];
    if (person(who) && place(other) === 'behind') {
      warnings.push(`'${who}' is joined to the outside system '${other}': the line is routed across the row`);
    }
  }
  for (const role of processes.values()) joins.push(...role.other);
  return { joins, processes };
}

/** A result needs a home and a taker. Warnings, never failures. */
export function homeWarnings(scene, roles, warnings) {
  const items = byId(scene);
  const nextOf = (id) => roles.processes.get(id)?.next;
  const leadsTo = (id, end) => { // is `id` the process `end`, or one that hands on to it?
    const seen = new Set();
    for (let at = id; at && !seen.has(at); at = nextOf(at)) {
      if (at === end) return true;
      seen.add(at);
    }
    return false;
  };
  for (const q of scene.processes) {
    if (!q.to) {
      warnings.push(`the chain that ends at '${q.id}' puts its result in no part`);
      continue;
    }
    const target = items.get(q.to);
    if (!['built', 'own', 'base'].includes(target.place)) continue;
    const taken = roles.joins.some(([a, b, , heads]) => a === q.to || (heads > 1 && b === q.to))
      || scene.processes.some((o) => o !== q && (o.uses ?? []).includes(q.to) && !leadsTo(o.id, q.id));
    if (!taken) warnings.push(`no person, flow or later process takes from '${q.to}', where '${q.id}' puts its result`);
  }
}
