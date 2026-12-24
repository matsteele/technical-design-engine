import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeSheet } from '../src/sheet.js';
import { readDrawing } from '../src/svg.js';
import { read, run, sampleDesign } from './support.js';

const golden = (name) => readFileSync(new URL(`golden/${name}`, import.meta.url), 'utf8');
const drawing = readDrawing(golden('sheet-drawing.svg')); // the drawing the Python warnings were written over

for (const name of ['starter', 'mixed']) {
  test(`prints the same warnings as the Python for the ${name} stops`, () => {
    const { stops } = JSON.parse(golden(`sheet-${name}.json`));
    assert.equal(makeSheet(stops, drawing).text, golden(`sheet-${name}.txt`));
  });
}

test('sheet writes made/sheet.html with a picture for each pictured section', () => {
  const folder = sampleDesign();
  const result = run(['sheet', folder]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^1\. Overview \[overview\]/);
  assert.equal(read(folder, 'made/sheet.html').match(/<svg /g).length, 4);
});
