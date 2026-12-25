import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boardPoses } from '../src/boards.js';
import { boardsPicture } from '../src/drawn-boards.js';
import { camera } from '../src/kit.js';
import { allMarks } from '../src/marks.js';
import { loadScene } from '../src/load.js';
import { TURNING } from '../src/look.js';
import { renderScene } from '../src/scene.js';
import { readDrawing } from '../src/svg.js';
import { BILL, SHOP_MARKS, opened } from './shop.js';

const marks = allMarks(SHOP_MARKS);
const scene = (change) => {
  const made = opened();
  made.views.push(structuredClone(BILL));
  change?.(made.views.at(-1), made);
  return made;
};
const load = (change) => loadScene(scene(change), [], marks);
const PART = { x0: 0, x1: 120, y0: 0, y1: 90, z0: 32, z1: 82 };
const view = () => load().views.find((v) => v.id === 'bill');
const drawn = (pose, lit = []) => boardsPicture(view(), PART, pose, {
  camera: camera([[0, 0], [600, 0], [600, 200], [0, 200]]), marks: load().marks, lit, set: 0,
});
const skeleton = (body) => body.replace(/="[^"]*"/g, '=""');

test('every pose of the boards holds the same elements', () => {
  for (const lit of [[], ['billed']]) {
    const [first, ...others] = ['shut', 'out', 'row', 'open'].map((pose) => skeleton(drawn(pose, lit).svg));
    for (const other of others) assert.equal(other, first);
  }
});

test('shut, every board is under the shelf it comes out of; open, they stand on it, side by side', () => {
  const { shut, open } = boardPoses(view(), PART);
  for (const b of shut.boards) assert.ok(b.z + b.h < shut.shelf.z + 5);
  for (const b of open.boards) assert.equal(b.z, open.shelf.z + 5);
  open.boards.slice(1).forEach((b, i) => assert.ok(b.a > open.boards[i].a + open.boards[i].w));
});

test('settled, a board stands square to the reader, its name level', () => {
  const [ax, ay, bx, by] = /class="mid on-board" transform="matrix\(([^)]+)\)/.exec(drawn('open').svg)[1].split(',').map(Number);
  assert.ok(Math.abs(ay) < 0.01 && Math.abs(bx) < 0.01, `${ax} ${ay} ${bx} ${by}`);
});

test('the drawing holds the boards over their part, which stays', () => {
  const svg = renderScene(load(), { look: TURNING });
  const found = readDrawing(svg).views.get('bill');
  assert.equal(found.part, 'till');
  assert.equal(found.apart, false);
  assert.deepEqual(found.items, ['booked', 'mended', 'billed']);
  assert.match(svg, /data-s-points=/);
  assert.match(svg, />Extra<\/text>/);
});

test('a board says what it may, and no more', () => {
  const fails = (change, expected) => assert.throws(() => load(change), expected);
  fails((v) => { v.items[0].out = 2; }, /out is a level from 0.1 to 0.7/);
  fails((v) => { v.items[2].gap.middle = 'x'; }, /unknown key 'middle'/);
  fails((v) => { v.items[0].keeps = 0.7; }, /unknown key 'keeps'/);
  fails((v) => { v.back = ['booked', 'billed']; }, /back is not for boards/);
});

test('the drawing carries the two places the boards pass through, with as many numbers as they start with', () => {
  const svg = renderScene(load(), { look: TURNING });
  const count = (value) => (value.match(/-?\d+(?:\.\d+)?/g) ?? []).length;
  let passed = 0;
  for (const [tag] of svg.matchAll(/<[a-zA-Z][^>]* data-(?:s|p1|p2)-[^>]*>/g)) {
    const attrs = new Map([...tag.matchAll(/([\w:-]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    for (const [key, value] of attrs) {
      const name = /^data-(?:s|p1|p2)-(.+)$/.exec(key)?.[1];
      if (!name) continue;
      assert.equal(count(value), count(attrs.get(name)), `${key} of ${tag.slice(0, 80)}`);
      passed += key.startsWith('data-p') ? 1 : 0;
    }
  }
  assert.ok(passed > 40);
});
