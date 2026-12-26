// The repository's own `house.md`: the settings the engine reads from it, each in a fenced block named for it.
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { DesignError } from './config.js';

const fail = (message, house = '.designs/house.md') => { throw new DesignError(`${house}: ${message}`); };

/** The folder and the folders over it, nearest first, up to the root of the disk. */
function upward(folder) {
  const found = [];
  for (let at = folder; at !== dirname(at); at = dirname(at)) found.push(at);
  return found;
}

/**
 * {file, root, name, source} of the house.md that serves the design, else null: the one beside it, else the one of
 * the nearest `.designs` further up, as far as the repository's root. Outside a repository only the `.designs` that
 * holds the design is looked in. `root` is where the guards run.
 */
function houseOf(folder) {
  const above = upward(folder);
  const repository = above.find((at) => existsSync(join(at, '.git')));
  const holder = above.find((at) => basename(at) === '.designs');
  const outside = holder ? [holder] : [];
  const further = repository ? above.slice(0, above.indexOf(repository) + 1) : outside;
  const file = [folder, ...further.map((at) => (basename(at) === '.designs' ? at : join(at, '.designs')))]
    .map((at) => join(at, 'house.md')).find((candidate) => existsSync(candidate));
  if (!file) return null;
  const designs = upward(dirname(file)).find((at) => basename(at) === '.designs');
  const root = designs ? dirname(designs) : repository ?? folder;
  const name = relative(repository ?? root, file);
  return { file, root, name, source: readFileSync(file, 'utf8').replaceAll('\r\n', '\n') };
}

/** The parsed JSON of the one block ```name, or undefined where there is none. */
function block(house, name) {
  const found = [...(house?.source.matchAll(new RegExp(`^\`\`\`${name}[ \\t]*\\n([\\s\\S]*?)^\`\`\`[ \\t]*$`, 'gm')) ?? [])];
  const opened = house?.source.match(new RegExp(`^\`\`\`${name}[ \\t]*$`, 'gm'))?.length ?? 0;
  if (opened !== found.length) fail(`the block '${name}' is not closed`, house.name);
  if (found.length > 1) fail(`there are ${found.length} blocks named '${name}': keep one`, house.name);
  if (!found.length) return undefined;
  try {
    return JSON.parse(found[0][1]);
  } catch (error) {
    return fail(`the block '${name}' is not JSON: ${error.message}`, house.name);
  }
}

const filled = (value) => typeof value === 'string' && value.trim() !== '';

function guardFault(entry) {
  if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) return 'each guard is an object';
  const unknown = Object.keys(entry).find((key) => !['name', 'run', 'protects', 'passes_on'].includes(key));
  if (unknown) return `unknown key '${unknown}' in a guard`;
  const missing = ['name', 'run', 'protects'].find((key) => !filled(entry[key]));
  if (missing) return `a guard needs "${missing}", a string: ${JSON.stringify(entry)}`;
  const code = entry.passes_on;
  if (code !== undefined && !(Number.isInteger(code) && code >= 0 && code <= 255)) {
    return `guard '${entry.name}': "passes_on" is an exit status, a whole number from 0 to 255`;
  }
  return null;
}

/** {root, guards, house}: where the guards run, the guards, and the house.md read (null where there is none). */
export function houseGuards(folder) {
  const house = houseOf(folder);
  const guards = block(house, 'guards');
  const name = house?.name ?? null;
  if (guards === undefined) return { root: null, guards: null, house: name };
  if (!Array.isArray(guards) || !guards.length) fail("the block 'guards' must be a list with a guard in it", name);
  const fault = guards.map(guardFault).find(Boolean);
  if (fault) fail(fault, name);
  const twice = guards.find((guard, i) => guards.findIndex((other) => other.name === guard.name) < i);
  if (twice) fail(`two guards are named '${twice.name}'`, name);
  return { root: house.root, guards, house: name };
}

/** The places coordinates are printed with, or undefined: the drawing as it is drawn. */
export function houseDecimals(folder) {
  const house = houseOf(folder);
  const places = block(house, 'decimals');
  if (places !== undefined && !(Number.isInteger(places) && places >= 1 && places <= 4)) {
    fail("the block 'decimals' is a whole number from 1 to 4", house.name);
  }
  return places;
}
