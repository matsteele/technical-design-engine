// Lifted gates and their names lie on no part's name, those of the two ends of their flow included.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shutGates } from '../src/gates.js';
import { TURNED } from '../src/kit.js';
import { hull, meets, width } from '../src/lines.js';
import { loadScene } from '../src/load.js';
import { allMarks } from '../src/marks.js';
import { renderScene } from '../src/scene.js';
import { elements, parse } from '../src/svg.js';
import { drawGates } from '../src/views.js';
import { readFileSync } from 'node:fs';
import { pairs, readBack } from './turned.js';

const part = (id, name, place, order, more = {}) => ({ id, name, place, order, ...more });
const scene = {
  parts: [
    part('computer', 'Shop computer', 'base', 1),
    part('store', 'Stock room and order ledger', 'built', 1, { extends: ['computer'], shape: 'store' }),
    part('mechanic', 'Mechanic', 'front', 1),
  ],
  flows: [{ from: 'mechanic', to: 'store' }],
  views: [{
    id: 'safety', of: 'mechanic>store', form: 'gates',
    items: [{ id: 'count', name: 'Count the parts' }, { id: 'sign', name: 'Sign the sheet' }],
  }],
};
const asked = { safety: { lit: [['sign']], parts: ['mechanic', 'store'] } };

test('neither a gate nor its name lies on a part\'s name, at any lit set', () => {
  const draw = (more) => renderScene(loadScene(structuredClone(scene), [], allMarks({})), { look: 'perspective', asked, ...more }, []);
  const faults = [];
  draw({ faults });
  assert.deepEqual(faults, []);
  const svg = draw({ strength: 0 }); // the settled numbers, on the elements themselves
  const names = readBack(svg).names;
  assert.ok(names.filter((name) => name.id === 'store').length > 1, 'the store has a name of two lines');
  const view = [...elements(parse(svg))].find((node) => node.attrs.get('id') === 'open-safety');
  const inside = [...elements(view)];
  const gates = inside.filter((node) => node.attrs.get('data-item'))
    .map((node) => hull([...elements(node)].filter((c) => c.name === 'polygon').flatMap((c) => pairs(c.attrs.get('points')))));
  const texts = inside.filter((node) => node.name === 'text').map((node) => {
    const [x, y] = ['x', 'y'].map((key) => Number(node.attrs.get(key)));
    const to = x + (node.attrs.get('style')?.includes('end') ? -1 : 1) * width(node.children.join(''), 14.5, true);
    return [[x, y - 8], [to, y - 8], [to, y + 8], [x, y + 8]];
  });
  assert.equal(gates.length, 4); // two gates, in the set of the lit one and of none lit
  for (const name of names) {
    for (const shape of [...gates, ...texts]) assert.ok(!meets(name.points, hull(shape)), `on the name of '${name.id}'`);
  }
});

const item = (id) => ({ id, name: id });
const flat = { id: 'safety', of: 'a>b', form: 'gates', items: [item('one'), item('two')] };
const camera = { at: (x, y, z) => TURNED.project(x, y, z) };
const way = (length) => () => [[0, 0, 0], [length, 0, 0]];

test('where no place is clear the fault names the view and the part whose name is covered', () => {
  const faults = [];
  drawGates(flat, { way: way(200) }, {
    sets: [], avoid: [], faults, state: 'open', camera, marks: {}, shape: [[0, 0], [200, 0]],
    names: [['store', [[-500, -500], [700, -500], [700, 500], [-500, 500]]]],
  });
  assert.match(faults.join('\n'), /view 'safety' has no clear place: over 'a>b' its gates or their names would lie on the name of 'store'/);
});

test('on a stretch longer than four times the opened gates they stand nearer where the line runs to', () => {
  const middle = (length) => {
    const xs = shutGates(flat, way(length)(), TURNED.project).points.map(([x]) => x);
    return (Math.min(...xs) + Math.max(...xs)) / 2;
  };
  assert.ok(Math.abs(middle(200) - 100) < 10);
  assert.ok(Math.abs(middle(900) - 600) < 10); // 4 x 90 is passed: two thirds of the way
});

const crop = new Function(`${readFileSync(new URL('../page/crop.js', import.meta.url), 'utf8')}\nreturn { stopFrame };`)();

test('where both ends would make a gate\'s name too small, the frame leaves out the end the line runs from', () => {
  const boxes = {
    'g[id="open-safety"]': '600 0 200 150', 'g[id="part-a"]': '0 100 100 60', 'g[id="part-b"]': '820 100 100 60',
  };
  const view = { dataset: { part: 'a', with: 'b' } };
  const drawing = {
    querySelector: (selector) => (selector in boxes ? { dataset: { box: boxes[selector], ...view.dataset } }
      : selector.startsWith('g[id="open-safety"]') ? view : null),
  };
  const stop = { open: ['safety'] };
  const frame = (wide) => crop.stopFrame(drawing, stop, [stop], [0, 0, 900, 300], [wide, 600], false, 0);
  const across = ({ frame: [x, , w] }) => [x, x + w];
  assert.ok(across(frame(1400))[0] <= 0, 'both ends where the names can be read');
  const narrow = frame(600);
  assert.ok(across(narrow)[0] > 100 && across(narrow)[1] >= 920, `${narrow.frame}`);
  assert.equal(narrow.alone, true);
});
