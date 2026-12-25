import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gatesPicture, middleOf, shutGates } from '../src/gates.js';
import { TURNED } from '../src/kit.js';
import { allMarks } from '../src/marks.js';
import { loadScene } from '../src/load.js';
import { TURNING } from '../src/look.js';
import { renderScene } from '../src/scene.js';
import { readDrawing } from '../src/svg.js';
import { SAFETY, SHOP_MARKS, opened } from './shop.js';

const marks = allMarks(SHOP_MARKS);
const load = (change) => {
  const scene = opened();
  scene.views.push(structuredClone(SAFETY));
  change?.(scene.views.at(-1), scene);
  return loadScene(scene, [], marks);
};
const PATH = [[0, 40, 50], [90, 40, 50]];
const view = () => load().views.find((v) => v.id === 'safety');
const drawn = (pose, lit = []) => gatesPicture(view(), PATH, pose, { project: TURNED.project, marks: load().marks, lit });
const skeleton = (body) => body.replace(/="[^"]*"/g, '=""');

test('gates hold the same elements shut and lifted', () => {
  for (const lit of [[], ['brakes']]) assert.equal(skeleton(drawn('shut', lit).svg), skeleton(drawn('open', lit).svg));
});

test('gates stand at the middle of the longest stretch of their flow', () => {
  assert.deepEqual(middleOf([[0, 0, 5], [10, 0, 5], [10, 100, 5]]), { at: [10, 50, 5], along: [0, 1] });
  assert.equal(shutGates(view(), PATH, TURNED.project).svg.split('class="gate ').length - 1, 3);
});

test('the drawing has the gates shut on the flow, and a view of the two ends', () => {
  const svg = renderScene(load(), { look: TURNING });
  assert.match(svg, /<g class="gates" data-gates="safety">/);
  const found = readDrawing(svg).views.get('safety');
  assert.deepEqual([found.part, found.with], ['job-sheet', 'workshop']);
  assert.deepEqual(found.items, ['brakes', 'lights', 'signed']);
});

test('gates do not move what the drawing lays out', () => {
  const boxes = (svg) => [...svg.matchAll(/<g id="part-[^"]*"[^>]* data-box="([^"]*)"/g)].map((m) => m[1]);
  const without = renderScene(loadScene(opened(), [], marks), { look: TURNING });
  assert.deepEqual(boxes(renderScene(load(), { look: TURNING })), boxes(without));
});

test('gates stand on a flow and say no more than a sheet does', () => {
  const fails = (change, expected) => assert.throws(() => load(change), expected);
  fails((v) => { v.of = 'desk>till'; }, /there is no 'desk>till'/);
  fails((v) => { v.items[0].keeps = 0.7; }, /unknown key 'keeps'/);
  fails((v) => { v.part = 'shut'; }, /part is not for gates/);
});
