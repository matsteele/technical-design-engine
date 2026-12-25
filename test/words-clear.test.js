// A floating word keeps off what would strike it through: for the open ground, the floor's edge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meets } from '../src/lines.js';
import { loadScene } from '../src/load.js';
import { allMarks } from '../src/marks.js';
import { settle } from '../src/turned-clear.js';
import { paint } from '../src/turned-paint.js';
import { opened, SHOP_MARKS } from './shop.js';

const quad = ([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

test('the open ground\'s word is not crossed by the floor\'s edge', () => {
  const found = settle(loadScene(opened(), [], allMarks(SHOP_MARKS)), []);
  let looked = 0;
  for (const s of [1, 0]) {
    const { model } = paint(found, s);
    for (const [host, word] of found.words.at(model)) {
      if (!host.corners) continue;
      for (const edge of model.strokes.filter((stroke) => stroke.id === 'floor')) {
        assert.ok(!meets(edge.points, quad(word.rect)), `'${word.text}' on the floor's edge`);
        looked += 1;
      }
    }
  }
  assert.ok(looked);
});
