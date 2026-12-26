// A name stays inside its own shape's outline: on a cloud and on a cylinder, at both strengths.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScene } from '../src/load.js';
import { allMarks } from '../src/marks.js';
import { KEYS, settle } from '../src/turned-clear.js';
import { clearance, hidden } from '../src/turned-fit.js';

const part = (id, name, place, order, shape) => ({ id, name, place, order, ...(shape && { shape }) });
const shop = (cloud, cylinder, more = {}) => ({
  parts: [
    part('computer', 'Shop computer', 'base', 1), { ...part('desk', 'Desk', 'built', 1), extends: ['computer'] },
    part('supplier', cloud, 'behind', 1, 'cloud'), part('ledger', cylinder, 'behind', 2, 'cylinder'),
  ],
  flows: [{ from: 'desk', to: 'supplier' }, { from: 'desk', to: 'ledger' }],
  ...more,
});
const places = { layout: { level: { at: { computer: [200, 0], desk: [200, 0], supplier: [60, 300], ledger: [360, 300] }, why: 'the shop floor' } } };

for (const [layout, more] of [['solved', {}], ['typed', places]]) {
  test(`both names lie inside their shapes, ${layout} places`, () => {
    const found = settle(loadScene(shop('Parts wholesaler', 'Supplier catalogue', more), [], allMarks({})), []);
    for (const id of ['supplier', 'ledger']) {
      const node = found.context.nodes.get(id);
      for (const s of KEYS) assert.ok(clearance(found, node, [s]) >= 1, `${id} at ${s}: ${clearance(found, node, [s])}`);
      assert.deepEqual(hidden(found, KEYS).filter(([name]) => name.id === id), []);
    }
  });
}

test('a name no size holds on one line takes two', () => {
  const found = settle(loadScene(shop('Cloud', 'Spare parts library', places), [], allMarks({})), []);
  const node = found.context.nodes.get('ledger');
  assert.equal(node.lines.length, 2);
  assert.ok(Math.min(...KEYS.map((s) => clearance(found, node, [s]))) >= 1);
});

test('a name that no place keeps inside its shape is warned of by name', () => {
  const long = 'Regional cycle frame registration and theft lookup service';
  for (const layout of [{}, places]) {
    const warnings = [...settle(loadScene(shop(long, 'Ledger', layout), [], allMarks({})), []).warnings];
    assert.ok(warnings.includes(`the name of 'supplier', "${long}", runs out of its cloud: shorten it`), warnings.join('\n'));
  }
  assert.doesNotMatch(settle(loadScene(shop('Wholesaler', 'Ledger', places), [], allMarks({})), []).warnings.join(), /runs out/);
});
