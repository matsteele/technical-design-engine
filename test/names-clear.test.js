// Names where the places are typed: a covered one moves on its own face, and one left covered is a fault.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { allMarks } from '../src/marks.js';

const part = (id, name, place, order, more = {}) => ({ id, name, place, order, ...more });
const shop = (screenAt, at = {}) => ({
  parts: [
    part('computer', 'Shop computer and printer', 'base', 1), part('desk', 'Desk', 'built', 1, { extends: ['computer'] }),
    part('screen', 'Customer counter screen', 'entry', 1, { shape: 'screen', front_of: 'desk' }),
  ],
  flows: [{ from: 'screen', to: 'computer' }],
  layout: { level: { at: { computer: [200, 0], desk: [330, 0], screen: [screenAt, -190], ...at }, why: 'the shop floor' } },
});
const draw = (scene) => {
  const [warnings, blocked] = [[], []];
  renderScene(loadScene(scene, [], allMarks({})), { look: 'perspective', blocked }, warnings);
  return { warnings, blocked };
};

test('a name in front of which a part stands moves along its face until it is clear', () => {
  const { warnings, blocked } = draw(shop(300));
  assert.deepEqual(warnings.filter((line) => line.includes('covered')), []);
  assert.deepEqual(blocked, []);
});

test('where the typed places leave no room, the covered name is a fault of the check and not only a warning', () => {
  const two = shop(230, { sheet: [330, 0] });
  two.parts.push(part('sheet', 'Sheet', 'built', 2, { extends: ['computer'] }));
  const { blocked } = draw(two);
  assert.ok(blocked.some((line) => /the name of '(desk|sheet)' is covered/.test(line)), blocked.join('\n'));
});
