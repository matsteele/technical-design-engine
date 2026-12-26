// A part behind the row, or a way in, is not hidden: it is moved back in depth until no more than a third of it
// is covered, and a part no depth clears is a fault.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScene } from '../src/load.js';
import { allMarks } from '../src/marks.js';
import { settle } from '../src/turned-clear.js';

const part = (id, name, place, order, more = {}) => ({ id, name, place, order, ...more });
/** A counter with a supplier behind it, its place typed at this depth. */
const shop = (depth) => ({
  parts: [
    part('computer', 'Shop computer', 'base', 1), part('counter', 'Counter and till '.repeat(6).trim(), 'built', 1, { extends: ['computer'] }),
    part('supplier', 'Supplier', 'behind', 1),
  ],
  flows: [{ from: 'counter', to: 'supplier' }],
  layout: { level: { at: { computer: [200, 0], counter: [200, 0], supplier: [200, depth] }, why: 'the shop floor' } },
});
const layOut = (depth) => settle(loadScene(shop(depth), [], allMarks({})), []);

test('a part hidden behind the row is moved back, its place along the row kept, and the warning says how far', () => {
  const found = layOut(60);
  const node = found.context.nodes.get('supplier');
  const said = found.warnings.join('\n');
  const [, far] = /'supplier' moved (\d+) units back from its given place: 'counter' hid/.exec(said) ?? assert.fail(said);
  assert.equal((node.x0 + node.x1) / 2, 200);
  assert.equal((node.y0 + node.y1) / 2, 60 + Number(far));
  assert.deepEqual(found.blocked.filter((line) => line.includes('third')), []);
});

test('a part no depth within 240 units clears is a fault that names both', () => {
  const found = layOut(-40);
  const [fault] = found.blocked.filter((line) => line.includes('third'));
  assert.match(fault, /'counter' hides more than a third of 'supplier', and no depth within 240 units/);
  assert.equal((found.context.nodes.get('supplier').y0 + found.context.nodes.get('supplier').y1) / 2, -40);
});

test('a part that is seen stays where it was typed', () => {
  const found = layOut(400);
  assert.deepEqual(found.warnings.filter((line) => line.includes('third')), []);
});
