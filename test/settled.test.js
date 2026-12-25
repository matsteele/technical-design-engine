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
  .map((node) => [node.name, Object.fromEntries(node.attrs)]);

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
    const [closed, settled] = [1, 0].map((strength) => parse(drawn(name, { strength })));
    const without = attributes(parse(both)).map(([tag, attrs]) => [tag, Object.fromEntries(Object.entries(attrs)
      .filter(([key]) => !key.startsWith('data-s-') && key !== 'data-box0'))]);
    // A view stands where its part ends up, so it is the same in both.
    const outside = (list) => list.filter(([, attrs]) => !attrs['data-made']);
    assert.equal(without.length, attributes(closed).length);
    assert.deepEqual(outside(without).filter(([tag]) => tag === 'g'), outside(attributes(closed)).filter(([tag]) => tag === 'g'));
    const ended = attributes(settledOf(both));
    assert.deepEqual(ended.filter(([tag]) => tag === 'polygon'), attributes(settled).filter(([tag]) => tag === 'polygon')
      .slice(0, ended.length));
  });
}
