// Nothing that belongs to one organisation may be in the package. Run before a release.
import { readFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ENGINE_ROOT } from '../src/config.js';
import { filesUnder } from './files.js';

const ALLOWED_URL = /^(http:\/\/www\.w3\.org\/2000\/svg|https:\/\/\*\.frame\.claudeusercontent\.com\/_runtime\/|https:\/\/tracker\.example(\/|$))/;
const ALLOWED_KEY = /^(DEMO|SHA|UTF|ISO)-/;
const BINARY = /\.(woff2?|ttf|otf|eot|png|jpe?g|gif|webp|ico|pdf)$/i;
const SKIPPED = ['.git', 'made', 'node_modules'];

const RULES = [
  ['a URL', /https?:\/\/[^\s"'`)<>\\]+/g, (found) => ALLOWED_URL.test(found)],
  ['an email address', /[\w.+-]+@[\w-]+\.[A-Za-z]{2,}/g, () => false],
  ['a tracker key', /\b[A-Z]{2,6}-[0-9]+\b/g, (found) => ALLOWED_KEY.test(found)],
];

export function cleanProblems(root = ENGINE_ROOT) {
  const problems = [];
  for (const path of filesUnder(root)) {
    const name = relative(root, path);
    if (SKIPPED.includes(name.split('/')[0])) continue;
    if (BINARY.test(name)) {
      problems.push(`${name}: a font or image file`);
      continue;
    }
    const text = readFileSync(path, 'utf8');
    for (const [what, pattern, allowed] of RULES) {
      for (const [found] of text.matchAll(pattern)) if (!allowed(found)) problems.push(`${name}: ${what} (${found})`);
    }
    if (name === join('sample', basename(name)) && basename(name) === 'design.json') {
      if (JSON.parse(text).title !== 'Report export') problems.push(`${name}: the sample title is not "Report export"`);
    }
  }
  return problems;
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '')).href) {
  const problems = cleanProblems(process.argv[2] ?? ENGINE_ROOT);
  process.stdout.write(problems.length ? `${problems.join('\n')}\n` : 'clean\n');
  process.exitCode = problems.length ? 1 : 0;
}
