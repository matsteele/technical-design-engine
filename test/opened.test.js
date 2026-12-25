import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allMarks } from '../src/marks.js';
import { loadScene } from '../src/load.js';
import { TURNING, pageStyle } from '../src/look.js';
import { colouredState, restOf } from '../src/opened.js';
import { renderScene } from '../src/scene.js';
import { SHOP_MARKS, opened } from './shop.js';

const draw = (options) => renderScene(loadScene(opened(), [], allMarks(SHOP_MARKS)), { look: TURNING, ...options });

test('an opened view of the turning view has its own teal fills, which a theme may set', () => {
  const svg = draw({ asked: { jobs: { lit: [['today']] } } });
  assert.match(svg, /lit-item>\.top[^{]*\{fill:var\(--sheet-top,#f1f8f9\)\}/);
  assert.match(svg, /g\.art \*\{stroke:var\(--mark,#008096\)/);
  assert.match(pageStyle(TURNING), /--sheet-side:#dcecef/);
});

test('a theme with a colour for state leaves the sign out on sheets', () => {
  const theme = ':root{--state:#b36200} @media (prefers-color-scheme:dark){:root{--state:#d99a40}}';
  assert.ok(colouredState(theme));
  assert.ok(!colouredState(''));
  const scene = opened();
  scene.views[1].items[0].state = 'in-progress';
  const loaded = loadScene(scene, [], allMarks(SHOP_MARKS));
  const signs = (svg) => svg.slice(svg.indexOf('<g id="open-repair"')).match(/<circle class="mark"/g)?.length ?? 0;
  assert.ok(signs(renderScene(loaded, { look: TURNING })) > 0);
  assert.equal(signs(renderScene(loaded, { look: TURNING, theme })), 0);
});

test('the surroundings stand by what the stop shows', () => {
  const stop = { view: ['till'], lit: ['till'] };
  assert.equal(restOf(stop, { opened: true }), 'open');
  assert.equal(restOf(stop, { lines: true }), 'path');
  assert.equal(restOf(stop, {}), 'subject');
  assert.equal(restOf({ view: ['till'] }, {}), '');
  assert.equal(restOf({ view: 'all', lit: ['till'] }, { lines: true }), '');
  const svg = draw();
  assert.match(svg, /\[data-rest=open\]>[^{]*\{opacity:0\.13\}/);
  assert.match(svg, /\[data-rest=path\]>[^{]*\{opacity:0\.4\}/);
  assert.match(svg, /\[data-rest=subject\]>[^{]*\{opacity:0\.5\}/);
});
