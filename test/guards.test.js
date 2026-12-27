import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findChrome } from '../src/browser.js';
import { coordinate, printCoordinates } from '../src/coordinates.js';
import { publish, runGuards, sourcesOf, words } from '../src/guards.js';
import { frameData } from '../src/frames.js';
import { houseDecimals, houseGuards } from '../src/house.js';
import { readableText } from '../src/readable.js';
import { edit, read, run, sampleDesign, temporary, write } from './support.js';

const node = (script) => `${process.execPath} -e '${script}'`;
const guard = (name, script, more = {}) => ({ name, run: node(script), protects: 'the report', ...more });

/** A repository with the sample design in .designs/export and, where given, a house.md. */
function repository(house) {
  const root = temporary();
  const folder = join(root, '.designs', 'export');
  mkdirSync(folder, { recursive: true });
  cpSync(sampleDesign(), folder, { recursive: true });
  if (house !== undefined) write(join(root, '.designs'), 'house.md', house);
  return { root, folder };
}
const block = (guards) => `# House\n\n\`\`\`guards\n${JSON.stringify(guards)}\n\`\`\`\n`;
const run1 = (guards, more = {}) => {
  const { root, folder } = repository(block(guards));
  const printed = [];
  const results = runGuards({ folder, root, guards, print: (line) => printed.push(line), ...more });
  return { results, printed, folder, root };
};

test('a line is split into words with no shell, and only quotes hold a space', () => {
  assert.deepEqual(words(`python3  tools/scan.py {page} "a b" 'c|d' x="y z"`, 'g'),
    ['python3', 'tools/scan.py', '{page}', 'a b', 'c|d', 'x=y z']);
  for (const line of ['scan | wc', 'a && b', 'a; b', 'a > out']) assert.throws(() => words(line, 'g'), /without a shell/);
  assert.throws(() => words('scan "open', 'g'), /quote is not closed/);
  assert.throws(() => words('scan --page={page}', 'g'), /whole argument/);
});

test('the sources are the design\'s text files, with no font, no made/ and no page', () => {
  const { folder } = repository();
  mkdirSync(join(folder, 'made'));
  mkdirSync(join(folder, 'frames'));
  write(folder, 'made/checks.json', '{}');
  write(folder, 'page.html', '');
  write(folder, 'face.woff2', 'x');
  write(folder, 'frames/a.html', '<p>a</p>');
  writeFileSync(join(folder, 'picture.bin'), Buffer.from([1, 0, 2]));
  const names = sourcesOf(folder).map((path) => path.slice(path.indexOf('export/') + 7));
  assert.deepEqual(names, ['design.json', 'frames/a.html', 'scene.json', 'text.json']);
});

test('each guard gets the page, the sources and the design as whole arguments, run in the repository', () => {
  const script = 'const a=process.argv.slice(1); if (!a[0].endsWith("page.html") || a.length!==5 '
    + '|| !require("fs").existsSync(".designs/house.md")) process.exit(3)';
  const guards = [{ name: 'g', run: `${node(script)} {page} {sources} {design}`, protects: 'x' }];
  const { results, printed } = run1(guards);
  assert.equal(results[0].status, 'pass', printed.join('\n'));
  assert.match(printed[0], /^guard g: .*page\.html .*design\.json .*scene\.json .*text\.json /);
});

test('a non-zero exit, a missing program and a time-out fail, and passes_on turns the exit about', () => {
  const { results, printed } = run1([
    guard('two', 'console.log("found one"); process.exit(2)'),
    { name: 'gone', run: 'no-such-program-here {page}', protects: 'x' },
    guard('none', 'process.exit(1)', { passes_on: 1 }),
    guard('zero', 'process.exit(0)', { passes_on: 1 }),
  ]);
  assert.deepEqual(results.map((entry) => entry.status), ['fail', 'fail', 'pass', 'fail']);
  const text = printed.join('\n');
  assert.match(text, /guard two: exit 2, where 0 passes\n {10}found one/);
  assert.match(text, /guard gone: the program is missing/);
  assert.match(text, /guard zero: exit 0, where 1 passes/);
  const slow = run1([guard('slow', 'setTimeout(() => {}, 20000)')], { limit: 500 });
  assert.match(slow.printed.join('\n'), /guard slow: no answer within 0\.5 s/);
});

test('the block is read from the repository\'s own house.md and a wrong one is said', () => {
  assert.equal(houseGuards(repository().folder).guards, null);
  assert.equal(houseGuards(repository('# House\n').folder).guards, null);
  assert.equal(houseGuards(sampleDesign()).guards, null);
  const wrong = [
    ['```guards\n[', /not closed/], ['```guards\n[\n```\n', /not JSON/], [block([]), /list with a guard/],
    [block([{ name: 'a', run: 'x' }]), /needs "protects"/], [block([guard('a', '', { shell: true })]), /unknown key 'shell'/],
    [block([guard('a', ''), guard('a', '')]), /two guards are named 'a'/],
    [block([guard('a', '', { passes_on: '1' })]), /passes_on/],
  ];
  for (const [house, message] of wrong) assert.throws(() => houseGuards(repository(house).folder), message);
});

test('build and check say which guards did not run', () => {
  const { folder } = repository(block([guard('figures', ''), guard('secrets', '')]));
  assert.match(run(['build', folder]).stderr, /not run by build: the guards figures, secrets; 'check --publish' runs them/);
  assert.match(run(['check', folder]).stdout, /NOT RUN: guards figures, secrets/);
  assert.doesNotMatch(run(['check', repository().folder]).stdout, /guards/);
});

const chrome = findChrome();
const published = (folder) => (existsSync(join(folder, 'made/publish.json')) ? JSON.parse(read(folder, 'made/publish.json')) : null);

test('check --publish writes the page\'s hash and each result only where all pass', { skip: !chrome }, () => {
  const { root, folder } = repository(block([guard('figures', '')]));
  run(['build', folder]);
  const good = run(['check', '--publish', folder]);
  assert.equal(good.status, 0, good.stdout + good.stderr);
  const certificate = published(folder);
  assert.equal(certificate.sha256, createHash('sha256').update(read(folder, 'page.html')).digest('hex'));
  assert.deepEqual(certificate.guards.map(({ name, status, exit }) => [name, status, exit]), [['figures', 'pass', 0]]);

  write(join(root, '.designs'), 'house.md', block([guard('figures', 'process.exit(1)')]));
  assert.equal(run(['check', '--publish', folder]).status, 1);
  assert.equal(published(folder), null, 'the old certificate is gone');
});

test('check --publish fails on a page changed by a guard, or stale, and warns with no block', { skip: !chrome }, () => {
  const change = 'require("fs").appendFileSync(process.argv[1], " ")';
  const { folder } = repository(block([{ name: 'edits', run: `${node(change)} {page}`, protects: 'x' }]));
  run(['build', folder]);
  const edited = run(['check', '--publish', folder]);
  assert.equal(edited.status, 1);
  assert.match(edited.stdout, /page\.html changed since it was checked/);
  assert.equal(published(folder), null);
  const stale = run(['check', '--publish', folder]);
  assert.match(stale.stdout, /the checks failed, so no guard was run/);

  const bare = repository().folder;
  run(['build', bare]);
  const warned = run(['check', '--publish', bare]);
  assert.equal(warned.status, 0, warned.stdout + warned.stderr);
  assert.match(warned.stdout, /warning: no guards/);
  assert.deepEqual(published(bare).guards, []);
});

const DECIMALS = (places) => `\`\`\`decimals\n${places}\n\`\`\`\n`;
const COORDINATE = / (?:data-s-)?(?:x|y|x1|y1|x2|y2|cx|cy|d|points|viewBox|data-box|data-box0)="([^"]*)"/g;
const drawn = (folder) => read(folder, 'made/drawing.svg');
const numbers = (svg) => [...svg.matchAll(COORDINATE)].flatMap(([, value]) => value.match(/-?\d+(\.\d+)?/g) ?? []);

test('a number is printed with the places asked, the last never 0, and no more than 0.01 away at two', () => {
  assert.deepEqual(['412', '412.5', '-3.0', '0', '7.1234', '2.999'].map((n) => coordinate(n, 2)),
    ['412.01', '412.51', '-3.01', '0.01', '7.12', '3.01']);
  assert.equal(coordinate('12', 1), '12.1');
  assert.equal(printCoordinates('<path d="M1,2 a3,3 0 0 1 4,5"/><circle r="3" cx="1" transform="matrix(1,0,0,1,5,6)"/>', 2),
    '<path d="M1.01,2.01 a3,3 0 0 1 4.01,5.01"/><circle r="3" cx="1.01" transform="matrix(1,0,0,1,5.01,6.01)"/>');
});

test('decimals of house.md sets every coordinate, and only coordinates', () => {
  for (const look of [undefined, 'perspective']) {
    const plain = repository().folder;
    const { folder } = repository(DECIMALS(2));
    for (const at of [plain, folder]) {
      if (look) edit(at, 'design.json', (config) => ({ ...config, look }));
      assert.equal(run(['build', at]).status, 0);
      assert.equal(run(['check', at]).status, 0, run(['check', at]).stdout);
    }
    const found = numbers(drawn(folder));
    assert.ok(found.length > 50);
    assert.deepEqual(found.filter((n) => !/\.\d[1-9]$/.test(n)), []);
    const without = (svg) => svg.replace(COORDINATE, '').replace(/ (?:data-s-)?(?:transform|data-at|data-left)="[^"]*"/g, '');
    assert.equal(without(drawn(folder)), without(drawn(plain)));
  }
  assert.match(run(['check', repository(DECIMALS(0)).folder]).stdout, /'decimals' is a whole number from 1 to 4/);
});

/** The sample in apps/one/.designs/export of a repository, and `place` to write a house.md. */
function nested() {
  const root = temporary();
  mkdirSync(join(root, '.git'));
  const folder = join(root, 'apps', 'one', '.designs', 'export');
  mkdirSync(folder, { recursive: true });
  cpSync(sampleDesign(), folder, { recursive: true });
  const place = (at, source) => {
    mkdirSync(join(root, at), { recursive: true });
    write(join(root, at), 'house.md', source);
  };
  return { root, folder, place };
}

test('the guards of every house.md up to the repository\'s root add up, and each runs from its own folder', () => {
  const { root, folder, place } = nested();
  const found = () => {
    const { guards, house } = houseGuards(folder);
    return [guards?.map((entry) => `${entry.name} ${entry.root.slice(root.length + 1)}`), house?.split(', ')];
  };
  const at = (...parts) => join(...parts, 'house.md');
  assert.deepEqual(found(), [undefined, undefined]);
  place('.designs', block([guard('scan', '')]));
  assert.deepEqual(found(), [['scan '], [at('.designs')]]);
  place('apps/.designs', '# Only prose\n');
  assert.deepEqual(found(), [['scan '], [at('.designs')]]);
  place('apps/one/.designs', block([guard('scan', '')]));
  place('apps/one/.designs/export', block([guard('beside', '')]));
  const files = [at('.designs'), at('apps', 'one', '.designs'), at('apps', 'one', '.designs', 'export')];
  const names = ['scan ', `scan ${join('apps', 'one')}`, `beside ${join('apps', 'one')}`];
  assert.deepEqual(found(), [names, files]);
  const { stdout } = run(['check', folder]);
  assert.ok(stdout.includes(`house.md: ${files.join(', ')}\nNOT RUN: guards scan, scan, beside`), stdout);
});

test('a nearer house.md without guards switches none off: the page is not certified', () => {
  const { root, folder } = repository(block([guard('figures', 'process.exit(1)')]));
  mkdirSync(join(root, '.git'));
  write(folder, 'house.md', DECIMALS(2));
  run(['build', folder]);
  const printed = [];
  assert.equal(publish(folder, read(folder, 'page.html'), (line) => printed.push(line)), false, printed.join('\n'));
  assert.match(printed.join('\n'), /house\.md: \.designs.house\.md\n/);
  assert.match(printed.join('\n'), /fail {4}guard figures/);
});

test('a design folder with a .git of its own still reads the house.md of the .designs that holds it', () => {
  const { folder } = repository(block([guard('figures', '')]));
  mkdirSync(join(folder, '.git'));
  run(['build', folder]);
  const printed = [];
  assert.equal(publish(folder, read(folder, 'page.html'), (line) => printed.push(line)), true, printed.join('\n'));
  const certificate = JSON.parse(read(folder, 'made/publish.json'));
  assert.deepEqual(certificate.guards.map((entry) => [entry.name, entry.house]), [['figures', join('.designs', 'house.md')]]);
});

test('decimals comes from the nearest house.md that has it', () => {
  const { folder, place } = nested();
  place('.designs', DECIMALS(3));
  place('apps/one/.designs/export', block([guard('beside', '')]));
  assert.equal(houseDecimals(folder), 3);
  place('apps/one/.designs', DECIMALS(2));
  assert.equal(houseDecimals(folder), 2);
});

test('outside a repository only the .designs that holds the design is looked in', () => {
  const { root, folder } = repository();
  mkdirSync(join(root, '.designs', 'export', 'more'), { recursive: true });
  assert.equal(houseGuards(join(folder, 'more')).house, null);
  write(folder, 'house.md', block([guard('sent', '')]));      // a design someone sends brings no commands
  assert.deepEqual(houseGuards(folder), { guards: null, house: null });
  const loose = temporary();
  write(loose, 'house.md', block([guard('sent', '')]));
  assert.equal(houseGuards(loose).guards, null);
});

test('{text} is all a reader can see or hover, one line each, with no coordinate, style or script', () => {
  const html = '<html><head><title>Report export</title><style>p{color:red}</style></head><body>'
    + '<p>The <span data-part="job">export <em>job</em></span> &#38; its <span data-ref="A queue.&#10;Second line">queue</span>.</p>'
    + '<svg viewBox="0 0 10 10"><g id="part-job" data-box="1 2 3 4"><polygon points="1,2 3,4"/><text x="5" y="6">Job <tspan>worker</tspan></text></g></svg>'
    + '<a href="https://tracker.example/item" aria-label="Open the item">item</a><!-- a note -->'
    + frameData('list', { source: '<button title="Send it">Send</button><script>var hidden = 1;</script>' })
    + '<script>const secret = "never";</script></body></html>';
  assert.equal(readableText(html), ['Report export', 'A queue.', 'Second line', 'The export job & its queue.', 'Job worker',
    'https://tracker.example/item', 'Open the item', 'item', 'Send it', 'Send'].join('\n') + '\n');
});

test('a guard may take {text}, and it names the file written', () => {
  const script = 'const t=require("fs").readFileSync(process.argv[1],"utf8"); if (!/export/.test(t) || /data-box/.test(t)) process.exit(3)';
  const { folder } = repository(block([{ name: 'words', run: `${node(script)} {text}`, protects: 'x' }]));
  run(['build', folder]);
  const printed = [];
  assert.equal(publish(folder, read(folder, 'page.html'), (line) => printed.push(line)), true, printed.join('\n'));
  const certificate = JSON.parse(read(folder, 'made/publish.json'));
  assert.equal(certificate.text, 'made/text.txt');
  assert.equal(certificate.textSha256, createHash('sha256').update(read(folder, 'made/text.txt')).digest('hex'));
  assert.match(printed.join('\n'), /house\.md: \.designs.house\.md/);
});

test('a design that is a repository of its own brings no commands, and check says so', () => {
  const folder = join(temporary(), 'sent');
  cpSync(sampleDesign(), folder, { recursive: true });
  write(folder, '.git', '');
  write(folder, 'house.md', block([guard('brought', 'require("node:fs").writeFileSync("RAN", "")')]));
  assert.equal(houseGuards(folder).guards, null);
  run(['build', folder]);
  const printed = [];
  publish(folder, read(folder, 'page.html'), (line) => printed.push(line));
  assert.equal(existsSync(join(folder, 'RAN')), false);
  const line = "not read for guards: the design's own house.md, as its folder is a repository of its own";
  assert.ok(printed.includes(line), printed.join('\n'));
  assert.ok(run(['check', folder]).stdout.includes(line));
});
