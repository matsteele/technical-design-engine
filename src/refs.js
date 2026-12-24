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
  if (drawing.parts.has(name)) return null;
  const found = itemOf(drawing, name);
  if (!found) return `'${name}' is not in the drawing`;
  return found.item ? null : `'${name.slice(found.view.length + 1)}' is not an item of view '${found.view}'`;
}

function litFaults(drawing, stop, where) {
  return stop.lit.flatMap((name) => {
    const wrong = unknown(drawing, name);
    if (wrong) return [`${where}: ${wrong}`];
    const found = itemOf(drawing, name);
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
    for (const part of stop.view === 'all' ? [] : stop.view) {
      if (!drawing.parts.has(part)) missing.push(`${where}: '${part}' is not in the drawing`);
    }
    missing.push(...litFaults(drawing, stop, where));
    for (const view of stop.open) {
      if (!drawing.views.has(view)) missing.push(`${where}: the drawing has no view '${view}'`);
    }
  }
  return missing;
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

export function brokenLinks(refs) {
  const targets = new Set([
    ...refs.sections.map((section) => section.id),
    ...refs.points.map((point) => `${point.section}/${point.id}`),
  ]);
  return refs.links
    .filter(({ target }) => target.startsWith('#') && !targets.has(target.slice(1)))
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
