import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { drawnDesign, edit, read, run, sampleDesign, wideDrawing } from './support.js';

const built = (folder) => {
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return read(folder, 'page.html');
};

test('a long name on a base part with nothing on it stays inside its slab', () => {
  const svg = renderScene(loadScene({ parts: [{ id: 'booking', name: 'Appointment booking system', place: 'base' }] }));
  const [left, right] = /class="front" points="([-\d.]+),[-\d.]+ ([-\d.]+),/.exec(svg).slice(1).map(Number);
  assert.ok(right - left > 190, `the front face is ${right - left} wide`);
});

test('design.json takes x, as every other object does', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, x: { kept: 'for another tool' } }));
  built(folder);
});

test('build leaves made/drawing.svg alone where the design keeps its own drawing', () => {
  const folder = drawnDesign(wideDrawing());
  assert.equal(run(['draw', folder]).status, 0);
  const drawn = read(folder, 'made/drawing.svg');
  built(folder);
  assert.equal(read(folder, 'made/drawing.svg'), drawn);
});

test('an option label ends before what it leads to begins', () => {
  const page = built(sampleDesign());
  assert.ok(page.includes('<strong>Keep 7 days.</strong> A link stays good'));
});
