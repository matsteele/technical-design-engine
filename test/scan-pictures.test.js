// Which stops have a picture in Scan, and what such a picture is framed on. No browser: the rule is page/crop.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../page/crop.js', import.meta.url), 'utf8');
const { scanPictures, scanStop, stopFrame } = new Function(`${source}\nreturn { scanPictures, scanStop, stopFrame };`)();

const BOXES = { till: '100 100 200 100', bank: '1500 600 200 100' };
const drawing = {
  querySelector(selector) {
    const [, name] = /id="part-([^"]+)"/.exec(selector) ?? [];
    return BOXES[name] ? { dataset: { box: BOXES[name] } } : null;
  },
};
const HOME = [0, 0, 2000, 800];
const pictured = (...stops) => [...scanPictures(() => drawing, stops.map((stop, i) => ({ id: `s${i}`, ...stop })), HOME)];

test('a whole drawing with nothing lit, opened or lifted has no picture of its own', () => {
  assert.deepEqual(pictured({}, { view: 'all' }, { view: [], lit: [] }, { box: HOME }), []);
});

test('a stop that shows what the last picture shows has none, and one that differs has', () => {
  assert.deepEqual(pictured({ lit: ['till'] }, { lit: ['till'] }, {}, { lit: ['till'] }, { lit: ['bank'] }, { lit: ['till'] }),
    ['s0', 's4', 's5']);
  assert.deepEqual(pictured({ lit: ['till', 'bank'] }, { lit: ['bank', 'till'] }), ['s0'], 'the order of a list is nothing');
  assert.deepEqual(pictured({ view: ['till'] }, { view: ['till'], lit: ['till'] }, { view: ['till'], lift: ['till'] }),
    ['s0', 's1', 's2']);
  assert.deepEqual(pictured({ view: ['till'] }, { view: ['bank'] }), ['s0', 's1'], 'another frame');
});

test('where the view is the whole drawing or not given, the frame is on what is lit or lifted', () => {
  const frame = (stop) => stopFrame(drawing, scanStop(stop), [], HOME, [1200, Infinity], false).frame;
  for (const view of [undefined, 'all', []]) {
    const [x, y, width, height] = frame({ view, lit: ['till'] });
    assert.ok(width < HOME[2] && x < 100 && x + width > 300 && y < 100 && y + height > 200, `${[x, y, width, height]}`);
  }
  assert.deepEqual(frame({ lift: ['till'] }), frame({ lit: ['till'] }));
  assert.deepEqual(frame({ lit: ['till>bank'] }), frame({ lit: ['till', 'bank'] }), 'a lit line by its ends');
  assert.deepEqual(frame({}), HOME);
  assert.deepEqual(frame({ box: [1, 2, 3, 4], lit: ['till'] }), [1, 2, 3, 4], 'a box is the stop\'s own frame');
  const own = { view: ['bank'], lit: ['till'] };
  assert.equal(scanStop(own), own, 'a view of parts is kept');
});
