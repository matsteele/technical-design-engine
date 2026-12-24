import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fixed, sum } from '../src/fmt.js';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';

const golden = (name) => readFileSync(new URL(`golden/${name}`, import.meta.url), 'utf8');

for (const size of ['small', 'large']) {
  for (const flat of [false, true]) {
    for (const step of ['boxes', 'layers', 'processes']) {
      const name = `${size}-${flat ? 'flat' : 'tilted'}-${step}.svg`;
      test(`draws ${name} byte for byte`, () => {
        const scene = loadScene(JSON.parse(golden(`scene-${size}.json`)));
        assert.equal(renderScene(scene, { flat, step }), golden(name));
      });
    }
  }
}

test('rounds a tie to even and keeps negative zero', () => {
  assert.deepEqual([fixed(0.25, 1), fixed(0.75, 1), fixed(2.5, 0), fixed(-2.5, 0)], ['0.2', '0.8', '2', '-2']);
  assert.deepEqual([fixed(-0, 1), fixed(-0.04, 1), fixed(1.005, 2)], ['-0.0', '-0.0', '1.00']);
});

test('adds floats with error correction', () => {
  assert.equal(sum(Array(10).fill(0.1)), 1);
});

test('refuses an unknown key, id and place', () => {
  const part = { id: 'a', place: 'own' };
  assert.throws(() => loadScene({ parts: [{ ...part, colour: 'red' }] }), /unknown key 'colour' in part 'a'/);
  assert.throws(() => loadScene({ parts: [part], flows: [{ from: 'a', to: 'b' }] }), /unknown id 'b'/);
  assert.throws(() => loadScene({ parts: [{ id: 'a', place: 'attic' }] }), /unknown place 'attic'/);
  assert.throws(() => loadScene({ parts: [{ id: 'a" onclick="x', place: 'own' }] }), /may hold only/);
});
