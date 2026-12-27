// What a design names that is not there. `build` stops on these and `check` reports them.
const STATES = ['exists', 'in-progress', 'not-started'];

/** {view, item} where `name` is an item of a made view, {view, item: null} where only the view is, else null. */
export function itemOf(drawing, name) {
  if (drawing.parts.has(name)) return null;
  const at = name.indexOf('.');
  const view = drawing.views.get(name.slice(0, at));
  if (at < 0 || !view?.made) return null;
  const item = name.slice(at + 1);
  return { view: name.slice(0, at), item: view.items.includes(item) ? item : null };
}

/** What is wrong with a name a text gives: a part, or an item of a view. Null when nothing is. */
function unknown(drawing, name) {
  if (drawing.parts.has(name) || drawing.files?.has(name) || drawing.flows?.has(name)) return null;
  if (drawing.views.get(name)?.with) return null; // gates, shut on their flow
  const found = itemOf(drawing, name);
  if (!found) return `'${name}' is not in the drawing`;
  return found.item ? null : `'${name.slice(found.view.length + 1)}' is not an item of view '${found.view}'`;
}

function litFaults(drawing, stop, where) {
  return stop.lit.flatMap((name) => {
    const wrong = unknown(drawing, name);
    if (wrong) return [`${where}: ${wrong}`];
    const found = drawing.views.get(name)?.with ? null : itemOf(drawing, name);
    return found && !stop.open.includes(found.view) ? [`${where}: lights '${name}' but does not open '${found.view}'`] : [];
  });
}

export function missingParts({ drawing, requirements }, refs) {
  const missing = [];
  for (const { id, part } of requirements?.values() ?? []) {
    if (part && !drawing.parts.has(part)) missing.push(`requirements.json, '${id}': '${part}' is not in the drawing`);
  }
  for (const { part, where, via } of refs.parts) {
    if (via === 'requirement') continue;
    const wrong = unknown(drawing, part);
    if (wrong) missing.push(`${where}: ${wrong}`);
  }
  for (const stop of refs.stops) {
    const where = `section '${stop.id}', picture`;
    if (stop.phase !== undefined && !(stop.phase <= drawing.phases)) {
      missing.push(drawing.phases ? `${where}: 'phase' is ${stop.phase} and the design has ${drawing.phases}`
        : `${where}: 'phase' ${stop.phase}, and the drawing has no phases: they need 'phases' in scene.json and "look": "perspective"`);
    }
    for (const part of stop.view === 'all' ? [] : stop.view) {
      if (![drawing.parts, drawing.views, drawing.flows].some((known) => known?.has(part))) {
        missing.push(`${where}: '${part}' is not in the drawing`);
      }
    }
    for (const id of stop.keep ?? []) {
      if (!drawing.parts.has(id)) missing.push(`${where}, 'keep': '${id}' is not in the drawing`);
    }
    for (const id of stop.narrow ?? []) {
      if (!drawing.parts.has(id) && !drawing.views.has(id)) missing.push(`${where}, 'narrow': '${id}' is no part or view`);
    }
    missing.push(...litFaults(drawing, stop, where));
    for (const view of stop.open) {
      if (!drawing.views.has(view)) missing.push(`${where}: the drawing has no view '${view}'`);
    }
  }
  return missing;
}

const NOT_LIFTABLE = "cannot be lifted: only a built part that extends a base can";
// A hand-made drawing holds the look and the lifts it was drawn with, whatever design.json says now.
const AGAIN = 'draw it again under the perspective with this lift';

/** What one stop asks of a lift that a drawing cannot give. */
function stopLiftFaults(drawing, stop, where, byHand) {
  if (!drawing.look) {
    return [byHand ? `${where}: 'lift' needs a drawing made under the perspective: ${AGAIN}` : `${where}: 'lift' needs "look": "perspective"`];
  }
  if (stop.lift.length > 1) return [`${where}: a stop lifts one part, not ${stop.lift.length}`];
  return stop.lift.flatMap((id) => {
    if (!drawing.parts.has(id)) return [`${where}: '${id}' is not in the drawing`];
    if (!drawing.facts.get(id).up) {
      return [byHand ? `${where}: '${id}' has no lift in the drawing: ${AGAIN} (only a built part that extends a base can)`
        : `${where}: '${id}' ${NOT_LIFTABLE}`];
    }
    const opened = stop.open.map((view) => drawing.views.get(view)?.part);
    const over = [...drawing.facts].filter(([, facts]) => facts.uses.includes(id)).map(([process]) => process);
    return [
      ...(opened.includes(id) ? [`${where}: lifts and opens '${id}'`] : []),
      ...over.filter((process) => stop.lit.includes(process) || opened.includes(process))
        .map((process) => `${where}: lifts '${id}' and shows '${process}' over it`),
    ];
  });
}

/** Lifts that cannot be drawn. A flat drawing ignores them, as it ignores the look. */
export function liftFaults({ drawing, config }, refs) {
  if (config.flat) return [];
  const byHand = !config.drawing.endsWith('.json');
  return refs.stops.filter((stop) => stop.lift.length)
    .flatMap((stop) => stopLiftFaults(drawing, stop, `section '${stop.id}', picture`, byHand));
}

/** A lift says new on old: warns where both are in the same state. */
export function liftWarnings({ drawing, config }, refs) {
  if (config.flat) return [];
  return refs.stops.flatMap((stop) => stop.lift.flatMap((id) => {
    const facts = drawing.facts.get(id);
    const base = drawing.facts.get(facts?.on);
    return facts?.up && base?.state === facts.state
      ? [`section '${stop.id}', picture: '${id}' and '${facts.on}' both have the state '${facts.state}'`] : [];
  }));
}

/** A mock-up a drawer names that is missing, or that would load from outside. */
export function badFrames({ frames }, refs) {
  return refs.frames.flatMap(({ name, where }) => {
    if (!frames.has(name)) return [`${where}: no frames/${name}.html`];
    return frames.get(name).problems.map((problem) => `frames/${name}.html: ${problem}`);
  }).filter((line, i, all) => all.indexOf(line) === i);
}

export function unknownRequirements({ requirements }, refs) {
  return refs.marks.flatMap(({ ids, where }) => ids.filter((id) => !requirements?.has(id))
    .map((id) => `${where}: '${id}' is not in requirements.json`));
}

/** The addresses the page answers to: a section, or a point as section/point. */
const addresses = (refs) => new Set([
  ...refs.sections.map((section) => section.id),
  ...refs.points.map((point) => `${point.section}/${point.id}`),
]);

/** Whether an address leads somewhere. It may name the reading first: scan/... or scroll/.... */
const leads = (targets, address) => targets.has(address) || targets.has(address.replace(/^(scan|scroll)\//, ''));

/** An old address that leads nowhere, or that is still in use. */
export function badMoves({ config }, refs) {
  const targets = addresses(refs);
  return Object.entries(config.moved ?? {}).flatMap(([from, to]) => [
    ...(targets.has(from) ? [`design.json, 'moved': '${from}' is still an address of the page, so nothing moved from it`] : []),
    ...(leads(targets, to) ? [] : [`design.json, 'moved': '${from}' leads to '${to}', which is no section or point`]),
  ]);
}

export function brokenLinks(refs) {
  const targets = addresses(refs);
  return refs.links
    .filter(({ target }) => target.startsWith('#') && !leads(targets, target.slice(1)))
    .map(({ target, where }) => `${where}: no section or point '${target}'`);
}

export function badStates({ states }, refs) {
  const bad = [];
  for (const { key, where } of refs.states) {
    if (!states.has(key)) bad.push(`${where}: '${key}' is not in states.json`);
  }
  for (const [key, entry] of states) {
    if (!STATES.includes(entry.state)) bad.push(`states.json: '${key}' has the state '${entry.state}'`);
  }
  return bad;
}
