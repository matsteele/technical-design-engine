// A scene in, checked and filled in: its keys, ids and references, and what each process and person is to the parts.
import { DesignError } from './config.js';
import { BUILT_IN, joinMarks, wrongMark } from './marks.js';
import { SHAPES } from './shapes.js';
import { homeWarnings, listed, resolveRoles } from './roles.js';
import { loadViews } from './viewmodel.js';
import { loadPhases } from './phases.js';

export const PLACES = ['base', 'built', 'own', 'behind', 'entry', 'bench', 'front'];
const KEYS = {
  scene: ['focus', 'parts', 'flows', 'processes', 'views', 'layout', 'key', 'phases'],
  part: ['id', 'name', 'place', 'order', 'state', 'extends', 'feeds', 'verb', 'both', 'opens', 'mark', 'motion', 'shape', 'file',
    'figures', 'front_of', 'phase'],
  flow: ['from', 'to', 'verb', 'tie', 'both', 'quiet', 'phase'],
  process: ['id', 'name', 'uses', 'in', 'by', 'hands_on', 'to', 'state', 'opens', 'mark', 'phase'],
};
const TOKEN = /^[A-Za-z0-9_.-]+$/;

const die = (message) => { throw new DesignError(`scene: ${message}`); };

/** Check a parsed scene and fill in names. Returns a copy; warnings go into `warnings`. */
export function loadScene(source, warnings = [], library = BUILT_IN) {
  const marks = { ...library }; // lists of marks are added to it
  checkKeys(source, KEYS.scene, 'the scene');
  const scene = structuredClone(source);
  if (scene.key !== undefined && scene.key !== 'marks') {
    die(`'key' is ${JSON.stringify(scene.key)}; the one value it takes is "marks", which names the marks in use. Write that, or take it out`);
  }
  const parts = scene.parts ?? [];
  const processes = scene.processes ?? [];
  const flows = scene.flows ?? [];
  const ids = new Set();
  if (!parts.length) die('no parts in the scene');
  parts.forEach((p) => checkKeys(p, KEYS.part, `part '${p.id}'`));
  processes.forEach((q) => checkKeys(q, KEYS.process, `process '${q.id}'`));
  flows.forEach((f) => checkKeys(f, KEYS.flow, 'a flow'));
  processes.forEach(plainWords);
  for (const item of [...parts, ...processes]) {
    checkItem(item, ids);
    item.name ??= item.id;
  }
  for (const p of parts) {
    if (!PLACES.includes(p.place)) die(`unknown place '${p.place}' on '${p.id}' (use ${PLACES.join(', ')})`);
    if (p.place === 'built' && !p.extends?.length) warnings.push(`built part '${p.id}' extends nothing`);
    checkMark(p, marks);
    checkShape(p, marks);
    checkMotion(p, processes, warnings);
  }
  processes.forEach((q) => checkMark(q, marks));
  for (const q of processes.filter((each) => each.tokenId !== undefined)) {
    if (!TOKEN.test(q.tokenId) || ids.has(q.tokenId)) die(`the tablet of '${q.id}' needs an id of its own: '${q.tokenId}' is taken or not one`);
    ids.add(q.tokenId);
  }
  processes.filter((q) => q.token !== undefined).forEach((q) => {
    const wrong = wrongMark(marks, q.token);
    if (wrong !== undefined) die(`'${q.id}' hands on with the mark '${wrong}', which is neither built in nor in marks.json`);
    q.token = joinMarks(marks, q.token);
  });
  const loaded = { ...scene, parts, processes, flows, marks };
  checkReferences(loaded, ids);
  checkPlaces(loaded);
  loaded.views = loadViews(loaded, marks);
  const phased = loadPhases(loaded);
  if (phased) loaded.phased = phased;
  loaded.roles = resolveRoles(loaded, warnings);
  // Over a bench a process puts its result on the floor of processes, not in a part of the row.
  if (!parts.some((p) => p.place === 'bench')) homeWarnings(loaded, loaded.roles, warnings);
  warnUnjoined(loaded, warnings);
  return loaded;
}

function checkKeys(object, allowed, where) {
  if (typeof object !== 'object' || object === null || Array.isArray(object)) die(`${where} must be an object`);
  for (const key of Object.keys(object)) if (!allowed.includes(key)) die(`unknown key '${key}' in ${where}`);
}

/**
 * A process's words may say more than a name: `hands_on` with the mark of what is handed on, `to` as a list, `uses`
 * with the name of the line. The rest of the engine reads the plain fields.
 */
function plainWords(q) {
  if (q.hands_on !== null && typeof q.hands_on === 'object') {
    checkKeys(q.hands_on, ['id', 'name', 'mark'], `'hands_on' on '${q.id}'`);
    if (q.hands_on.id !== undefined && !q.hands_on.mark) die(`'hands_on' on '${q.id}' needs a mark for its id: it names the tablet`);
    [q.token, q.tokenId, q.hands_on] = [q.hands_on.mark, q.hands_on.id, q.hands_on.name];
  }
  if (Array.isArray(q.to)) [q.to, ...q.also] = q.to;
  if (q.uses?.some((use) => typeof use === 'object')) {
    q.usesName = {};
    q.uses = q.uses.map((use) => {
      if (typeof use !== 'object') return use;
      checkKeys(use, ['id', 'name'], `'uses' on '${q.id}'`);
      q.usesName[use.id] = use.name;
      return use.id;
    });
  }
}

function checkItem(item, ids) {
  if (!item.id) die(`a part or process has no id: ${JSON.stringify(item)}`);
  if (!TOKEN.test(item.id)) die(`id '${item.id}' may hold only letters, digits, _ . -`);
  if (item.state !== undefined && !TOKEN.test(item.state)) die(`state '${item.state}' on '${item.id}' is not one word`);
  if (item.state === 'expected') die(`'${item.id}': expected is a word of a mark, not a state (use not-started)`);
  for (const key of ['name', 'in', 'hands_on', 'verb']) {
    if (item[key] !== undefined && typeof item[key] !== 'string') die(`'${key}' on '${item.id}' must be a string`);
  }
  if (ids.has(item.id)) die(`duplicate id '${item.id}'`);
  ids.add(item.id);
}

function checkMark(part, marks) {
  const { id, mark, place, shape } = part;
  if (mark === undefined) return;
  const wrong = wrongMark(marks, mark);
  if (wrong !== undefined) die(`'${id}' has the mark '${wrong}', which is neither built in nor in marks.json`);
  if (place === 'front' && !shape) die(`'${id}' is a person, who carries no mark`);
  part.mark = joinMarks(marks, mark);
}

function checkShape(part, marks) {
  const { id, shape, file, figures } = part;
  if (figures !== undefined && (shape !== 'person' || ![1, 2, 3].includes(figures))) {
    die(`'figures' on '${id}' is 1, 2 or 3, and only for the shape 'person'`);
  }
  if (shape !== undefined && !SHAPES.includes(shape)) die(`'${id}' has the shape '${shape}', which is none of ${SHAPES.join(', ')}`);
  if (file === undefined) return;
  checkKeys(file, ['versions', 'mark'], `'file' on '${id}'`);
  if (!Number.isInteger(file.versions) || file.versions < 2 || file.versions > 5) die(`'file' on '${id}' needs versions, from 2 to 5`);
  if (file.mark === undefined) return;
  const wrong = wrongMark(marks, file.mark);
  if (wrong !== undefined) die(`'${id}' has a file with the mark '${wrong}', which is neither built in nor in marks.json`);
  part.file = { ...file, mark: joinMarks(marks, file.mark) };
}

function checkMotion({ id, motion, mark }, processes, warnings) {
  if (motion === undefined) return;
  if (motion !== 'turn') die(`'${id}' has the motion '${motion}': the one there is, is turn`);
  if (mark === undefined) die(`'${id}' has a motion and no mark to turn: give it one, such as tool`);
  if (!processes.some((q) => (q.uses ?? []).includes(id))) warnings.push(`no process uses '${id}', so its mark never turns`);
}

/** `layout.level`: the places a decider approved. Every part of one level is given, or none, and a reason with them. */
function checkPlaces({ layout, parts, processes }) {
  const level = layout?.level;
  if (level === undefined) return;
  checkKeys(level, ['at', 'why'], "'layout.level'");
  if (!level.why?.trim?.()) die("'layout.level' needs a why");
  const items = [...parts, ...processes];
  const unknown = Object.keys(level.at ?? {}).find((id) => !items.some((item) => item.id === id));
  if (unknown !== undefined) die(`unknown id '${unknown}' in 'layout.level'`);
  const name = (item) => ({ built: 'row', own: 'row', bench: 'bench and processes', undefined: 'bench and processes' }[item.place] ?? item.place);
  for (const [id, at] of Object.entries(level.at ?? {})) {
    if (!(Array.isArray(at) && at.length === 2 && at.every(Number.isFinite))) die(`'layout.level' gives '${id}' no [x, y]`);
  }
  for (const found of new Set(items.map(name))) {
    const group = items.filter((item) => name(item) === found);
    const missing = group.filter((item) => !level.at?.[item.id]);
    if (missing.length && missing.length < group.length) {
      die(`'layout.level' gives some of the ${found} level and not '${missing[0].id}': give every one of a level, or none`);
    }
  }
}

function checkReferences({ parts, processes, flows, focus }, ids) {
  const references = [
    ...parts.flatMap((p) => (p.extends ?? []).map((x) => [x, 'extends'])),
    ...parts.flatMap((p) => listed(p.feeds).map((x) => [x, 'feeds'])),
    ...processes.flatMap((q) => listed(q.by).map((x) => [x, "a process 'by'"])),
    ...flows.flatMap((f) => [[f.from, 'a flow'], [f.to, 'a flow']]),
    ...processes.flatMap((q) => (q.uses ?? []).map((x) => [x, 'uses'])),
    ...processes.flatMap((q) => [q.to, ...(q.also ?? [])].filter(Boolean).map((x) => [x, "a process 'to'"])),
    ...parts.filter((p) => p.front_of).map((p) => [p.front_of, "'front_of'"]),
    ...(focus ? [[focus, 'focus']] : []),
  ];
  for (const [id, where] of references) if (!ids.has(id)) die(`unknown id '${id}' in ${where}`);
}

function warnUnjoined(scene, warnings) {
  const used = new Set(scene.roles.joins.flatMap((j) => j.slice(0, 2)));
  for (const q of scene.processes) [...(q.uses ?? []), ...listed(q.by), q.to].forEach((id) => used.add(id));
  for (const f of scene.flows) [f.from, f.to].forEach((id) => used.add(id));
  for (const p of scene.parts) {
    if (p.extends?.length) [p.id, ...p.extends].forEach((id) => used.add(id));
    if (listed(p.feeds).length) [p.id, ...listed(p.feeds)].forEach((id) => used.add(id));
  }
  for (const p of scene.parts) {
    if (!used.has(p.id)) warnings.push(`'${p.id}' is joined to nothing (no flow, process, feeds or extends)`);
  }
}
