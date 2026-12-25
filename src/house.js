// The repository's own `.designs/house.md`: the settings the engine reads from it, each in a fenced block named for it.
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { DesignError } from './config.js';

const fail = (message) => { throw new DesignError(`.designs/house.md: ${message}`); };

/** {designs, source} for the house.md of the `.designs` folder that holds the design, else null. */
function houseOf(folder) {
  for (let at = folder; at !== dirname(at); at = dirname(at)) {
    if (basename(at) !== '.designs') continue;
    const file = join(at, 'house.md');
    return existsSync(file) ? { designs: at, source: readFileSync(file, 'utf8').replaceAll('\r\n', '\n') } : null;
  }
  return null;
}

/** The parsed JSON of the one block ```name, or undefined where there is none. */
function block(house, name) {
  const found = [...(house?.source.matchAll(new RegExp(`^\`\`\`${name}[ \\t]*\\n([\\s\\S]*?)^\`\`\`[ \\t]*$`, 'gm')) ?? [])];
  const opened = house?.source.match(new RegExp(`^\`\`\`${name}[ \\t]*$`, 'gm'))?.length ?? 0;
  if (opened !== found.length) fail(`the block '${name}' is not closed`);
  if (found.length > 1) fail(`there are ${found.length} blocks named '${name}': keep one`);
  if (!found.length) return undefined;
  try {
    return JSON.parse(found[0][1]);
  } catch (error) {
    return fail(`the block '${name}' is not JSON: ${error.message}`);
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

/** {root, guards}: the repository's folder and its guards, `guards` null where house.md has no block. */
export function houseGuards(folder) {
  const house = houseOf(folder);
  const guards = block(house, 'guards');
  if (guards === undefined) return { root: null, guards: null };
  if (!Array.isArray(guards) || !guards.length) fail("the block 'guards' must be a list with a guard in it");
  const fault = guards.map(guardFault).find(Boolean);
  if (fault) fail(fault);
  const twice = guards.find((guard, i) => guards.findIndex((other) => other.name === guard.name) < i);
  if (twice) fail(`two guards are named '${twice.name}'`);
  return { root: dirname(house.designs), guards };
}

/** The places coordinates are printed with, or undefined: the drawing as it is drawn. */
export function houseDecimals(folder) {
  const places = block(houseOf(folder), 'decimals');
  if (places !== undefined && !(Number.isInteger(places) && places >= 1 && places <= 4)) {
    fail("the block 'decimals' is a whole number from 1 to 4");
  }
  return places;
}
