// The turning view's layout: clear closed and settled, on the sample, the shop and long rows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUND, groundFaults } from '../src/ground.js';
import { SPREAD } from '../src/kit.js';
import { SCENES, coveredNames, draw, readBack } from './turned.js';

for (const name of Object.keys(SCENES)) {
  test(`no box, plate or leg covers a name, closed or settled: ${name}`, () => {
    for (const s of [1, 0]) {
      const found = readBack(draw(name, s).svg);
      assert.ok(found.names.length);
      assert.deepEqual([...new Set(coveredNames(found))], [], `strength ${s}`);
    }
  });

  test(`ground passes on the settled drawing: ${name}`, () => {
    const { failures, looked } = groundFaults(draw(name, 0).svg);
    assert.deepEqual(failures, []);
    assert.ok(looked >= 2);
  });

  test(`no name is painted smaller than the far end's bound: ${name}`, () => {
    for (const s of [1, 0]) {
      const sizes = [...draw(name, s).svg.matchAll(/<g class="name" transform="matrix\([\d.-]+,[\d.-]+,0(?:\.0+)?,([\d.-]+),/g)];
      assert.ok(sizes.length);
      for (const [, size] of sizes) assert.ok(Number(size) >= 1 / (1 + SPREAD) - 1e-3, size);
    }
  });
}

test('ground fails on a turned line that leaves its two slopes', () => {
  const { svg } = draw('one', 0);
  const group = /<g class="line on-floor" data-from="supplier" data-to="workshop">.*?<\/g>/.exec(svg)[0];
  const [, x, y] = /<path class="flow" d="M([\d.-]+),([\d.-]+)/.exec(group);
  const bent = group.replace(`<path class="flow" d="M${x},${y}`, `<path class="flow" d="M${Number(x) + 9},${y}`);
  assert.deepEqual(groundFaults(svg.replace(group, bent)).failures, [`the line supplier to workshop ${GROUND.leaves}`]);
});
