// A floating word keeps off what would strike it through: shut gates, and for the open ground the floor's edge.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meets } from '../src/lines.js';
import { loadScene } from '../src/load.js';
import { allMarks } from '../src/marks.js';
import { settle } from '../src/turned-clear.js';
import { paint } from '../src/turned-paint.js';
import { opened, SAFETY, SHOP_MARKS } from './shop.js';

const scene = () => {
  const source = opened();
  source.views.push(structuredClone(SAFETY));
  return loadScene(source, [], allMarks(SHOP_MARKS));
};
const quad = ([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

test('no word lies on shut gates, and the open ground\'s word is not crossed by the floor\'s edge', () => {
  const found = settle(scene(), []);
  for (const s of [1, 0]) {
    const { model } = paint(found, s);
    assert.ok(model.shut.length, 'the gates are on the stage');
    for (const [host, word] of found.words.at(model)) {
      for (const { outline } of model.shut) assert.ok(!meets(quad(word.rect), outline), `'${word.text}' on the gates`);
      for (const name of model.names) assert.ok(!meets(name.points, quad(word.rect)), `'${word.text}' on a name`);
      if (!host.corners) continue;
      for (const edge of model.strokes.filter((stroke) => stroke.id === 'floor')) {
        assert.ok(!meets(edge.points, quad(word.rect)), `'${word.text}' on the floor's edge`);
      }
    }
  }
});
