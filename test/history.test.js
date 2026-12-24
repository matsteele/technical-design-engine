import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HISTORY, sentences } from '../src/history.js';
import { edit, read, run, sampleDesign, write } from './support.js';

function checked(change = () => {}) {
  const folder = sampleDesign();
  change(folder);
  run(['build', folder]);
  const result = run(['check', folder]);
  const found = Object.fromEntries(JSON.parse(read(folder, 'made/checks.json')).results.map((entry) => [entry.name, entry]));
  return { ...result, found };
}

const point = (more) => (folder) => edit(folder, 'text.json', (text) => {
  text.sections[2].body.push({ id: 'p-oven', about: ['export-job'], text: 'The oven is hot.', ...more });
});

test('words reads each point\'s source, and keys does not', () => {
  const bad = checked(point({ source: 'A very long note' }));
  assert.deepEqual(bad.found.words.failures, ["process, p-oven, source: 'very' in \"A very long note\""]);
  const key = checked((folder) => {
    write(folder, 'states.json', '{"DEMO-7": {"state": "exists"}}');
    point({ source: 'DEMO-7, the planning note' })(folder);
  });
  assert.deepEqual([key.found.words.status, key.found.keys.status], ['pass', 'pass']);
});

test('points warns over two sentences, and reads a decimal and a link as they show', () => {
  const long = checked(point({ text: 'The oven is hot. The shelf is cold. The ledger is closed.' }));
  assert.deepEqual(long.found.points.warnings, [HISTORY.sentences('p-oven', 3)]);
  assert.equal(long.status, 0);
  const near = 'The batch holds 2.5 kg. See [the data](#data) for the rest.';
  assert.equal(sentences(near), 2);
  const two = checked(point({ text: near, sub: ['One. Two. Three.'], detail: ['One. Two. Three.'] }));
  assert.equal(two.found.points.status, 'pass');
});

test('acronyms warns on a short form nothing explains', () => {
  const unknown = checked(point({ text: 'CSV is written out.' }));
  assert.deepEqual(unknown.found.acronyms.warnings, [HISTORY.acronym('CSV')]);
});

test('acronyms is silent on one capital, a mixed word, code, the glossary and names', () => {
  const near = point({ text: 'JavaScript writes R1 to the `CSV` file through the API and SQL.' });
  const folder = (change) => (path) => { near(path); change(path); };
  const both = checked(folder((path) => {
    write(path, 'glossary.json', '{"API": "a way in"}');
    edit(path, 'design.json', (config) => ({ ...config, names: ['SQL'] }));
  }));
  assert.deepEqual(both.found.acronyms.warnings, []);
  assert.deepEqual(checked(near).found.acronyms.warnings, [HISTORY.acronym('API'), HISTORY.acronym('SQL')]);
  const wrong = sampleDesign();
  edit(wrong, 'design.json', (config) => ({ ...config, names: 'SQL' }));
  assert.match(run(['check', wrong]).stderr, /'names' must be/);
});

const shelf = (folder) => edit(folder, 'scene.json', (scene) => {
  scene.parts.push({ id: 'shelf', name: 'Shelf', place: 'own' }, { id: 'oven', name: 'Oven', place: 'behind', feeds: 'shelf' });
});

test('parts warns on a part of the main row no point is about, and on no other', () => {
  assert.deepEqual(checked(shelf).found.parts.warnings, [HISTORY.unnamed('shelf')]);
});

test('parts counts a part named only through an item of its view', () => {
  const through = checked((folder) => edit(folder, 'text.json', (text) => {
    for (const section of text.sections) {
      for (const item of section.body) if (item.about) item.about = item.about.filter((id) => id !== 'export-job');
    }
  }));
  assert.equal(through.found.parts.status, 'pass'); // the last section's point is about job.rows
});
