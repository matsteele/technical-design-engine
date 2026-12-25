// The one look: what turns it on, what a hand-kept drawing holds, and that ink reads on its fills.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TURNED_FILLS } from '../src/look.js';
import { writeShop } from './shop.js';
import { edit, read, run, sampleDesign, temporary, write } from './support.js';

const withLook = (folder) => {
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  return folder;
};
const shop = () => writeShop(join(temporary(), 'shop'));
function built(folder) {
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return { drawing: read(folder, 'made/drawing.svg'), page: read(folder, 'page.html'), warned: result.stderr };
}

test('a look the engine does not have stops the build, and the removed one says what to do', () => {
  for (const [look, said] of [['bold', /'look' must be "perspective"$/m], ['layers', /"layers" look was removed, so use "perspective" or take the key out \(a design with a `lift` needs perspective\)/]]) {
    const folder = sampleDesign();
    edit(folder, 'design.json', (config) => ({ ...config, look }));
    const result = run(['build', folder]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, said);
  }
});

test('a drawing kept by hand keeps the look it was drawn with', () => {
  const folder = withLook(sampleDesign());
  write(folder, 'drawing.svg', built(folder).drawing);
  edit(folder, 'design.json', ({ look, ...config }) => ({ ...config, drawing: 'drawing.svg' }));
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(read(folder, 'page.html').includes(`--subject-top:${TURNED_FILLS['--subject-top'][0]}`));
});

test('a drawing kept by hand from the removed look stops the build and check, and says what to do', () => {
  const folder = sampleDesign();
  write(folder, 'drawing.svg', built(folder).drawing.replace('class="drawing"', 'class="drawing layers"'));
  edit(folder, 'design.json', (config) => ({ ...config, drawing: 'drawing.svg' }));
  for (const command of ['build', 'check']) {
    const { status, stdout, stderr } = run([command, folder]);
    assert.equal(status, 1, command);
    assert.match(stdout + stderr, /drawn with the "layers" look, which was removed .* Draw it again: run `draw`/);
  }
});

test('a flat drawing ignores the look and says so', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, flat: true }));
  const before = built(folder).drawing;
  const { drawing, warned } = built(withLook(folder));
  assert.equal(drawing, before);
  assert.match(warned, /the perspective is ignored in a flat drawing/);
});

const channel = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const light = (hex) => (hex.length === 4 ? hex.replace(/[0-9a-f]/gi, '$&$&') : hex).slice(1).match(/../g).map((pair) => channel(parseInt(pair, 16) / 255))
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
    const faces = Object.entries(TURNED_FILLS).filter(([name]) => /-(top|front)$/.test(name)).map(([, values]) => values[mode]);
    for (const under of [paper, floor, ...slabs, ...faces]) {
      assert.ok(contrast(ink, under) >= 4.5, `ink on ${under}: ${contrast(ink, under).toFixed(1)}`);
    }
    for (const under of [paper, floor]) assert.ok(contrast(quiet, under) >= 4.5, `quiet on ${under}`);
  });
});

test('words that only the perspective draws are named in one warning without it', () => {
  const plain = writeShop(join(temporary(), 'shop'), (scene) => {
    scene.parts = structuredClone(scene.parts); // the shop's rows are shared between designs
    Object.assign(scene.parts.find((p) => p.id === 'till'), { shape: 'screen', file: { versions: 3 } });
    Object.assign(scene.parts.find((p) => p.id === 'mechanic'), { shape: 'person', figures: 2 });
    const jobs = scene.views.find((view) => view.id === 'jobs');
    Object.assign(jobs, { part: 'shut', links: [{ from: 'today', to: 'regular' }] });
    jobs.items[0].lit_mark = 'card';
    scene.views.find((view) => view.id === 'repair').lay = 'board';
    delete scene.views.find((view) => view.id === 'repair').back;
    scene.views.find((view) => view.id === 'repair').items.forEach((item) => delete item.keeps);
    scene.layout.jobs = { gap: 72, why: 'room between the sheets' };
  });
  const { warned } = built(plain);
  const [line, more] = warned.split('\n').filter((said) => said.includes('not drawn as written'));
  assert.equal(more, undefined);
  for (const word of ["'shape'", "'figures'", "'file'", "'links'", '"part": "shut"', '"lay": "board"', "'lit_mark'", "'gap'"]) {
    assert.ok(line.includes(word), word);
  }
  assert.doesNotMatch(built(shop()).warned, /not drawn as written/);
});
