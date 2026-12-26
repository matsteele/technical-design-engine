// A closed steps view is the strata of its part; a stack beside a box of files is tied to one card of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stackPictures } from '../src/drawn-stack.js';
import { TURNED } from '../src/kit.js';
import { TURNING } from '../src/look.js';
import { allMarks } from '../src/marks.js';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { opened, SHOP_MARKS } from './shop.js';

test('a closed steps view shows seams, one less than its items, and no chain of nodes', () => {
  const scene = opened();
  const steps = scene.views.find((view) => view.form === 'steps');
  const svg = renderScene(loadScene(scene, [], allMarks(SHOP_MARKS)), { look: TURNING });
  const start = svg.indexOf(`<g id="part-${steps.of}"`);
  const body = svg.slice(start, svg.indexOf('<g id=', start + 10));
  assert.doesNotMatch(body, /class="node"/);
  assert.ok((body.match(/class="seam"/g) ?? []).length >= steps.items.length - 1, body);
});

test('a stack beside a box of files leaves one card of it', () => {
  const box = { x0: 0, x1: 120, y0: 0, y1: 90, z0: 32, z1: 82, shape: 'box', form: 'files' };
  const view = { id: 'log', of: 'files', form: 'layers', part: 'shut', items: [{ id: 'a', name: 'a' }, { id: 'b', name: 'b' }] };
  const { open } = stackPictures(view, box, [], { marks: allMarks({}), project: TURNED.project, side: 'right', shift: 200 });
  const tie = /data-key="log:part:tie"[^>]*>(.*?)<\/g>/.exec(open.svg)[1];
  const starts = [...tie.matchAll(/points="([^ "]+)/g)].map((m) => m[1].split(',').map(Number));
  assert.equal(starts.length, 2);
  assert.equal(starts[0][0], starts[1][0], 'one upright edge of one card');
});
