import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edit, read, run, sampleDesign, write } from './support.js';

/** The sample with a second file of two sections under a heading, their pictures as given. */
function grouped(...pictures) {
  const folder = sampleDesign();
  const sections = pictures.map((picture, i) => ({ id: `g${i}`, title: `Stop ${i}`, picture, body: [] }));
  write(folder, 'more.json', JSON.stringify({ group: 'The job', sections }));
  edit(folder, 'design.json', (config) => ({ ...config, text: [...config.text, 'more.json'] }));
  run(['build', folder]);
  const result = run(['check', folder]);
  const found = JSON.parse(read(folder, 'made/checks.json')).results.find((entry) => entry.name === 'shut');
  return { ...result, found };
}
const SHUT = { lit: ['export-job'] };
const OPEN = { open: ['job'] };

test('a group whose first stop opens a view fails, naming the group and the stop', () => {
  const { status, stdout, found } = grouped(OPEN, SHUT);
  assert.equal(status, 1, stdout);
  assert.deepEqual(found.failures, ["group 'The job', stop 'g0': opens 'job' at the first stop; "
    + 'show the part shut first, and open it at the next stop']);
});

test('a group that starts shut passes, and a group of one stop may open at it', () => {
  assert.equal(grouped(SHUT, OPEN).found.status, 'pass');
  assert.equal(grouped(OPEN).found.status, 'pass');
});

test('a group with one stop among sections with no picture may open at it', () => {
  const { found } = grouped(OPEN, undefined);
  assert.equal(found.status, 'pass', found.failures.join('\n'));
  assert.equal(found.looked, 0);
});
