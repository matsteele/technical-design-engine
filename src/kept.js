// Two strict settings of design.json: `must_keep`, what must go on existing, and `require`, fields that may not be empty.
import { SHAPES } from './schema.js';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const names = (value) => Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string' && item);

// What `require` may name, and the keys each takes in a text file.
const KINDS = { section: 'section', question: 'question', option: 'option', suggested: 'option' };

export function mustKeepProblem(kept) {
  const lists = isObject(kept) && Object.keys(kept).length
    && Object.entries(kept).every(([key, list]) => ['sections', 'questions'].includes(key) && names(list));
  if (!lists) return `'must_keep' is {"sections": ["id"], "questions": ["section/id"]}, not ${JSON.stringify(kept)}`;
  const loose = kept.questions?.find((address) => !/^[^/]+\/[^/]+$/.test(address));
  return loose ? `'must_keep': a question is named as section/id, not '${loose}'` : null;
}

export function requireProblem(require) {
  if (!isObject(require)) return "'require' must be an object";
  const { except = {}, ...kinds } = require;
  if (!isObject(except) || Object.values(except).some((why) => typeof why !== 'string' || !why.trim())) {
    return "'require': 'except' is {\"section or section/id\": \"why\"}, each with its reason";
  }
  if (!Object.keys(kinds).length) return "'require' names no fields";
  for (const [kind, fields] of Object.entries(kinds)) {
    if (!Object.hasOwn(KINDS, kind)) return `'require': unknown '${kind}' (use ${Object.keys(KINDS).join(', ')} and except)`;
    if (!names(fields)) return `'require': '${kind}' must be a list of field names`;
    const unknown = fields.find((field) => !Object.hasOwn(SHAPES[KINDS[kind]], field));
    if (unknown) return `'require': a ${KINDS[kind]} has no field '${unknown}'`;
  }
  return null;
}

const sectionsOf = (design) => design.files.flatMap(({ name, data }) => data.sections.map((section) => ({ name, section })));
const questionsOf = (design) => sectionsOf(design).flatMap(({ name, section }) => section.body
  .filter((item) => 'question' in item)
  .map((question) => ({
    name, question, at: question.id ? `${section.id}/${question.id}` : section.id,
  })));

/** What `must_keep` names and is gone, unless `moved` says where it went. A question must still be a question. */
export function keptFaults(design, refs) {
  const { must_keep: kept, moved = {} } = design.config;
  const sections = new Set(refs.sections.map((section) => section.id));
  const questions = new Set(questionsOf(design).map((entry) => entry.at));
  const points = new Set(refs.points.map((point) => `${point.section}/${point.id}`));
  const gone = (kind, address) => `design.json, 'must_keep': the ${kind} '${address}' is gone: put it back, `
    + "or say where it went under 'moved'";
  const asPoint = (address) => `design.json, 'must_keep': the question '${address}' is now a point, not a question`;
  const failures = (kept.sections ?? [])
    .filter((id) => !sections.has(id) && !Object.hasOwn(moved, id)).map((id) => gone('section', id));
  for (const address of kept.questions ?? []) {
    if (questions.has(address)) continue;
    const to = moved[address]?.replace(/^(scan|scroll)\//, '');
    if (points.has(address) || (points.has(to) && !questions.has(to))) failures.push(asPoint(address));
    else if (to === undefined) failures.push(gone('question', address));
  }
  return { looked: (kept.sections?.length ?? 0) + (kept.questions?.length ?? 0), failures };
}

const empty = (value) => value === undefined || (typeof value === 'string' && !value.trim())
  || (typeof value === 'object' && value !== null && !Object.keys(value).length);

/** Every section, question and option as {kind, value, at, where, noun}. */
function* entries(design) {
  for (const { name, section } of sectionsOf(design)) {
    yield { kind: 'section', value: section, at: section.id, where: `${name}, section '${section.id}'`, noun: 'the section' };
  }
  for (const { name, question, at } of questionsOf(design)) {
    const where = `${name}, '${at}'`;
    yield { kind: 'question', value: question, at, where, noun: `the question "${question.question}"` };
    for (const option of question.options) {
      const noun = `the option "${option.label}"`;
      yield { kind: 'option', value: option, at, where, noun };
      if (option.suggested) yield { kind: 'suggested', value: option, at, where, noun };
    }
  }
}

/** A field `require` names that is empty. A required `question` ends with its question mark. */
export function requiredFaults(design) {
  const { except = {}, ...kinds } = design.config.require;
  const used = new Set();
  const failures = [];
  let looked = 0;
  for (const { kind, value, at, where, noun } of entries(design)) {
    for (const field of kinds[kind] ?? []) {
      looked += 1;
      const unasked = field === 'question' && !value.question.trim().endsWith('?');
      if (!empty(value[field]) && !unasked) continue;
      const excused = Object.keys(except).filter((key) => at === key || at.startsWith(`${key}/`));
      excused.forEach((key) => used.add(key));
      if (!excused.length) failures.push(`${where}: ${noun} ${unasked ? 'has no question mark at its end' : `has no '${field}'`}`);
    }
  }
  const stale = Object.keys(except).filter((key) => !used.has(key))
    .map((key) => `design.json, 'require': the exception at '${key}' excuses nothing: remove it`);
  return { looked, failures: [...failures, ...stale] };
}
