// The turning view's words: clear closed and settled, and each tied to its own thing all the way between.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { SCENES, anchorsOf, draw, readBack, struckWords } from './turned.js';
import { edit, read, run, sampleDesign, temporary } from './support.js';
import { writeShop } from './shop.js';

const lerp = (a, b, t) => a + (b - a) * t;

for (const name of Object.keys(SCENES)) {
  test(`no word is struck by a line, a box or another word, closed or settled: ${name}`, () => {
    for (const s of [1, 0]) {
      const found = readBack(draw(name, s).svg);
      assert.deepEqual(struckWords(found), [], `strength ${s}`);
      assert.deepEqual(draw(name, s).warnings.filter((warning) => warning.includes('no clear place')), []);
    }
  });

  test(`each word stays its own offset from its own thing, at both views and between: ${name}`, () => {
    const [closed, settled] = [1, 0].map((s) => anchorsOf(draw(name, s).svg));
    assert.ok(closed.length);
    assert.equal(closed.length, settled.length);
    closed.forEach((word, i) => {
      const other = settled[i];
      assert.deepEqual([word.text, word.at], [other.text, other.at]);
      const [stretch, share, dx, dy] = word.at;
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const path = word.path.map((p, k) => p.map((value, axis) => lerp(value, other.path[k][axis], t)));
        const [a, b] = [path[stretch], path[stretch + 1] ?? path[stretch]];
        const anchor = [lerp(a[0], b[0], share), lerp(a[1], b[1], share)];
        assert.ok(Math.hypot(lerp(word.x, other.x, t) - anchor[0] - dx, lerp(word.y, other.y, t) - anchor[1] - dy) < 0.5,
          `'${word.text}' at ${t}`);
      }
    });
  });
}

test('the names of the levels are there only when the design asks for them', () => {
  for (const make of [sampleDesign, () => writeShop(join(temporary(), 'shop'))]) {
    const folder = make();
    const drawn = (config) => {
      edit(folder, 'design.json', (given) => ({ ...given, ...config }));
      const result = run(['build', folder]);
      assert.equal(result.status, 0, result.stderr);
      return read(folder, 'made/drawing.svg');
    };
    assert.doesNotMatch(drawn({ look: 'perspective' }), /class="levels"/);
    assert.match(drawn({ levels: true }), /class="levels"/);
  }
});
