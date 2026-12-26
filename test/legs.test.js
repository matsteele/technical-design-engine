// A process may stand a leg on every shape: it ends on the rim or the cap, and on a cloud's upper edge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GROUND, groundFaults } from '../src/ground.js';
import { loadScene } from '../src/load.js';
import { allMarks } from '../src/marks.js';
import { renderScene } from '../src/scene.js';
import { SHAPES } from '../src/shapes.js';

const part = (id, more = {}) => ({ id, name: id, place: 'built', order: 1, extends: ['shop'], ...more });
const scene = () => ({
  parts: [
    { id: 'shop', name: 'Shop computer', place: 'base', order: 1 },
    ...SHAPES.map((shape, i) => part(`p-${shape}`, { shape, order: i + 1 })),
  ],
  processes: SHAPES.map((shape) => ({
    id: `q-${shape}`, name: 'Count stock', uses: [`p-${shape}`],
  })),
});
const draw = () => renderScene(loadScene(scene(), [], allMarks({})), { look: 'perspective', strength: 0 }, []);

test('a leg stands on every one of the shapes', () => {
  const svg = draw();
  assert.equal(SHAPES.length, 11);
  const stood = new Set([...svg.matchAll(/<g class="leg[^>]*data-to="([^"]+)"/g)].map((found) => found[1]));
  assert.deepEqual(SHAPES.filter((shape) => !stood.has(`p-${shape}`)), []);
  assert.deepEqual(groundFaults(svg).failures, []);
});

test('a leg that misses its part still fails', () => {
  const svg = draw().replace(/(<g class="leg" data-from="q-cylinder"[^>]*>.*?<line class="near" x1="[\d.-]+" y1=")[\d.-]+/, '$1999');
  assert.ok(groundFaults(svg).failures.includes(`the leg from 'q-cylinder' to 'p-cylinder' ${GROUND.foot}`), svg.slice(0, 80));
});
