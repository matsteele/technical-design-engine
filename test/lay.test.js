import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layPicture, layPlaces } from '../src/drawn-lay.js';
import { TURNED } from '../src/kit.js';
import { allMarks } from '../src/marks.js';
import { loadScene } from '../src/load.js';
import { TURNING } from '../src/look.js';
import { renderScene } from '../src/scene.js';
import { readDrawing } from '../src/svg.js';
import { SHOP_MARKS, opened } from './shop.js';

const marks = allMarks(SHOP_MARKS);
/** The shop with its repair laid on a board. */
const load = (change) => {
  const scene = opened();
  const repair = scene.views.find((v) => v.id === 'repair');
  delete repair.back;
  for (const item of repair.items) delete item.keeps;
  repair.lay = 'board';
  change?.(repair);
  return loadScene(scene, [], marks);
};
const PART = { x0: 0, x1: 120, y0: 0, y1: 90, z0: 32, z1: 82 };
const view = () => load().views.find((v) => v.id === 'repair');
const drawn = (pose, lit = []) => layPicture(view(), PART, pose, { project: TURNED.project, marks: load().marks, lit });
const skeleton = (body) => body.replace(/="[^"]*"/g, '=""');

test('a board of piles holds the same elements shut and open', () => {
  for (const lit of [[], ['sort']]) assert.equal(skeleton(drawn('shut', lit).svg), skeleton(drawn('open', lit).svg));
});

test('steps stand in columns left to right, and one beside another forks', () => {
  const { piles, board } = layPlaces(view(), PART);
  assert.deepEqual(piles.map((p) => p.column), [0, 1, 2, 2, 3]);
  assert.ok(piles[2].y0 > piles[3].y0, 'the fork stands to each side');
  assert.ok(piles.every((p) => p.x0 >= board.x0 && p.x1 <= board.x1));
  assert.equal(drawn('open').svg.split('class="step"').length - 1, 5, 'one arrow into each pile of a fork and out of it');
});

test('the drawing keeps the part under its board', () => {
  const found = readDrawing(renderScene(load(), { look: TURNING })).views.get('repair');
  assert.equal(found.apart, false);
  assert.equal(found.items.length, 5);
});

test('a board of piles takes no return, no narrowing and no sheets inside', () => {
  assert.throws(() => load((v) => { v.back = ['test', 'fit']; }), /back is not for steps on a board/);
  assert.throws(() => load((v) => { v.items[0].keeps = 0.7; }), /keeps is not for steps on a board/);
  assert.throws(() => load((v) => { v.lay = 'table'; }), /lay is board/);
  assert.throws(() => load((v) => { v.form = 'layers'; }), /lay is for steps/);
});
