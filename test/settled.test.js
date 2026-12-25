import { test } from 'node:test';
import assert from 'node:assert/strict';
import { carry } from '../src/settled.js';
import { renderScene } from '../src/scene.js';
import { loadScene } from '../src/load.js';
import { elements, parse } from '../src/svg.js';
import { allMarks } from '../src/marks.js';
import { SCENES } from './turned.js';
import { SHOP_MARKS } from './shop.js';

const drawn = (name, options) => renderScene(loadScene(structuredClone(SCENES[name]), [], allMarks(SHOP_MARKS)), { look: 'perspective', ...options });
const settledOf = (svg) => {
  const root = parse(svg);
  for (const { attrs } of elements(root)) {
    for (const [name, value] of [...attrs]) {
      if (name.startsWith('data-s-')) attrs.set(name.slice(7), value);
      if (name === 'data-box0') attrs.set('data-box', value);
      if (name.startsWith('data-s-') || name === 'data-box0') attrs.delete(name);
    }
  }
  return root;
};
const attributes = (root) => [...elements(root)].filter((node) => node.name !== 'svg' && node.name !== 'style')
  .map((node) => [node.name, Object.fromEntries([...node.attrs]
    .filter(([name]) => !(name === 'transform' && node.attrs.has('data-made'))))]);
const unsettled = (list) => list.map(([tag, attrs]) => [tag, Object.fromEntries(Object.entries(attrs)
  .filter(([name]) => !name.startsWith('data-s-') && name !== 'data-box0'))]);
/** The elements before the first opened view: the building, which every stop shows. */
const building = (list) => list.slice(0, list.findIndex(([, attrs]) => attrs['data-made']) >>> 0);

test('only what differs is carried, and the box as data-box0', () => {
  const closed = '<svg viewBox="0 0 1 1"><g data-box="1 2"><line x1="1" y1="2"/></g></svg>';
  const settled = '<svg viewBox="0 0 2 2"><g data-box="3 2"><line x1="1" y1="4"/></g></svg>';
  assert.equal(carry(closed, settled),
    '<svg viewBox="0 0 1 1"><g data-box="1 2" data-box0="3 2"><line x1="1" y1="2" data-s-y1="4"/></g></svg>');
  assert.throws(() => carry(closed, '<svg><g/></svg>'), /same elements/);
});

for (const name of ['sample', 'opened', 'row6']) {
  test(`the drawing of '${name}' is the closed one, and ends at the settled one`, () => {
    const both = drawn(name);
    const [closed, settled] = [1, 0].map((strength) => attributes(parse(drawn(name, { strength }))));
    const whole = attributes(parse(both));
    assert.equal(whole.length, closed.length);
    assert.deepEqual(building(unsettled(whole)), building(closed));
    assert.deepEqual(attributes(settledOf(both)), settled);
  });
}

test('a view is shut in the closed drawing, where its part stands, and open where it ends', () => {
  const both = drawn('opened');
  const view = both.slice(both.indexOf('<g id="open-jobs"'));
  assert.match(view, /^<g[^>]* transform="translate\(-?[\d.]+ -?[\d.]+\)"[^>]* data-s-transform="translate\(0(\.0)? 0(\.0)?\)"/);
  assert.match(view, /<g class="label" opacity="0" data-s-opacity="1">/);
});
