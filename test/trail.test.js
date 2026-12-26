import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateFile } from '../src/schema.js';
import { renderText } from '../src/text.js';
import { edit, read, run, sampleDesign, write } from './support.js';

const trail = ['Get it', 'Check it', 'Send it'];
const file = (ats, more = { trail }) => ({ ...more,
  sections: ats.map((at, i) => ({ id: `t${i}`, title: `T${i}`, ...(at && { at }), body: [] })) });
const errors = (data) => validateFile(data, 'text.json').join('\n');

test('each section shows the trail above its title, and one with no `at` keeps the last', () => {
  const { sections, refs } = renderText([{ name: 't', data: file(['Get it', '', 'Send it']) }], new Map());
  const marked = [...sections.matchAll(/<li aria-current="step">([^<]*)<\/li>/g)].map((match) => match[1]);
  assert.deepEqual(marked, ['Get it', 'Get it', 'Send it']);
  assert.match(sections, /<section id="t0">\n<ol class="trail"[^\n]*\n<p class="eyebrow"><b>01<\/b><\/p>\n<h2>T0<\/h2>/);
  assert.equal(refs.read.filter((entry) => entry.text === 'Check it').length, 1);
});

test('a name of a trail takes one exception, at the file\'s name', () => {
  const folder = sampleDesign();
  write(folder, 'more.json', JSON.stringify(file(['Get it', '', 'Send it', ''])));
  const except = [{ at: 'more.json', text: 'Check it', why: 'the name of the stage' }];
  edit(folder, 'design.json', (config) => ({ ...config, text: [...config.text, 'more.json'],
    ban: [{ pattern: 'check it', except }] }));
  run(['build', folder]);
  run(['check', folder]);
  const found = JSON.parse(read(folder, 'made/checks.json')).results.find((entry) => entry.name === 'words');
  assert.deepEqual(found.failures, []);
});

test('a trail that cannot be shown is an error naming the file and the section', () => {
  assert.equal(errors(file(['Get it'])), '');
  assert.match(errors(file([''])), /section 't0': the first section under a trail needs 'at'/);
  assert.match(errors(file(['Keep it'])), /'at' is 'Keep it', which the trail does not name/);
  assert.match(errors(file(['Get it'], {})), /'at' needs a 'trail'/);
  assert.match(errors(file(['a'], { trail: ['a', 'a'] })), /names 'a' twice/);
  assert.match(errors(file([''], { trail: ['a'] })), /two names or more/);
});

test('only a page with a trail has its styles', () => {
  const folder = sampleDesign();
  run(['build', folder]);
  assert.ok(!read(folder, 'page.html').includes('.trail'));
  write(folder, 'more.json', JSON.stringify(file(['Check it'])));
  edit(folder, 'design.json', (config) => ({ ...config, text: [...config.text, 'more.json'] }));
  assert.equal(run(['build', folder]).status, 0);
  assert.match(read(folder, 'page.html'), /\.trail\{/);
});
