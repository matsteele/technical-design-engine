import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edit, read, run, sampleDesign, write } from './support.js';

/** The sample checked with `config` added to design.json and `points` to its third section. */
function checked(config, points = []) {
  const folder = sampleDesign();
  edit(folder, 'design.json', (data) => ({ ...data, ...config }));
  edit(folder, 'text.json', (text) => { text.sections[2].body.push(...points); });
  const built = run(['build', folder]);
  const result = run(['check', folder]);
  const found = built.status ? {} : Object.fromEntries(JSON.parse(read(folder, 'made/checks.json')).results
    .map((entry) => [entry.name, entry]));
  return { ...result, found };
}
const words = (ban, points) => checked({ ban }, points).found.words;
const POINT = { id: 'p-x', text: 'Version v12 of the [job](#data) ran.', sub: ['It ran v13 too.'] };
const rule = { pattern: '\\bv\\d+\\b', why: 'no version numbers' };

test('a pattern is read over the whole string, in either case unless it says so', () => {
  const found = words([rule], [POINT]);
  assert.equal(found.status, 'fail');
  assert.equal(found.failures.length, 2);
  assert.match(found.failures[0], /section 'process': 'v12' in "Version v12 of the job ran\." \(no version numbers\)/);
  assert.equal(words([{ pattern: 'THE JOB RAN' }], [POINT]).status, 'fail');
  assert.equal(words([{ pattern: 'THE JOB RAN', case: true }], [POINT]).status, 'pass');
});

const excused = (at, text) => ({ at, text, why: 'the name of the release' });

test('an exception excuses a match inside its text, in its section or point', () => {
  const except = [excused('process/p-x', 'v12'), excused('process', 'ran v13')];
  assert.equal(words([{ ...rule, except }], [POINT]).status, 'pass');
  assert.equal(words([{ ...rule, except: except.slice(0, 1) }], [POINT]).status, 'fail');
});

test('an exception that excuses nothing fails', () => {
  for (const stale of [excused('data', 'v12'), excused('process/p-x', 'v99'), excused('process/p-y', 'v12')]) {
    const found = words([{ ...rule, except: [excused('process', 'v12'), excused('process', 'v13'), stale] }], [POINT]);
    assert.equal(found.failures.length, 1, JSON.stringify(stale));
    assert.match(found.failures[0], /excuses nothing of .*: correct its 'at' or 'text', or remove it$/);
  }
});

test('a pattern or an entry that cannot be used is an error that names it', () => {
  const bad = [
    [{ pattern: '(' }, /the pattern '\(' does not compile/], [{ pattern: 'a*' }, /the pattern 'a\*' matches the empty string/],
    [{ pattern: 'a', except: [{ at: 'x', text: 'a' }] }, /'ban' takes words/], [{ word: 'a' }, /'ban' takes words/],
  ];
  for (const [entry, message] of bad) {
    const { status, stderr } = checked({ ban: [entry] });
    assert.equal(status, 1);
    assert.match(stderr, message);
  }
});

const long = { id: 'p-long', text: 'One runs. Two runs. Three runs.' };

test('a warning named under `fail` fails the check', () => {
  assert.equal(checked({}, [long]).status, 0);
  const { status, found } = checked({ fail: ['points'] }, [long]);
  assert.equal(status, 1);
  assert.deepEqual(found.points.failures, ["point 'p-long' has 3 sentences (two at most)"]);
  assert.equal(checked({ fail: ['points'] }).status, 0);
});

test('an excused warning stays a warning, and an exception that excuses none fails', () => {
  const fail = (text) => [{ check: 'points', except: [{ text, why: 'a list of three' }] }];
  const kept = checked({ fail: fail("'p-long'") }, [long]);
  assert.equal(kept.status, 0, kept.stdout);
  assert.match(kept.found.points.warnings[0], /\(excused: a list of three\)/);
  const stale = checked({ fail: fail("'p-gone'") });
  assert.equal(stale.status, 1);
  assert.match(stale.stdout, /excuses no warning of 'points': correct its 'text', or remove it/);
});

test('an unknown name under `fail` lists the known ones', () => {
  assert.match(checked({ fail: ['words'] }).stderr, /no warning is named 'words'; the names are schema, parts, [a-z, ]*acronyms/);
  assert.match(checked({ fail: [{ check: 'points', except: [{ text: 'a' }] }] }).stderr, /'fail' takes names/);
});

test('the title of a state in use is read, and an exception can name states.json', () => {
  const titled = (except) => {
    const folder = sampleDesign();
    write(folder, 'states.json', JSON.stringify({ 'DEMO-9': { state: 'exists', title: 'A quoted title \u2014 v14' } }));
    edit(folder, 'text.json', (text) => { text.sections[0].body.push({ text: '[[A job|DEMO-9]] runs.' }); });
    edit(folder, 'design.json', (data) => ({ ...data, ban: ['quoted', { ...rule, except }] }));
    run(['build', folder]);
    run(['check', folder]);
    return JSON.parse(read(folder, 'made/checks.json')).results.find((entry) => entry.name === 'words').failures;
  };
  const found = titled([]).join('\n');
  assert.match(found, /states\.json, '[^']+': 'quoted' in/);
  assert.match(found, /states\.json, '[^']+': an em-dash in/);
  assert.match(found, /states\.json, '[^']+': 'v14' in/);
  assert.ok(!titled([excused('states.json', 'v14')]).some((line) => line.includes("'v14'")));
});

test('a pattern that does not finish fails the check, naming the string it stuck on', () => {
  const found = words([{ pattern: '(a+)+$' }], [{ text: `${'a'.repeat(38)}!` }]);
  assert.equal(found.status, 'fail');
  assert.equal(found.failures.length, 1);
  assert.match(found.failures[0], /the pattern '\(a\+\)\+\$' did not finish in 2 s at .*"a{38}!"/);
});

test('a pattern that matches no letters is one error that names it', () => {
  for (const pattern of ['\\bv(?=x)|\\b', '(?=v12)']) {
    const found = words([{ pattern, except: [excused('process', 'v12')] }], [POINT]);
    assert.deepEqual(found.failures, [`design.json: 'ban': the pattern '${pattern}' matches no letters: `
      + 'write one that matches the words to ban']);
  }
});

test('a match in a group heading is excused at the text file\'s name', () => {
  const folder = sampleDesign();
  edit(folder, 'text.json', (text) => { text.group = 'Release v12'; });
  edit(folder, 'design.json', (data) => ({ ...data, ban: [{ ...rule, except: [excused('text.json', 'v12')] }] }));
  run(['build', folder]);
  assert.equal(run(['check', folder]).status, 0);
});

test('a pattern that misses its own example fails, and a term is not both a name and a glossary entry', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, ban: [{ pattern: '\\bv\\d+\\b', catches: 'the v2 format' }] }));
  run(['build', folder]);
  assert.match(run(['check', folder]).stdout, /pass {4}words/);
  edit(folder, 'design.json', (config) => ({
    ...config, names: ['API'], ban: [{ pattern: 'v\\d+', case: true, catches: 'V2' }],
  }));
  write(folder, 'glossary.json', JSON.stringify({ API: 'application programming interface' }));
  const { stdout, status } = run(['check', folder]);
  assert.equal(status, 1);
  assert.match(stdout, /does not catch its example "V2"/);
  assert.match(stdout, /'API' is in 'names' and in glossary\.json/);
});
