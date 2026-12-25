// What a design asks the checks to be strict about, in design.json: patterns in `ban` and warnings in `fail`.
// Each takes excused exceptions, each with its reason; one that excuses nothing any more fails.
import { Script, createContext } from 'node:vm';

/** The checks of the engine that can warn, which `fail` may name. */
export const CAN_WARN = ['schema', 'parts', 'requirements', 'frames', 'pictures', 'lift', 'points', 'acronyms'];

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const filled = (value) => typeof value === 'string' && value.trim() !== '';
const only = (entry, keys) => isObject(entry) && Object.keys(entry).every((key) => keys.includes(key));
const exceptions = (list, keys) => list === undefined
  || (Array.isArray(list) && list.every((entry) => only(entry, keys) && keys.every((key) => filled(entry[key]))));
const flags = (exact) => (exact ? 'gu' : 'giu');

function patternProblem({ pattern, case: exact }) {
  try {
    if (new RegExp(pattern, flags(exact)).test('')) return `'ban': the pattern '${pattern}' matches the empty string`;
  } catch (error) {
    return `'ban': the pattern '${pattern}' does not compile (${error.message})`;
  }
  return null;
}

function banProblem(entry) {
  if (typeof entry === 'string') return null;
  const shaped = only(entry, ['pattern', 'case', 'why', 'catches', 'except']) && filled(entry.pattern)
    && (entry.catches === undefined || filled(entry.catches))
    && ['undefined', 'boolean'].includes(typeof entry.case) && (entry.why === undefined || filled(entry.why))
    && exceptions(entry.except, ['at', 'text', 'why']);
  if (!shaped) {
    return `'ban' takes words and {"pattern", "case"?, "why"?, "catches"?, "except"?: [{"at", "text", "why"}]}, not ${JSON.stringify(entry)}`;
  }
  return patternProblem(entry);
}

export function banProblems(ban) {
  if (!Array.isArray(ban)) return ["'ban' must be a list"];
  return ban.map(banProblem).filter(Boolean);
}

export function failProblems(fail) {
  if (!Array.isArray(fail)) return ["'fail' must be a list"];
  const named = fail.map((entry) => (typeof entry === 'string' ? entry : entry?.check));
  return fail.flatMap((entry, i) => {
    const shaped = typeof entry === 'string' || (only(entry, ['check', 'except']) && exceptions(entry.except, ['text', 'why']));
    if (!shaped) return [`'fail' takes names and {"check", "except"?: [{"text", "why"}]}, not ${JSON.stringify(entry)}`];
    if (!CAN_WARN.includes(named[i])) return [`'fail': no warning is named '${named[i]}'; the names are ${CAN_WARN.join(', ')}`];
    return named.indexOf(named[i]) < i ? [`'fail' names '${named[i]}' twice`] : [];
  });
}

const LIMIT_MS = 2000;                                          // for one pattern over every string of a design
const SEARCH = new Script(`for (at = 0; at < texts.length; at += 1) {
  found.push([...texts[at].matchAll(new RegExp(pattern, flags))].map((match) => [match.index, match[0]]));
}`);

/**
 * The matches in each of `texts`, as {found}, or {stuck}: the index of the text the pattern did not finish. A slow
 * pattern cannot be stopped from outside its own thread, so it runs where a time limit holds.
 */
function search(pattern, flags, texts) {
  const box = createContext({ pattern, flags, texts, found: [], at: 0 });
  try {
    SEARCH.runInContext(box, { timeout: LIMIT_MS });
  } catch (error) {
    if (error.code !== 'ERR_SCRIPT_EXECUTION_TIMEOUT') throw error;
    return { stuck: box.at };
  }
  return { found: box.found };
}

/** Whether one of the places of `text` in `string` holds all of the match. */
function holds(string, text, from, to) {
  for (let at = string.indexOf(text); at >= 0; at = string.indexOf(text, at + 1)) {
    if (at <= from && to <= at + text.length) return true;
  }
  return false;
}

/** An exception is for a section or one point of it (`section/point`), or for a file outside the sections. */
const covers = (except, at) => except.at === at || at.startsWith(`${except.at}/`);

/** Failures of the patterns over `strings`, each {text, where, at}. */
export function patternFailures(rules, strings) {
  return rules.filter((rule) => typeof rule !== 'string').flatMap(({ pattern, case: exact, why, catches, except = [] }) => {
    const { found, stuck } = search(pattern, flags(exact), strings.map((string) => string.text));
    if (!found) {
      const { where, text } = strings[stuck];
      return [`design.json: 'ban': the pattern '${pattern}' did not finish in ${LIMIT_MS / 1000} s at ${where}: "${text}": `
        + 'write one with no repeat inside a repeat'];
    }
    if (found.some((matches) => matches.some(([, match]) => !match))) {
      return [`design.json: 'ban': the pattern '${pattern}' matches no letters: write one that matches the words to ban`];
    }
    const used = new Set();
    const reason = why ? ` (${why})` : '';
    const failures = strings.flatMap(({ text, where, at }, i) => found[i]
      .filter(([from, match]) => {
        const excusing = except.filter((entry) => covers(entry, at) && holds(text, entry.text, from, from + match.length));
        excusing.forEach((entry) => used.add(entry));
        return !excusing.length;
      })
      .map(([, match]) => `${where}: '${match}' in "${text}"${reason}`));
    const stale = except.filter((entry) => !used.has(entry))
      .map((entry) => `design.json: the exception at '${entry.at}' for "${entry.text}" excuses nothing of '${pattern}': correct its 'at' or 'text', or remove it`);
    const missed = catches !== undefined && !search(pattern, flags(exact), [catches]).found?.[0].length
      ? [`design.json: the pattern '${pattern}' does not catch its example "${catches}"`] : [];
    return [...new Set(failures), ...stale, ...missed];
  });
}

function statusWith(result, failures, warnings) {
  if (failures.length || result.status === 'fail') return 'fail';
  return warnings.length ? 'warn' : 'pass';
}

/** The results with the warnings `fail` names made failures, apart from those excused. */
export function strictly(results, fail = []) {
  const rules = new Map(fail.map((entry) => (typeof entry === 'string' ? [entry, []] : [entry.check, entry.except ?? []])));
  return results.map((result) => {
    const except = rules.get(result.name);
    if (!except || result.status === 'not run') return result;
    const used = new Set();
    const failures = [...result.failures];
    const warnings = [];
    for (const warning of result.warnings) {
      const excusing = except.filter((entry) => warning.includes(entry.text));
      excusing.forEach((entry) => used.add(entry));
      if (excusing.length) warnings.push(`${warning} (excused: ${excusing[0].why})`);
      else failures.push(warning);
    }
    failures.push(...except.filter((entry) => !used.has(entry))
      .map((entry) => `design.json: the exception for "${entry.text}" excuses no warning of '${result.name}': correct its 'text', or remove it`));
    return { ...result, status: statusWith(result, failures, warnings), failures, warnings };
  });
}
