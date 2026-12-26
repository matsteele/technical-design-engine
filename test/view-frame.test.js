// How the one frame of an opened view gives way where all that is lit would make its names too small.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findChrome } from '../src/browser.js';
import { checkPage, MESSAGES } from '../src/full.js';
import { opened, writeShop } from './shop.js';
import { read, run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';
const source = readFileSync(new URL('../page/crop.js', import.meta.url), 'utf8');
const { madeFrame } = new Function(`${source}\nreturn { madeFrame };`)();

/* A view 200 wide on its part, a part near it, one far to the right, and a base that runs further still. A name of 13
   units may show at 11 px: in a window 800 px wide the frame may be 836 units wide. */
const BOXES = {
  'open-v': '0 0 200 100', 'part-own': '0 100 200 100', 'part-near': '300 100 100 100',
  'part-far': '900 100 100 100', 'part-base': '-100 220 2000 40',
};
const drawing = {
  querySelector(selector) {
    const [, id] = /id="([^"]+)"/.exec(selector);
    return BOXES[id] ? { dataset: { box: BOXES[id], part: 'own' }, classList: { contains: () => id === 'part-base' } } : null;
  },
};
const right = ([x, , width]) => Math.round(x + width);
const framed = (first, ...others) => {
  const stops = [first, ...others].map((lit) => ({ open: ['v'], lit }));
  const { frame, alone } = madeFrame(drawing, stops[0], stops, [800, Infinity], false);
  return [right(frame), alone];
};

test('a frame holds all that is lit where the names stay readable', () => {
  assert.deepEqual(framed(['near'], []), [422, false]);
});

test('a lit base runs past the frame before anything else gives way', () => {
  assert.deepEqual(framed(['near', 'base'], []), [422, false]);
});

test('then a stop frames only what it lights itself', () => {
  assert.deepEqual(framed(['near', 'base'], ['far']), [422, false]);
});

test('and last the view and its part alone, which is said', () => {
  assert.deepEqual(framed(['far'], []), [222, true]);
});

test('check --full warns of a lit part the frame leaves out, on a wide window alone', { skip }, async () => {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    sections.find((section) => section.id === 'today').picture.lit = ['jobs.today', 'bank'];
  });
  assert.equal(run(['build', folder]).status, 0);
  const stops = (await checkPage(read(folder, 'page.html'), { windows: [[1024, 768], [390, 844]] }))
    .find((entry) => entry.name === 'stops');
  assert.deepEqual(stops.failures, []);
  assert.ok(stops.warnings.length && stops.warnings.every((line) => line.startsWith(MESSAGES.left)
    && line.includes("'bank'") && !line.includes('390x')), stops.warnings.join('\n'));
});
