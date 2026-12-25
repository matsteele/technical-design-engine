// The opened views of a scene: what a design may write about them, checked and filled in.
import { DesignError } from './config.js';
import { joinMarks, wrongMark } from './marks.js';

const FORMS = ['steps', 'layers'];
const STATES = ['exists', 'in-progress', 'not-started'];
const VIEW_KEYS = ['id', 'of', 'form', 'items', 'back', 'part'];
const SHEET_KEYS = ['id', 'name', 'state', 'mark'];
const ITEM_KEYS = [...SHEET_KEYS, 'inside', 'keeps', 'beside', 'lit_mark'];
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

function checkBack({ back, items, form }, where) {
  if (back === undefined) return;
  if (form !== 'steps') die(`${where}: back is for steps`);
  const ids = items.map((entry) => entry.id);
  if (!Array.isArray(back) || back.length !== 2 || back[0] === back[1] || !back.every((id) => ids.includes(id))) {
    die(`${where}: back names two of its items, from and to`);
  }
}

function checkView(view, { parts, processes, marks, seen, layout }) {
  const at = layout[view.id]?.at;
  keys(view, VIEW_KEYS, 'a view');
  const where = `view '${view.id}'`;
  if (typeof view.id !== 'string' || !ID.test(view.id)) die(`${where} needs an id of letters, digits, _ and -`);
  if (seen.has(view.id)) die(`${where} repeats`);
  seen.add(view.id);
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
  view.items.forEach((entry) => item(entry, view, where, context));
  if (view.part !== undefined && view.part !== 'shut') die(`${where}: part is shut, or is left out`);
  if (view.items[0].beside) die(`${where}: the first item has none before it to stand beside`);
  checkBack(view, where);
}

const PLACES = ['above', 'right', 'left'];

/** `layout.VIEW.at` or `.gap`, with `why`: where a view may say where it stands, or how far apart its sheets. */
function checkLayout(layout, views) {
  keys(layout, views.map((view) => view.id), 'layout');
  for (const [id, entry] of Object.entries(layout)) {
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
  const { views = [], parts, processes = [] } = scene;
  if (!Array.isArray(views)) die('views is a list');
  const seen = new Set();
  views.forEach((view) => checkView(view, { parts, processes, marks, seen, layout: scene.layout ?? {} }));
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
  return views.map((view) => ({ ...view, items: view.items.map((entry) => ({ ...filled(entry), name: entry.name ?? entry.id })) }));
}
