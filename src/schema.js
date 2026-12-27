// The shape of a text file. Every unknown key is an error that names the file and the section.
import { inlineErrors } from './inline.js';

export const ITEM_KINDS = ['text', 'question', 'heading', 'steps', 'table', 'para'];
const ID = /^[A-Za-z][\w-]*$/;
// Section ids that would collide with the page's own ids or the drawing's.
const TAKEN = /^(text|stage|drawing|close|modes|filter|drawer|drawer-.*|part-.*|open-.*|still.*)$/;

// key -> what it must be. A trailing '!' marks a required key.
export const SHAPES = {
  file: { group: 'string', trail: 'trail', sections: 'sections!', x: 'object' },
  section: {
    id: 'id!', title: 'string!', at: 'plain', eyebrow: 'string', opener: 'string', picture: 'picture', body: 'body!', x: 'object',
  },
  picture: { view: 'view', lit: 'names', open: 'names', lift: 'names', keep: 'names', narrow: 'names', box: 'box', phase: 'number' },
  text: {
    text: 'string!', id: 'id', lead: 'string', about: 'names', mark: 'mark', source: 'plain', sub: 'subs',
    detail: 'blocks', more: 'more', x: 'object',
  },
  subPoint: { text: 'string!', id: 'id', about: 'names', sub: 'strings', x: 'object' },
  question: {
    question: 'string!', options: 'options!', context: 'string', affects: 'string', mark: 'mark', read: 'string',
    until: 'string', settled_by: 'string', source: 'plain', id: 'id', about: 'names', more: 'more', x: 'object',
  },
  option: { label: 'string!', leads_to: 'string', suggested: 'boolean', source: 'string' },
  heading: { heading: 'string!' },
  steps: { steps: 'steps!' },
  stepPoint: {
    step: 'number', text: 'string!', id: 'id', lead: 'string', about: 'names', mark: 'mark', source: 'plain', sub: 'subs',
    detail: 'blocks', more: 'more', x: 'object',
  },
  table: { table: 'tableBody!' },
  tableBody: { head: 'strings!', rows: 'rows!', caption: 'string' },
  para: { para: 'string!', more: 'more' },
  more: { label: 'string!', blocks: 'drawerBlocks!' },
  frameBlock: { frame: 'id!', note: 'string' },
  listBlock: { list: 'strings!' },
  requirement: { id: 'id!', text: 'plain!', part: 'plain' },
};

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isList = (value, test) => Array.isArray(value) && value.every(test);
const isString = (value) => typeof value === 'string';

/** Errors of one parsed text file. */
export function validateFile(file, name, { requirements = false } = {}) {
  const errors = [];
  object(file, 'file', 'a text file', { errors, where: name, requirements });
  errors.push(...trailErrors(file).map((error) => `${name}${error}`));
  return errors;
}

/** A trail's names differ, its first section says where it is, and each `at` is one of the names. */
function trailErrors(file) {
  const { trail, sections } = isObject(file) ? file : {};
  if (!Array.isArray(sections) || (trail !== undefined && !Array.isArray(trail))) return [];
  const where = (section) => `, section '${section?.id}'`;
  if (!trail) {
    return sections.filter((section) => section?.at !== undefined)
      .map((section) => `${where(section)}: 'at' needs a 'trail' on the file`);
  }
  const twice = [...new Set(trail.filter((name, i) => trail.indexOf(name) !== i))].map((name) => `: the trail names '${name}' twice`);
  const first = sections[0] && sections[0].at === undefined ? [`${where(sections[0])}: the first section under a trail needs 'at'`] : [];
  const unknown = sections.filter((section) => isString(section?.at) && !trail.includes(section.at))
    .map((section) => `${where(section)}: 'at' is '${section.at}', which the trail does not name`);
  return [...twice, ...first, ...unknown];
}

/** Errors of a parsed requirements.json. */
export function validateRequirements(data) {
  const at = { errors: [], where: 'requirements.json' };
  if (!Array.isArray(data)) return [`${at.where}: must be a list`];
  data.forEach((entry) => object(entry, 'requirement', 'a requirement', at));
  const ids = data.map((entry) => entry?.id);
  const twice = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  return [...at.errors, ...twice.map((id) => `${at.where}: the id '${id}' repeats`)];
}

/** Errors of a parsed glossary.json: a term to its expansion. */
export function validateGlossary(data) {
  if (!isObject(data)) return ['glossary.json: must be an object'];
  return Object.entries(data)
    .filter(([term, text]) => !term.trim() || !isString(text) || !text.trim())
    .map(([term]) => `glossary.json: '${term}' needs a word and an expansion`);
}

function object(value, shape, noun, at) {
  const fail = (message) => at.errors.push(`${at.where}: ${message}`);
  if (!isObject(value)) return fail(`${noun} must be an object`);
  const keys = SHAPES[shape];
  for (const key of Object.keys(value)) if (!Object.hasOwn(keys, key)) fail(`unknown key '${key}' in ${noun}`);
  for (const [key, rule] of Object.entries(keys)) {
    const kind = rule.replace('!', '');
    if (value[key] !== undefined) CHECKS[kind](value[key], at, `'${key}' of ${noun}`);
    else if (rule.endsWith('!')) fail(`${noun} needs '${key}'`);
  }
  return undefined;
}

const must = (test, message) => (value, at, noun) => {
  if (!test(value)) at.errors.push(`${at.where}: ${noun} must be ${message}`);
};

const inline = (text, at) => at.errors.push(...inlineErrors(text, at).map((error) => `${at.where}: ${error}`));

const list = (check) => (value, at, noun) => {
  if (!Array.isArray(value)) at.errors.push(`${at.where}: ${noun} must be a list`);
  else value.forEach((entry) => check(entry, at, noun));
};

const string = (value, at, noun) => {
  if (!isString(value)) at.errors.push(`${at.where}: ${noun} must be a string`);
  else inline(value, at);
};

const block = (value, at, noun) => {
  if (isString(value)) return inline(value, at);
  if (isObject(value) && 'table' in value) return object(value, 'table', 'a table block', at);
  return object(value, 'listBlock', 'a list block', at);
};

const CHECKS = {
  string,
  plain: must(isString, 'a string'),
  boolean: must((v) => typeof v === 'boolean', 'true or false'),
  object: must(isObject, 'an object'),
  id: must((v) => isString(v) && ID.test(v), 'a word of letters, digits, _ and -'),
  names: must((v) => isList(v, isString), 'a list of names'),
  view: must((v) => v === 'all' || isList(v, isString), '"all" or a list of part ids'),
  box: must((v) => isList(v, Number.isFinite) && v.length === 4, 'four numbers'),
  mark: must((v) => v === 'sme', '"sme"'),
  strings: list(string),
  rows: list((row, at, noun) => list(string)(row, at, noun)),
  blocks: list(block),
  drawerBlocks: list((value, at, noun) => (isObject(value) && 'frame' in value
    ? object(value, 'frameBlock', 'a frame block', at) : block(value, at, noun))),
  trail: (value, at, noun) => (Array.isArray(value) && value.length > 1
    ? list(string)(value, at, noun) : at.errors.push(`${at.where}: ${noun} must be a list of two names or more`)),
  number: must((v) => Number.isInteger(v) && v > 0, 'a whole number from 1'),
  steps: list((step, at, noun) => (isString(step) ? inline(step, at) : object(step, 'stepPoint', `a point in ${noun}`, at))),
  subs: list((sub, at, noun) => (isString(sub) ? inline(sub, at) : object(sub, 'subPoint', `a sub-point in ${noun}`, at))),
  picture: (value, at) => {
    object(value, 'picture', 'a picture', at);
    const beside = isObject(value) && value.phase !== undefined && ['lit', 'open', 'lift'].filter((key) => value[key] !== undefined);
    if (beside?.length) at.errors.push(`${at.where}: a picture with 'phase' lights the parts of its phase: take '${beside[0]}' out`);
  },
  tableBody: (value, at) => object(value, 'tableBody', 'a table', at),
  more: list((entry, at) => object(entry, 'more', 'a more entry', at)),
  options: list((entry, at) => object(entry, 'option', 'an option', at)),
  body: list((item, at) => {
    const kinds = ITEM_KINDS.filter((kind) => isObject(item) && kind in item);
    if (kinds.length !== 1) at.errors.push(`${at.where}: a body item needs exactly one of ${ITEM_KINDS.join(', ')}`);
    else object(item, kinds[0], `a ${kinds[0] === 'text' ? 'point' : kinds[0]}`, at);
  }),
  sections: list((section, at) => {
    const where = `${at.where}, section '${section?.id}'`;
    const inner = { ...at, where };
    object(section, 'section', 'a section', inner);
    if (isString(section?.id) && TAKEN.test(section.id)) at.errors.push(`${where}: the id is used by the page itself`);
  }),
};
