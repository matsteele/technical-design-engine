// The opened views of a scene: what a design may write about them, checked and filled in.
import { DesignError } from './config.js';
import { joinMarks, wrongMark } from './marks.js';

const FORMS = ['steps', 'layers', 'boards', 'gates'];
const STATES = ['exists', 'in-progress', 'not-started'];
const VIEW_KEYS = ['id', 'of', 'form', 'items', 'back', 'part', 'links', 'lay'];
// Each kind of link is told by one key, and takes only its own.
const LINK_KINDS = {
  through: ['through', 'at', 'name'],
  around: ['around', 'name', 'thick', 'case', 'row', 'mark'],
  leaves: ['from', 'leaves', 'name', 'mark'],
  enlarge: ['from', 'enlarge', 'by', 'mark'],
  line: ['from', 'to', 'at', 'fan', 'gather', 'tie', 'head', 'name'],
};
const SHEET_KEYS = ['id', 'name', 'state', 'mark'];
const ITEM_KEYS = [...SHEET_KEYS, 'inside', 'keeps', 'beside', 'lit_mark', 'phase'];
const BOARD_KEYS = [...SHEET_KEYS, 'out', 'gap'];
const ID = /^[A-Za-z0-9_-]+$/; // no dot: `view.item` is how a text names an item
const LEAST_KEPT = 0.5;
const LEAST_PAIR = 0.2; // one of two sheets beside each other may be much the narrower

const die = (message) => { throw new DesignError(`scene: ${message}`); };
const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function keys(value, allowed, where) {
  if (!isObject(value)) die(`${where} must be an object`);
  for (const key of Object.keys(value)) if (!allowed.includes(key)) die(`unknown key '${key}' in ${where}`);
}

function sheet(item, allowed, where, { marks, taken }) {
  keys(item, allowed, `a sheet of ${where}`);
  if (typeof item.id !== 'string' || !ID.test(item.id)) die(`a sheet of ${where} needs an id of letters, digits, _ and -`);
  const at = `'${item.id}' of ${where}`;
  if (taken.has(item.id)) die(`${at} repeats`);
  taken.add(item.id);
  if (item.name !== undefined && typeof item.name !== 'string') die(`the name of ${at} must be a string`);
  if (item.state !== undefined && !STATES.includes(item.state)) die(`${at} has the state '${item.state}'`);
  const wrong = item.mark === undefined ? undefined : wrongMark(marks, item.mark);
  if (wrong !== undefined) die(`${at} has the mark '${wrong}', which there is not`);
}

const isNumber = (value, from, to) => typeof value === 'number' && value >= from && value <= to;

/** A board: `out`, the level its saved state is left at, and `gap`, two compared lines with their names. */
function board(value, where, context) {
  sheet(value, BOARD_KEYS, where, context);
  const at = `'${value.id}' of ${where}`;
  if (value.out !== undefined && !isNumber(value.out, 0.1, 0.7)) die(`${at}: out is a level from 0.1 to 0.7`);
  if (value.gap === undefined) return;
  keys(value.gap, ['low', 'high', 'name'], `the gap of ${at}`);
  for (const name of Object.values(value.gap)) if (typeof name !== 'string') die(`${at}: the names of a gap are strings`);
}

function item(value, view, where, context) {
  sheet(value, ITEM_KEYS, where, context);
  const at = `'${value.id}' of ${where}`;
  const { keeps, beside, inside } = value;
  const next = view.items[view.items.indexOf(value) + 1];
  const least = beside || next?.beside ? LEAST_PAIR : LEAST_KEPT;
  if (keeps !== undefined && !(typeof keeps === 'number' && keeps >= least && keeps <= 1)) {
    die(`${at}: keeps is a share from ${least} to 1`);
  }
  if (beside !== undefined && typeof beside !== 'boolean') die(`${at}: beside is true or false`);
  const clear = Array.isArray(value.lit_mark) && !value.lit_mark.length; // [] is a clear face
  const wrong = value.lit_mark === undefined || clear ? undefined : wrongMark(context.marks, value.lit_mark);
  if (wrong !== undefined) die(`${at} has the mark '${wrong}', which there is not`);
  if (inside !== undefined && !Array.isArray(inside)) die(`${at}: inside is a list of sheets`);
  (inside ?? []).forEach((inner) => {
    sheet(inner, SHEET_KEYS, where, context);
    if (!inner.name && !inner.mark) die(`'${inner.id}' inside ${at} needs a name or a mark: a blank sheet says nothing`);
  });
}

const isShare = (value) => Array.isArray(value) && value.length === 2 && value.every((v) => typeof v === 'number' && v >= 0 && v <= 1);
const isCount = (value) => Number.isInteger(value) && value >= 2 && value <= 8;

function linkFault(link, kind) {
  if (kind === 'line' && (link.from === undefined || link.to === undefined)) return 'a line needs from and to';
  if (kind === 'leaves' && !['left', 'right'].includes(link.leaves)) return 'leaves is left or right';
  if (kind === 'enlarge' && !isShare(link.enlarge)) return 'enlarge is a place on the face, [u, v] from 0 to 1';
  if (link.by !== undefined && !(link.by > 0 && link.by <= 5)) return 'by is a number up to 5';
  if (link.at !== undefined && !isShare(link.at) && !(kind === 'line' && Array.isArray(link.at) && link.at.every(isShare))) {
    return 'at is a place on a face, [u, v] from 0 to 1, or for a line a list of them';
  }
  for (const key of ['fan', 'gather']) if (link[key] !== undefined && !isCount(link[key])) return `${key} is a number from 2 to 8`;
  if (link.fan !== undefined && link.gather !== undefined) return 'a line fans or gathers, not both';
  for (const key of ['thick', 'case']) if (link[key] !== undefined && !(link[key] > 0 && link[key] <= 60)) return `${key} is a height up to 60`;
  if (link.row !== undefined && !(typeof link.row?.name === 'string' && isCount(link.row.count))) return 'row is {name, count}';
  if (link.name !== undefined && typeof link.name !== 'string') return 'name is a string';
  return undefined;
}

function checkLinks(view, where, { marks }) {
  const { links, items } = view;
  if (links === undefined) return;
  if (!Array.isArray(links)) die(`${where}: links is a list`);
  const sheets = new Set(items.flatMap((entry) => [entry, ...(entry.inside ?? [])]).map((entry) => entry.id));
  const taken = new Set(sheets);
  for (const link of links) {
    if (!isObject(link)) die(`${where}: a link is an object`);
    const kind = Object.keys(LINK_KINDS).find((key) => key === 'line' || link[key] !== undefined);
    const at = `the link '${link.id ?? kind}' of ${where}`;
    keys(link, ['id', ...LINK_KINDS[kind]], at);
    if (link.id !== undefined) {
      if (typeof link.id !== 'string' || !ID.test(link.id)) die(`${at} needs an id of letters, digits, _ and -`);
      if (taken.has(link.id)) die(`${at} repeats the id of a sheet or a link`);
      taken.add(link.id);
    }
    const fault = linkFault(link, kind);
    if (fault) die(`${at}: ${fault}`);
    const ends = { line: [link.from, link.to], through: link.through, around: link.around }[kind] ?? [link.from];
    if (!Array.isArray(ends) || !ends.length || !ends.every((id) => sheets.has(id))) die(`${at} names what is not a sheet of the view`);
    const wrong = link.mark === undefined ? undefined : wrongMark(marks, link.mark);
    if (wrong !== undefined) die(`${at} has the mark '${wrong}', which there is not`);
  }
}

function checkBack({ back, items, form }, where) {
  if (back === undefined) return;
  if (form !== 'steps') die(`${where}: back is for steps`);
  const ids = items.map((entry) => entry.id);
  if (!Array.isArray(back) || back.length !== 2 || back[0] === back[1] || !back.every((id) => ids.includes(id))) {
    die(`${where}: back names two of its items, from and to`);
  }
}

/** Gates stand on a flow, named `from>to`, and take no more than a name, a state and a mark each. */
function checkGates(view, where, { flows, layout, marks }) {
  if (!flows.includes(view.of)) die(`${where}: gates stand on a flow between parts, named from>to, and there is no '${view.of}'`);
  for (const key of ['back', 'part', 'links', 'lay']) if (view[key] !== undefined) die(`${where}: ${key} is not for gates`);
  if (layout[view.id]) die(`${where}: gates stand on their flow and take no layout`);
  if (!Array.isArray(view.items) || !view.items.length) die(`${where} needs items`);
  const context = { marks, taken: new Set() };
  view.items.forEach((entry) => sheet(entry, SHEET_KEYS, where, context));
}

/** Steps laid on one lifted board stand on a part, which stays; a pile has a mark and a name, and no more. */
function checkLay(view, where, onProcess) {
  if (view.lay !== 'board') die(`${where}: lay is board, or is left out`);
  if (view.form !== 'steps') die(`${where}: lay is for steps`);
  if (onProcess) die(`${where}: a board stands on a part`);
  for (const key of ['back', 'links']) if (view[key] !== undefined) die(`${where}: ${key} is not for steps on a board`);
  for (const item of view.items) {
    for (const key of ['keeps', 'inside', 'lit_mark']) if (item[key] !== undefined) die(`'${item.id}' of ${where}: ${key} is not for steps on a board`);
  }
}

function checkView(view, { parts, processes, flows, marks, seen, layout }) {
  const at = layout[view.id]?.at;
  keys(view, VIEW_KEYS, 'a view');
  const where = `view '${view.id}'`;
  if (typeof view.id !== 'string' || !ID.test(view.id)) die(`${where} needs an id of letters, digits, _ and -`);
  if (seen.has(view.id)) die(`${where} repeats`);
  seen.add(view.id);
  if (view.form === 'gates') return checkGates(view, where, { flows, layout, marks });
  const of = [...parts, ...processes].find((entry) => entry.id === view.of);
  if (!of) die(`unknown id '${view.of}' in ${where}`);
  if (of.place === 'front') die(`${where}: a person is not opened`);
  if (processes.includes(of) && ['right', 'left'].includes(at)) die(`${where}: a view of a process stands over its bar`);
  if ([...parts, ...processes].some((entry) => entry.id === view.id && entry.opens)) {
    die(`${where} has the id of a part that opens: give the view another`);
  }
  if (!FORMS.includes(view.form)) die(`${where}: the form is ${FORMS.join(' or ')}`);
  if (!Array.isArray(view.items) || !view.items.length) die(`${where} needs items`);
  const context = { marks, taken: new Set() };
  const read = { boards: board }[view.form];
  if (read) {
    if (processes.includes(of)) die(`${where}: boards stand on a part`);
    for (const key of ['back', 'part', 'links']) if (view[key] !== undefined) die(`${where}: ${key} is not for ${view.form}`);
    view.items.forEach((entry) => read(entry, where, context));
    return;
  }
  view.items.forEach((entry) => item(entry, view, where, context));
  if (view.part !== undefined && view.part !== 'shut') die(`${where}: part is shut, or is left out`);
  if (view.items[0].beside) die(`${where}: the first item has none before it to stand beside`);
  checkBack(view, where);
  if (view.lay !== undefined) checkLay(view, where, processes.includes(of));
  checkLinks(view, where, context);
}

const PLACES = ['above', 'right', 'left'];

/** `layout.VIEW.at` or `.gap`, with `why`: where a view may say where it stands, or how far apart its sheets. */
function checkLayout(layout, views) {
  keys(layout, [...views.map((view) => view.id), 'level'], 'layout');
  for (const [id, entry] of Object.entries(layout).filter(([id]) => id !== 'level')) {
    const where = `layout of '${id}'`;
    keys(entry, ['at', 'gap', 'why'], where);
    if (entry.at === undefined && entry.gap === undefined) die(`${where}: at or gap is needed`);
    if (entry.at !== undefined && !PLACES.includes(entry.at)) die(`${where}: at is ${PLACES.join(', ')}`);
    if (entry.gap !== undefined && !(entry.gap >= 0 && entry.gap <= 200)) die(`${where}: gap is a number from 0 to 200`);
    if (typeof entry.why !== 'string' || !entry.why.trim()) die(`${where} needs why`);
  }
}

/** The views of a parsed scene, checked, each sheet with its name and state filled in. */
export function loadViews(scene, marks) {
  const { views = [], parts, processes = [], flows = [] } = scene;
  const names = [...flows.map((flow) => `${flow.from}>${flow.to}`),
    ...parts.flatMap((part) => [part.feeds ?? []].flat().map((to) => `${part.id}>${to}`))];
  if (!Array.isArray(views)) die('views is a list');
  const seen = new Set();
  views.forEach((view) => checkView(view, { parts, processes, flows: names, marks, seen, layout: scene.layout ?? {} }));
  checkLayout(scene.layout ?? {}, views);
  const named = new Set(views.flatMap((view) => view.items.flatMap(
    (entry) => [entry, ...(entry.inside ?? [])].map((sheetOf) => `${view.id}.${sheetOf.id}`))));
  const clash = [...parts, ...processes].find((entry) => named.has(entry.id));
  if (clash) die(`'${clash.id}' is both a part and an item of a view`);
  const filled = (entry) => ({
    ...entry,
    ...(entry.mark !== undefined && { mark: joinMarks(marks, entry.mark) }),
    ...(entry.lit_mark !== undefined && { lit_mark: entry.lit_mark.length ? joinMarks(marks, entry.lit_mark) : '' }),
    name: entry.name ?? '',
    state: entry.state ?? 'exists',
    ...(entry.inside && { inside: entry.inside.map(filled) }),
  });
  const linked = (link) => (link.mark === undefined ? link : { ...link, mark: joinMarks(marks, link.mark) });
  return views.map((view) => ({ ...view, ...(view.links && { links: view.links.map(linked) }), items: view.items.map((entry) => ({ ...filled(entry), name: entry.name ?? entry.id })) }));
}
