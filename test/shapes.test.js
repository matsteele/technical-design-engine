// The part shapes of the turning view: one structure at both strengths, and names clear of what a shape adds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { SHAPES } from '../src/shapes.js';
import { edit, read, run, sampleDesign } from './support.js';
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

const inside = (svg, id) => new RegExp(`<g id="part-${id}"[\\s\\S]*?</g>`).exec(svg)[0];

test('a line to a cylinder ends on its foot, not in the air beside it', () => {
  const scene = shop();
  scene.parts.push(part('gauge', 'front', 'person'));
  scene.flows = [{ from: 'gauge', to: 'ledger' }];
  for (const s of [1, 0]) {
    const { paths, solids } = readBack(draw(structuredClone(scene), s));
    const end = paths[0].points.at(-1); // a pipe's centre line runs to its part; its head stands on the tube
    const off = Math.min(...solids.filter((solid) => solid.id === 'ledger').flatMap(({ points }) => points.map((a, i) => {
      const b = points[(i + 1) % points.length];
      const long = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
      const t = long ? Math.max(0, Math.min(1, ((end[0] - a[0]) * (b[0] - a[0]) + (end[1] - a[1]) * (b[1] - a[1])) / long)) : 0;
      return Math.hypot(a[0] + t * (b[0] - a[0]) - end[0], a[1] + t * (b[1] - a[1]) - end[1]);
    })));
    assert.ok(off < 4.5, `strength ${s}: ${off}`);
  }
});

test('the people stand one size on the screen', () => {
  for (const s of [1, 0]) {
    const scene = { parts: [part('book', 'base'), ...['a', 'b', 'c', 'd', 'e'].map((id) => part(id, 'front', 'person'))], flows: [] };
    const svg = draw(scene, s);
    const radii = ['a', 'b', 'c', 'd', 'e'].map((id) => Number(/<circle class="figure"[^>]*r="([\d.]+)"/.exec(inside(svg, id))[1]));
    assert.ok(Math.max(...radii) - Math.min(...radii) <= 0.11, `strength ${s}: ${radii}`);
  }
});

test('a file in versions shows only at a stop that lights it', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  const scene = JSON.parse(read(folder, 'scene.json'));
  const id = scene.parts.find((p) => p.place === 'built').id;
  edit(folder, 'scene.json', (data) => {
    data.parts.find((p) => p.id === id).file = { versions: 3, mark: 'list' };
    return data;
  });
  edit(folder, 'text.json', (data) => {
    data.sections[0].picture = { lit: [`${id}.file`] };
    return data;
  });
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(read(folder, 'made/drawing.svg').includes(`data-file="${id}.file" style="display:none"`));
  assert.equal(run(['sheet', folder]).status, 0);
  const stops = read(folder, 'made/sheet.html').match(new RegExp(`data-file="${id}\\.file"[^>]*>`, 'g'));
  assert.equal(stops.filter((tag) => !tag.includes('display:none')).length, 1);
  assert.ok(stops.length > 1);
});

test('a person shape stands as many figures as it says, with no table, clear of its mark', () => {
  const scene = shop();
  Object.assign(scene.parts.find((p) => p.id === 'rider'), { figures: 3, mark: 'list' });
  const group = inside(draw(scene), 'rider');
  assert.equal(group.match(/<circle class="figure"/g).length, 3);
  assert.equal(group.match(/<polygon class="top"/g).length, 1);
  assert.deepEqual(coveredNames(readBack(draw(structuredClone(scene), 0))), []);
});

test('figures belong to a person shape, one to three of them', () => {
  for (const [id, figures] of [['rider', 4], ['rider', 0], ['mechanics', 2]]) {
    const scene = shop();
    scene.parts.find((p) => p.id === id).figures = figures;
    assert.throws(() => draw(scene), /is 1, 2 or 3, and only for the shape 'person'/);
  }
});
