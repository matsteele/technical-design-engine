// A tablet on a line lights by its own id; a line to a lifted part ends on the foot it leaves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScene } from '../src/load.js';
import { allMarks } from '../src/marks.js';
import { renderScene } from '../src/scene.js';
import { makeSheet } from '../src/sheet.js';
import { elements, parse, readDrawing } from '../src/svg.js';

const part = (id, place, order, more = {}) => ({ id, name: id, place, order, ...more });
const bench = () => ({
  parts: [part('computer', 'base', 1), part('desk', 'built', 1, { extends: ['computer'] }), part('stand', 'bench', 1)],
  flows: [],
  processes: [{ id: 'mend', name: 'Mend', uses: ['stand'], hands_on: { id: 'tested-bike', name: 'a tested bike', mark: 'seal' }, to: 'desk' }],
});
const draw = (scene, options) => renderScene(loadScene(structuredClone(scene), [], allMarks({})), { look: 'perspective', ...options }, []);
const tokens = (html) => [...html.matchAll(/<g class="token( lit)?"[^>]*data-token="tested-bike"/g)].map((m) => Boolean(m[1]));

test('a stop lights a tablet by its own id, or with its line, and leaves it pale otherwise', () => {
  const read = readDrawing(draw(bench()));
  const stop = (id, lit) => ({ id, title: id, names: [], lit, open: [], view: 'all' });
  const { html, text } = makeSheet([stop('a', ['tested-bike']), stop('b', ['mend>desk']), stop('c', ['desk'])], read);
  assert.doesNotMatch(text, /unknown part/);
  assert.deepEqual(tokens(html), [true, true, false]);
});

test('a line to a part that a stop lifts ends low, on the foot the part leaves', () => {
  const two = {
    parts: [part('computer', 'base', 1), part('old', 'built', 1, { extends: ['computer'] }),
      part('new', 'built', 2, { extends: ['computer'] })],
    flows: [{ from: 'old', to: 'new' }], processes: [],
  };
  const lowest = (lifts) => {
    const svg = draw(two, { lifts, strength: 0 });
    const line = [...elements(parse(svg.trim()))].find((node) => node.attrs.get('data-from') === 'old');
    const way = [...elements(line)].find((node) => node.attrs.get('class') === 'way');
    return Math.max(...[...way.attrs.get('d').matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => Number(m[2])));
  };
  assert.ok(lowest(['new']) > lowest([]) + 8, `${lowest(['new'])} under ${lowest([])}`);
});
