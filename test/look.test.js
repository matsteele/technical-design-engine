// The layers look: what turns it on, what it adds to a drawing and a page, and what it leaves alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FILLS } from '../src/look.js';
import { writeShop } from './shop.js';
import { edit, read, run, sampleDesign, temporary, write } from './support.js';

const withLook = (folder) => {
  edit(folder, 'design.json', (config) => ({ ...config, look: 'layers' }));
  return folder;
};
const shop = () => writeShop(join(temporary(), 'shop'));
function built(folder) {
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return { drawing: read(folder, 'made/drawing.svg'), page: read(folder, 'page.html'), warned: result.stderr };
}

/** A drawing with everything the look writes taken out again. */
const bare = (svg) => svg.replace(/<style>[\s\S]*?<\/style>/, '').replace('class="drawing layers"', 'class="drawing"')
  // Its flows are pipes: only the line's head, path and word are compared, and a plain drawing's line stops under its head.
  .replace(/<g class="(line|leg)[^"]*"[^>]*>(?:(?!<\/g>)[\s\S])*<\/g>/g, '').replace(/<g class="levels"[\s\S]*?<\/g>\n/, '').replace(/ main"/g, ' focus"').replace(/ headed"/g, '"');

test('a look the engine does not have stops the build', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, look: 'bold' }));
  const result = run(['build', folder]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /'look' must be "layers"/);
});

test('the look adds a class and a style, gives the focus a class of its own, and moves nothing', () => {
  for (const make of [sampleDesign, shop]) {
    const folder = make();
    const before = built(folder).drawing;
    const after = built(withLook(folder)).drawing;
    assert.match(after, /class="drawing layers"/);
    assert.doesNotMatch(after, /class="[^"]* focus"/);
    assert.equal(bare(after), bare(before));
  }
});

test('only a leg with a head takes the accent', () => {
  const { drawing } = built(withLook(shop()));
  const legs = [...drawing.matchAll(/<g class="leg( headed)?"[^>]*>([\s\S]*?)<\/g>/g)];
  assert.ok(legs.some(([, headed]) => headed) && legs.some(([, headed]) => !headed));
  for (const [, headed, inside] of legs) assert.equal(Boolean(headed), inside.includes('class="head"'));
});

test('the page holds the new properties, light and dark, only with the look, and a theme still wins', () => {
  const folder = sampleDesign();
  assert.doesNotMatch(built(folder).page, /--subject-top/);
  write(folder, 'theme.css', ':root{--path:#abcdef}\n@media (prefers-color-scheme:dark){:root{--path:#123456}}\n');
  const { page } = built(withLook(folder));
  const [light, dark] = FILLS['--subject-top'];
  assert.ok(page.includes(`--subject-top:${light}`) && page.includes(`--subject-top:${dark}`));
  assert.ok(page.indexOf('--path:#abcdef') > page.indexOf(`--path:${FILLS['--path'][0]}`));
});

test('a drawing kept by hand keeps the look it was drawn with', () => {
  const folder = withLook(sampleDesign());
  write(folder, 'drawing.svg', built(folder).drawing);
  edit(folder, 'design.json', ({ look, ...config }) => ({ ...config, drawing: 'drawing.svg' }));
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(read(folder, 'page.html').includes(`--subject-top:${FILLS['--subject-top'][0]}`));
});

test('a flat drawing ignores the look and says so', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, flat: true }));
  const before = built(folder).drawing;
  const { drawing, warned } = built(withLook(folder));
  assert.equal(drawing, before);
  assert.match(warned, /the look is ignored in a flat drawing/);
});

const channel = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const light = (hex) => hex.slice(1).match(/../g).map((pair) => channel(parseInt(pair, 16) / 255))
  .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => {
  const [low, high] = [light(a), light(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

test('ink reads on every fill a name can sit on, and quiet words on paper and floor', () => {
  const shell = readFileSync(new URL('../page/shell.html', import.meta.url), 'utf8');
  const [light, dark] = [...shell.matchAll(/:root\{(--paper:[^}]*)\}/g)].map(([, body]) => Object.fromEntries(
    body.split(';').map((declaration) => declaration.trim().split(':')).map(([name, value]) => [
      name, value?.length === 4 ? value.replace(/[0-9a-f]/gi, '$&$&') : value])));
  [light, dark].forEach((theme, mode) => {
    const [ink, quiet, paper, floor] = ['--ink', '--quiet', '--paper', '--floor'].map((name) => theme[name]);
    const slabs = ['--slab-top', '--slab-front', '--slab-side'].map((name) => theme[name]);
    for (const under of [paper, floor, ...slabs, ...Object.values(FILLS).map((values) => values[mode])]) {
      assert.ok(contrast(ink, under) >= 4.5, `ink on ${under}: ${contrast(ink, under).toFixed(1)}`);
    }
    for (const under of [paper, floor]) assert.ok(contrast(quiet, under) >= 4.5, `quiet on ${under}`);
  });
});

test('"perspective" is accepted beside "layers"', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  built(folder);
});
