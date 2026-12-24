// The promise of the look: a design that does not ask for it draws exactly as before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { writeShop } from './shop.js';
import { read, run, sampleDesign, temporary } from './support.js';

const golden = (name) => readFileSync(new URL(`golden/${name}`, import.meta.url), 'utf8');
const DESIGNS = { sample: sampleDesign, shop: () => writeShop(join(temporary(), 'shop')) };

/** The styles of a built page outside its drawing. */
const styles = (page) => page.replace(/<div id="drawing" hidden>[\s\S]*?<\/svg>/, '')
  .match(/<style>[\s\S]*?<\/style>/g).join('\n');

for (const [name, make] of Object.entries(DESIGNS)) {
  test(`without a look the ${name} draws byte for byte as before, with the same page styles`, () => {
    const folder = make();
    const result = run(['build', folder]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(read(folder, 'made/drawing.svg'), golden(`look-${name}.svg`));
    assert.equal(`${styles(read(folder, 'page.html'))}\n`, golden(`look-${name}-styles.txt`));
  });
}
