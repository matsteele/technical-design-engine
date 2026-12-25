// A scene in, checked and filled in: its keys, ids and references, and what each process and person is to the parts.
import { DesignError } from './config.js';
import { BUILT_IN } from './marks.js';
import { SHAPES } from './shapes.js';
import { homeWarnings, listed, resolveRoles } from './roles.js';
import { loadViews } from './viewmodel.js';

export const PLACES = ['base', 'built', 'own', 'behind', 'front'];
const KEYS = {
  scene: ['focus', 'parts', 'flows', 'processes', 'views', 'layout'],
  part: ['id', 'name', 'place', 'order', 'state', 'extends', 'feeds', 'verb', 'both', 'opens', 'mark', 'shape', 'file', 'figures'],
  flow: ['from', 'to', 'verb'],
  process: ['id', 'name', 'uses', 'in', 'by', 'hands_on', 'to', 'state', 'opens'],
};
const TOKEN = /^[A-Za-z0-9_.-]+$/;

const die = (message) => { throw new DesignError(`scene: ${message}`); };

/** Check a parsed scene and fill in names. Returns a copy; warnings go into `warnings`. */
export function loadScene(source, warnings = [], marks = BUILT_IN) {
  checkKeys(source, KEYS.scene, 'the scene');
  const scene = structuredClone(source);
  const parts = scene.parts ?? [];
  const processes = scene.processes ?? [];
  const flows = scene.flows ?? [];
  const ids = new Set();
  if (!parts.length) die('no parts in the scene');
  parts.forEach((p) => checkKeys(p, KEYS.part, `part '${p.id}'`));
  processes.forEach((q) => checkKeys(q, KEYS.process, `process '${q.id}'`));
  flows.forEach((f) => checkKeys(f, KEYS.flow, 'a flow'));
  for (const item of [...parts, ...processes]) {
    checkItem(item, ids);
    item.name ??= item.id;
  }
  for (const p of parts) {
    if (!PLACES.includes(p.place)) die(`unknown place '${p.place}' on '${p.id}' (use ${PLACES.join(', ')})`);
    if (p.place === 'built' && !p.extends?.length) warnings.push(`built part '${p.id}' extends nothing`);
    checkMark(p, marks);
    checkShape(p, marks);
  }
  const loaded = { ...scene, parts, processes, flows, marks };
  checkReferences(loaded, ids);
  loaded.views = loadViews(loaded, marks);
  loaded.roles = resolveRoles(loaded, warnings);
  homeWarnings(loaded, loaded.roles, warnings);
  warnUnjoined(loaded, warnings);
  return loaded;
}

function checkKeys(object, allowed, where) {
  if (typeof object !== 'object' || object === null || Array.isArray(object)) die(`${where} must be an object`);
  for (const key of Object.keys(object)) if (!allowed.includes(key)) die(`unknown key '${key}' in ${where}`);
}

function checkItem(item, ids) {
  if (!item.id) die(`a part or process has no id: ${JSON.stringify(item)}`);
  if (!TOKEN.test(item.id)) die(`id '${item.id}' may hold only letters, digits, _ . -`);
  if (item.state !== undefined && !TOKEN.test(item.state)) die(`state '${item.state}' on '${item.id}' is not one word`);
  for (const key of ['name', 'in', 'hands_on', 'verb']) {
    if (item[key] !== undefined && typeof item[key] !== 'string') die(`'${key}' on '${item.id}' must be a string`);
  }
  if (ids.has(item.id)) die(`duplicate id '${item.id}'`);
  ids.add(item.id);
}

function checkMark({ id, mark, place, shape }, marks) {
  if (mark === undefined) return;
  if (!Object.hasOwn(marks, mark)) die(`'${id}' has the mark '${mark}', which is neither built in nor in marks.json`);
  if (place === 'front' && !shape) die(`'${id}' is a person, who carries no mark`);
}

function checkShape({ id, shape, file, figures }, marks) {
  if (figures !== undefined && (shape !== 'person' || ![1, 2, 3].includes(figures))) {
    die(`'figures' on '${id}' is 1, 2 or 3, and only for the shape 'person'`);
  }
  if (shape !== undefined && !SHAPES.includes(shape)) die(`'${id}' has the shape '${shape}', which is none of ${SHAPES.join(', ')}`);
  if (file === undefined) return;
  checkKeys(file, ['versions', 'mark'], `'file' on '${id}'`);
  if (!Number.isInteger(file.versions) || file.versions < 2 || file.versions > 5) die(`'file' on '${id}' needs versions, from 2 to 5`);
  if (file.mark !== undefined && !Object.hasOwn(marks, file.mark)) die(`'${id}' has a file with the mark '${file.mark}', which is neither built in nor in marks.json`);
}

function checkReferences({ parts, processes, flows, focus }, ids) {
  const references = [
    ...parts.flatMap((p) => (p.extends ?? []).map((x) => [x, 'extends'])),
    ...parts.flatMap((p) => listed(p.feeds).map((x) => [x, 'feeds'])),
    ...processes.flatMap((q) => listed(q.by).map((x) => [x, "a process 'by'"])),
    ...flows.flatMap((f) => [[f.from, 'a flow'], [f.to, 'a flow']]),
    ...processes.flatMap((q) => (q.uses ?? []).map((x) => [x, 'uses'])),
    ...processes.filter((q) => q.to).map((q) => [q.to, "a process 'to'"]),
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
