// The part shapes of the turning view: one structure at both strengths, and names clear of what a shape adds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { SHAPES } from '../src/shapes.js';
import { coveredNames, readBack } from './turned.js';

const part = (id, place, shape, more) => ({ id, name: id, place, ...(shape && { shape }), ...more });
const shop = () => ({
  parts: [
    part('book', 'base'),
    part('parts-shelf', 'built', 'store', { extends: ['book'] }),
    part('bench', 'built', 'tray', { extends: ['book'] }),
    part('stand', 'built', 'casing', { extends: ['book'] }),
    part('receipts', 'built', 'files', { extends: ['book'] }),
    part('ledger', 'built', 'cylinder', { extends: ['book'] }),
    part('supplier', 'behind', 'cloud'),
    part('till', 'front', 'screen', { mark: 'list' }),
    part('helper', 'front', 'connector'),
    part('rider', 'front', 'person'),
    part('mechanics', 'front', 'team', { mark: 'sliders' }),
    part('inspector', 'front', 'judge'),
  ],
  flows: [
    { from: 'parts-shelf', to: 'bench' }, { from: 'bench', to: 'stand' }, { from: 'supplier', to: 'parts-shelf' },
    { from: 'rider', to: 'bench' }, { from: 'ledger', to: 'till' },
  ],
});
const draw = (scene, strength = 1, warnings = []) => renderScene(loadScene(scene, warnings), { look: 'perspective', strength }, warnings);
const tags = (svg) => [...svg.matchAll(/<(\w+)[^>]*?(?: class="([^"]*)")?/g)].map(([, tag, kind]) => `${tag} ${kind}`);

test('every shape writes the same elements at both strengths, and covers no name', () => {
  const scene = shop();
  assert.deepEqual([...new Set(scene.parts.map((p) => p.shape).filter(Boolean))].sort(), [...SHAPES].sort());
  const [closed, settled] = [1, 0].map((s) => draw(shop(), s));
  assert.deepEqual(tags(settled), tags(closed));
  for (const svg of [closed, settled]) assert.deepEqual(coveredNames(readBack(svg)), []);
});

test('a round shape paints each wall twice, the heavy stroke first', () => {
  const group = /<g id="part-ledger"[\s\S]*?<g class="round">([\s\S]*?)<\/g>/.exec(draw(shop()))[1];
  const kinds = [...group.matchAll(/class="(\w+)/g)].map((m) => m[1]);
  assert.deepEqual(kinds, [...Array(24).fill('rim'), ...Array(24).fill('wall'), 'cap']);
});

test('a group of people may carry a mark, a person without a shape may not', () => {
  const scene = shop();
  scene.parts.find((p) => p.id === 'rider').shape = undefined;
  scene.parts.find((p) => p.id === 'rider').mark = 'sliders';
  assert.throws(() => draw(scene), /'rider' is a person, who carries no mark/);
});

test('an unknown shape names the ones there are', () => {
  const scene = shop();
  scene.parts[1].shape = 'barrel';
  assert.throws(() => draw(scene), /'parts-shelf' has the shape 'barrel', which is none of store, casing/);
});
