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
 * Each house.md that serves the design, {file, root, name, source}, nearest first: the one beside it, then one of
 * each `.designs` further up, as far as the repository's root, and always that of the `.designs` that holds the
 * design. Outside a repository only the last is read, so that a loose folder brings no commands of its own.
 * `root` is where that file's guards run.
 */
function housesOf(folder) {
  const above = upward(folder);
  const repository = above.find((at) => existsSync(join(at, '.git')));
  const holder = above.find((at) => basename(at) === '.designs');
  const inside = repository ? above.slice(0, above.indexOf(repository) + 1) : [];
  const searched = repository
    ? [folder, ...inside.map((at) => (basename(at) === '.designs' ? at : join(at, '.designs')))] : [];
  if (holder) searched.push(holder);                        // already there, unless the design has a .git of its own
  const top = [repository, holder && dirname(holder)].filter(Boolean).sort((a, b) => a.length - b.length)[0];
  return [...new Set(searched)].map((at) => join(at, 'house.md')).filter((file) => existsSync(file)).map((file) => {
    const designs = upward(dirname(file)).find((at) => basename(at) === '.designs');
    const root = designs ? dirname(designs) : repository ?? folder;
    // A design that is a repository of its own was brought here whole: what is in it brings no commands.
    const brought = repository === folder && !relative(folder, file).startsWith('..');
    return { file, root, brought, name: relative(top ?? folder, file), source: readFileSync(file, 'utf8').replaceAll('\r\n', '\n') };
  });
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

/** The guards of one house.md, each with where it runs and the file that names it. */
function guardsOf(house) {
  const guards = block(house, 'guards');
  if (guards === undefined) return [];
  if (!Array.isArray(guards) || !guards.length) fail("the block 'guards' must be a list with a guard in it", house.name);
  const fault = guards.map(guardFault).find(Boolean);
  if (fault) fail(fault, house.name);
  const twice = guards.find((guard, i) => guards.findIndex((other) => other.name === guard.name) < i);
  if (twice) fail(`two guards are named '${twice.name}'`, house.name);
  return guards.map((guard) => ({ ...guard, root: house.root, house: house.name }));
}

/**
 * {guards, house}: the guards of every house.md that serves the design, the farthest file's first, so that a nearer
 * file adds and takes none away. `house` names the files that gave one, else the nearest read; both are null where
 * there is none. `passed` is the line that says which files are not read for guards, else null.
 */
export function houseGuards(folder) {
  const all = housesOf(folder);
  const houses = all.filter((house) => !house.brought);
  const own = all.filter((house) => house.brought).map((house) => relative(folder, house.file)).join(', ');
  const passed = own ? `not read for guards: the design's own ${own}, as its folder is a repository of its own` : null;
  const guards = houses.toReversed().flatMap(guardsOf);
  const house = [...new Set(guards.map((guard) => guard.house))].join(', ') || (houses[0]?.name ?? null);
  return { guards: guards.length ? guards : null, house, ...(passed && { passed }) };
}

/** The places coordinates are printed with, from the nearest house.md that says, or undefined: as drawn. */
export function houseDecimals(folder) {
  for (const house of housesOf(folder)) {
    const places = block(house, 'decimals');
    if (places === undefined) continue;
    if (!(Number.isInteger(places) && places >= 1 && places <= 4)) {
      fail("the block 'decimals' is a whole number from 1 to 4", house.name);
    }
    return places;
  }
  return undefined;
}
