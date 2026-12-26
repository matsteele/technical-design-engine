// A base can open a view: its width counts the stretch that comes apart, not the whole slab.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScene } from '../src/load.js';
import { allMarks } from '../src/marks.js';
import { renderScene } from '../src/scene.js';
import { readDrawing } from '../src/svg.js';

const part = (id, name, place, order, more = {}) => ({ id, name, place, order, ...more });
const scene = {
  parts: [
    part('computer', 'Shop computer', 'base', 1),
    ...Array.from({ length: 6 }, (_, i) => part(`p${i}`, `Bench ${i}`, 'built', i + 1, { extends: ['computer'] })),
  ],
  flows: [],
  views: [{
    id: 'start', of: 'computer', form: 'steps',
    items: ['One', 'Two', 'Three', 'Four'].map((name) => ({ id: name.toLowerCase(), name, state: 'exists' })),
  }],
};

test('a base 700 wide opens four steps, framed round the stretch that comes apart', () => {
  const faults = [];
  const svg = renderScene(loadScene(structuredClone(scene), [], allMarks({})), { look: 'perspective', faults }, []);
  const read = readDrawing(svg);
  assert.ok(read.parts.get('computer')[2] >= 700, `${read.parts.get('computer')[2]}`);
  assert.deepEqual(faults, []);
  assert.ok(read.views.get('start').box[2] <= 500, `${read.views.get('start').box[2]}`);
});
