// The phases of a design: the words of a scene that say in which step each thing is built.
import { DesignError } from './config.js';

const NONE_PLACES = ['behind', 'entry'];
const LEAST = 2;
const MOST = 5;
const LONG = 28;

const die = (message) => { throw new DesignError(`scene: ${message}`); };

function checkList(phases) {
  if (!Array.isArray(phases) || phases.length < LEAST || phases.length > MOST) {
    die(`'phases' is a list of ${LEAST} to ${MOST} phases, each {"name": "..."}; one phase needs none`);
  }
  const names = phases.map((phase, i) => {
    if (typeof phase !== 'object' || phase === null || Object.keys(phase).some((key) => key !== 'name')
      || typeof phase.name !== 'string' || !phase.name.trim() || phase.name.length > LONG) {
      die(`phase ${i + 1} of 'phases' is {"name": "..."} with a name of 1 to ${LONG} characters`);
    }
    return phase.name;
  });
  const twice = names.find((name, i) => names.indexOf(name) !== i);
  if (twice !== undefined) die(`two phases are named '${twice}': give each its own name`);
  return names;
}

const isPhase = (value, count) => Number.isInteger(value) && value >= 1 && value <= count;

/** A part's or a process's `phase`, as a rising list. */
function listOf(value, count, where) {
  const list = Array.isArray(value) ? value : [value];
  if (!list.length || !list.every((n, i) => isPhase(n, count) && (!i || n > list[i - 1]))) {
    die(`'phase' on ${where} is a number from 1 to ${count}, or a rising list of them such as [1, 2]; `
      + `it is ${JSON.stringify(value)}`);
  }
  return list;
}

function unphased({ parts, processes, flows, views }) {
  const found = [
    ...[...parts, ...processes].filter((item) => item.phase !== undefined).map((item) => `'${item.id}'`),
    ...flows.filter((f) => f.phase !== undefined).map((f) => `the flow '${f.from}>${f.to}'`),
    ...views.flatMap((view) => view.items.filter((item) => item.phase !== undefined).map((item) => `'${view.id}.${item.id}'`)),
  ];
  if (found.length) die(`${found[0]} has a 'phase' and the scene has no 'phases': add the list of phases, or take 'phase' out`);
}

/** What the design builds says when: only what already exists may go without a phase. */
function built({ state }, where) {
  if ((state ?? 'exists') !== 'exists') die(`${where} is not built and has no 'phase': give it the phase that first builds it`);
}

/**
 * The phases of a loaded scene, checked: {names, of, own, line}. `of` maps a part's or process's id to the phases
 * that build it, `line(from, to)` is the phase of a line between two ids, 0 where it is here already. Null without
 * `phases`.
 */
export function loadPhases(scene) {
  const { phases, parts, processes, flows, views } = scene;
  if (phases === undefined) {
    unphased(scene);
    return null;
  }
  const names = checkList(phases);
  const count = names.length;
  const of = new Map();
  for (const part of parts) {
    const where = `part '${part.id}'`;
    if (part.phase !== undefined) {
      if (NONE_PLACES.includes(part.place)) die(`${where} has a 'phase' and the design does not build it: take 'phase' out`);
      of.set(part.id, listOf(part.phase, count, where));
    } else if (!NONE_PLACES.includes(part.place)) built(part, where);
  }
  const first = (id) => of.get(id)?.[0] ?? 0;
  for (const q of processes) {
    if (q.phase !== undefined) of.set(q.id, listOf(q.phase, count, `process '${q.id}'`));
    else {
      const latest = Math.max(0, ...(q.uses ?? []).map(first));
      if (latest) of.set(q.id, [latest]);
      else built(q, `process '${q.id}'`);
    }
  }
  const own = new Map();
  for (const { from, to, phase } of flows) {
    if (phase === undefined) continue;
    const where = `the flow '${from}>${to}'`;
    if (!isPhase(phase, count)) die(`'phase' on ${where} is a number from 1 to ${count}; it is ${JSON.stringify(phase)}`);
    if (phase <= Math.max(first(from), first(to))) {
      die(`'phase' on ${where} is not later than both its ends, which already give it: leave it out`);
    }
    own.set(`${from}>${to}`, phase);
  }
  for (const view of views) {
    for (const item of view.items.filter((entry) => entry.phase !== undefined)) {
      const where = `'${view.id}.${item.id}'`;
      if (!isPhase(item.phase, count)) die(`'phase' on ${where} is a number from 1 to ${count}; it is ${JSON.stringify(item.phase)}`);
      if (item.phase <= first(view.of)) die(`'phase' on ${where} is not later than '${view.of}', which already gives it: leave it out`);
    }
  }
  // Only what is drawn makes a phase: not a flow between a part and what it stands on, nor a person and a process.
  const drawn = (key) => {
    const [from, to] = key.split('>').map((id) => parts.find((p) => p.id === id));
    if (from?.extends?.includes(to?.id) || to?.extends?.includes(from?.id)) return false;
    return !(from?.place === 'front' && !to) && !(to?.place === 'front' && !from);
  };
  const used = new Set([...[...of.values()].flat(), ...[...own].filter(([key]) => drawn(key)).map(([, phase]) => phase)]);
  const empty = names.findIndex((name, i) => !used.has(i + 1));
  if (empty >= 0) die(`phase ${empty + 1}, '${names[empty]}', has no part, process or line: give it one, or take it out`);
  const line = (from, to) => Math.max(first(from), first(to), own.get(`${from}>${to}`) ?? 0);
  return { names, of, own, line };
}
