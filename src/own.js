// A design's own checks: ES modules inside its folder, named in design.json. They are programs, run by `check` alone.
import { existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { inside } from './config.js';

const isFinding = (found) => typeof found?.where === 'string' && typeof found.says === 'string';

async function findings(path, given) {
  if (!existsSync(path)) throw new Error('not in the design folder');
  const { default: check } = await import(pathToFileURL(path).href);
  if (typeof check !== 'function') throw new Error('has no default export that is a function');
  const { looked, findings: found } = (await check(given)) ?? {};
  if (!Array.isArray(found)) throw new Error('returned no {looked, findings} with a list of findings');
  if (!found.every(isFinding)) throw new Error('returned a finding without a "where" and a "says" string');
  // A check that looked at nothing, over a renamed key or an empty list, must not read as a pass.
  if (!Number.isInteger(looked) || looked < 1) throw new Error(`looked at nothing: "looked" is ${looked}`);
  return { looked, noun: 'looked at', failures: found.map(({ where, says }) => `${where}: ${says}`) };
}

/**
 * One result for each module, in the order design.json names them. `given` is {folder, design, page};
 * without a page there is nothing to look at, and the engine's own checks have already failed.
 */
export async function ownChecks(names, given) {
  const results = [];
  for (const name of names) {
    const result = { name, status: 'not run', failures: [], warnings: [] };
    if (given.page) {
      try {
        Object.assign(result, await findings(inside(given.folder, name), given));
      } catch (error) {
        result.failures = [`${name}: ${error?.message ?? error}`];
      }
      result.status = result.failures.length ? 'fail' : 'pass';
    }
    results.push(result);
  }
  return results;
}
