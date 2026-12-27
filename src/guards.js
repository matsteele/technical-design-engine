// The repository's own commands, run on the checked page by `check --publish`. No shell: the line is split into words.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DesignError, VERSION, inside } from './config.js';
import { houseGuards } from './house.js';
import { writeInside } from './page.js';
import { readableText } from './readable.js';

export const LIMIT = 60_000;
const CERTIFICATE = 'made/publish.json';
const FONTS = /\.(woff2?|ttf|otf|eot)$/i;
const PLACEHOLDERS = ['{page}', '{text}', '{sources}', '{design}'];
const TEXT = 'made/text.txt';
const SHELL = /[|&;<>]/;
const SHOWN = 20;

/** The words of a guard's line. Quotes hold spaces; what only a shell would act on is an error. */
export function words(line, name) {
  const fail = (message) => { throw new DesignError(`house.md: guard '${name}': ${message}`); };
  const found = [];
  const token = /\s*(?:'([^']*)'|"([^"]*)"|([^\s'"]+))/y;
  let word = null;
  while (token.lastIndex < line.length) {
    const from = token.lastIndex;
    const match = token.exec(line);
    if (!match) {
      if (!line.slice(from).trim()) break;
      fail('a quote is not closed');
    }
    const [all, single, double, bare] = match;
    if (bare !== undefined && SHELL.test(bare)) {
      fail(`'${bare}': guards run without a shell, so no pipe, && or redirect. Put them in a script and name it`);
    }
    if (word !== null && /^\s/.test(all)) {
      found.push(word);
      word = null;
    }
    word = (word ?? '') + (single ?? double ?? bare);
  }
  if (word !== null) found.push(word);
  const partial = found.find((w) => !PLACEHOLDERS.includes(w) && PLACEHOLDERS.some((p) => w.includes(p)));
  if (partial) fail(`'${partial}': {page}, {text}, {sources} and {design} each stand as a whole argument`);
  return found;
}

/** Every text file of the design folder: not the page, not made/, no font and nothing with a zero byte. */
export function sourcesOf(folder) {
  const seen = new Set();
  const walk = (at) => {
    const real = realpathSync(inside(folder, at || '.'));
    if (seen.has(real)) return [];
    seen.add(real);
    return readdirSync(real).sort().flatMap((entry) => {
      const name = at ? `${at}/${entry}` : entry;
      if (name === 'made' || name === 'page.html' || FONTS.test(entry)) return [];
      const path = inside(folder, name);
      if (statSync(path).isDirectory()) return walk(name);
      return readFileSync(path).includes(0) ? [] : [path];
    });
  };
  return walk('');
}

const shown = (word) => (/^[^\s'"]+$/.test(word) ? word : JSON.stringify(word));

const tail = ({ stdout, stderr }) => `${stdout ?? ''}${stderr ?? ''}`.split('\n').filter((line) => line.trim()).slice(-SHOWN);

/** Why a run is not a pass, or null. */
function fault(ran, { passes_on: passes = 0 }, limit) {
  if (ran.error?.code === 'ENOENT') return 'the program is missing';
  if (ran.error?.code === 'ETIMEDOUT') return `no answer within ${limit / 1000} s`;
  if (ran.error) return `could not run: ${ran.error.message}`;
  if (ran.signal) return `stopped by ${ran.signal}`;
  return ran.status === passes ? null : `exit ${ran.status}, where ${passes} passes`;
}

/** Run each guard from the folder of its house.md, or `root`, printing its command first. Returns one result for each. */
export function runGuards({ folder, root, guards, limit = LIMIT, print }) {
  const given = { '{page}': [join(folder, 'page.html')], '{text}': [join(folder, TEXT)], '{design}': [folder] };
  // Every line is read before any runs, so that a wrong one stops the run before it starts.
  const lines = guards.map((guard) => words(guard.run, guard.name));
  return guards.map((guard, i) => {
    const command = lines[i].flatMap((word) => (word === '{sources}' ? sourcesOf(folder) : given[word] ?? [word]));
    const [program, ...args] = command;
    print(`guard ${guard.name}: ${command.map(shown).join(' ')}`);
    const ran = spawnSync(program, args, {
      cwd: guard.root ?? root, encoding: 'utf8', timeout: limit, killSignal: 'SIGKILL', maxBuffer: 16 * 1024 * 1024,
    });
    const why = fault(ran, guard, limit);
    print(`${(why ? 'fail' : 'pass').padEnd(8)}guard ${guard.name}${why ? `: ${why}` : ''}`);
    if (why) for (const line of tail(ran)) print(`          ${line}`);
    return {
      name: guard.name, ...(guard.house && { house: guard.house }), protects: guard.protects, command,
      exit: ran.status ?? null, status: why ? 'fail' : 'pass',
    };
  });
}

/** An old certificate must not outlive the run that replaces it. */
export function withdraw(folder) {
  if (existsSync(join(folder, 'design.json'))) rmSync(inside(folder, CERTIFICATE), { force: true });
}

const hash = (content) => createHash('sha256').update(content).digest('hex');

const unchanged = (folder, name, content) => {
  const path = inside(folder, name);
  return existsSync(path) && readFileSync(path, 'utf8') === content;
};

/** The guards on the page just checked, `html`; made/publish.json where all pass. Returns whether it was written. */
export function publish(folder, html, print) {
  const { guards, house, passed } = houseGuards(folder);
  if (house) print(`house.md: ${house}`);
  if (passed) print(passed);
  if (!guards) print(`warning: no guards: ${house ?? '.designs/house.md'} has no guards block, so nothing of this repository's own ran`);
  const wantsText = guards?.some((guard) => words(guard.run, guard.name).includes('{text}'));
  const text = wantsText ? readableText(html) : null;
  if (wantsText) writeInside(folder, TEXT, text);
  const results = guards ? runGuards({ folder, guards, print }) : [];
  const changed = [['page.html', html], ...(wantsText ? [[TEXT, text]] : [])]
    .filter(([name, content]) => !unchanged(folder, name, content)).map(([name]) => name);
  for (const name of changed) print(`fail    ${name} changed since it was checked`);
  if (changed.length || results.some((entry) => entry.status === 'fail')) {
    print(`not certified: no ${CERTIFICATE}`);
    return false;
  }
  const certificate = {
    engine: VERSION, page: 'page.html', sha256: hash(html),
    ...(wantsText ? { text: TEXT, textSha256: hash(text) } : {}), guards: results,
  };
  writeInside(folder, CERTIFICATE, `${JSON.stringify(certificate, null, 2)}\n`);
  print(`certified: ${CERTIFICATE} holds the hash of page.html${wantsText ? ` and of ${TEXT}` : ''}`);
  return true;
}
