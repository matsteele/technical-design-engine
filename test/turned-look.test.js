// The turning view's faces: fills and weights, closed views, lifts, and what a stop lights standing out.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LEAST, contrastFaults, lightness } from '../src/contrast.js';
import { meets } from '../src/lines.js';
import { TURNED_FILLS, WEIGHTS } from '../src/look.js';
import { writeShop } from './shop.js';
import { SCENES, draw, pairs, readBack } from './turned.js';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { edit, read, run, sampleDesign, temporary, write } from './support.js';

const turn = (folder) => {
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  return folder;
};
function built(folder) {
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return { drawing: read(folder, 'made/drawing.svg'), page: read(folder, 'page.html') };
}

test('a seam of a closed view never runs through a name', () => {
  for (const name of Object.keys(SCENES)) {
    for (const s of [1, 0]) {
      const { seams, names } = readBack(draw(name, s).svg);
      const struck = names.filter((painted) => seams.some((seam) => seam.id === painted.id && meets(painted.points, seam.points)));
      assert.deepEqual(struck.map((painted) => painted.id), [], `${name} at ${s}`);
    }
  }
});

test('the subject stands out from the design at rest, light and dark, and keeps ink readable', () => {
  assert.deepEqual(contrastFaults(), []);
  assert.ok(Math.abs(lightness('#e4f0f2') - lightness('#b4d8df') - 9.9) < 0.3);
  assert.ok(WEIGHTS.subject / WEIGHTS.work >= LEAST.weight && WEIGHTS.subject / WEIGHTS.focus >= LEAST.weight);
  const luminance = (hex) => ((lightness(hex) + 16) / 116) ** 3;
  ['#23272b', '#e7e9ea'].forEach((ink, mode) => {
    for (const [name, values] of Object.entries(TURNED_FILLS)) {
      if (name === '--floor-edge') continue;
      const [low, high] = [luminance(ink), luminance(values[mode])].sort((a, b) => a - b);
      assert.ok((high + 0.05) / (low + 0.05) >= 4.5, `ink on ${name} ${values[mode]}`);
    }
  });
});

test('check fails a theme that lets the subject sink into the design at rest', () => {
  const folder = turn(sampleDesign());
  write(folder, 'theme.css', ':root{--subject-side:#cfe3e7}\n@media (prefers-color-scheme:dark){:root{--subject-side:#1f4851}}\n');
  built(folder);
  assert.equal(run(['check', folder]).status, 1);
  const contrast = JSON.parse(read(folder, 'made/checks.json')).results.find((entry) => entry.name === 'contrast');
  assert.deepEqual(contrast.failures, ["light: --subject-side is 0.0 L* from --rest-side; a stop's subject needs at least 12"]);
});

test('the page holds the turning view\'s own colours, and check passes the sample and the shop', () => {
  for (const make of [sampleDesign, () => writeShop(join(temporary(), 'shop'))]) {
    const folder = turn(make());
    const { drawing, page } = built(folder);
    assert.match(drawing, /class="drawing perspective"/);
    assert.ok(page.includes(`--subject-top:${TURNED_FILLS['--subject-top'][0]}`));
    const result = run(['check', folder]);
    const { results } = JSON.parse(read(folder, 'made/checks.json'));
    assert.deepEqual(results.filter((entry) => entry.status === 'fail'), [], result.stdout);
  }
});

test('a lifted part rises off its base, its ties upright to the raised corners', () => {
  const folder = turn(sampleDesign());
  edit(folder, 'text.json', (data) => {
    data.sections[0].picture = { lift: ['export-job'] };
  });
  const { drawing } = built(folder);
  const group = /<g id="part-export-job"[\s\S]*?<g class="body"/.exec(drawing)[0];
  assert.match(group, /data-lift="\d+"/);
  const ties = [...group.matchAll(/<line class="tie" x1="([\d.-]+)" y1="([\d.-]+)" x2="([\d.-]+)" y2="([\d.-]+)"/g)];
  assert.equal(ties.length, 3);
  for (const [, x1, y1, x2, y2] of ties) assert.ok(x1 === x2 && Number(y1) - Number(y2) > 25);
});

test('a flat drawing ignores the turning view', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, flat: true }));
  const before = built(folder).drawing;
  assert.equal(built(turn(folder)).drawing, before);
});

test('a turned drawing kept by hand keeps its look', () => {
  const folder = turn(sampleDesign());
  write(folder, 'drawing.svg', built(folder).drawing);
  edit(folder, 'design.json', ({ look, ...config }) => ({ ...config, drawing: 'drawing.svg' }));
  assert.ok(built(folder).page.includes(`--subject-top:${TURNED_FILLS['--subject-top'][0]}`));
  assert.equal(readFileSync(join(folder, 'drawing.svg'), 'utf8').includes('perspective'), true);
  assert.equal(run(['check', folder]).status, 0);
});

test('a base with a mark is long enough to show it beside its name', () => {
  const scene = JSON.parse(readFileSync(new URL('../sample/scene.json', import.meta.url), 'utf8'));
  scene.parts.find((part) => part.id === 'worker').mark = 'sliders';
  for (const s of [1, 0]) {
    const svg = renderScene(loadScene(structuredClone(scene)), { look: 'perspective', strength: s });
    const base = /<g id="part-worker"[\s\S]*?<g class="art">([\s\S]*?)<\/g>/.exec(svg)[1];
    const marked = [...base.matchAll(/points="([^"]+)"/g)].flatMap(([, value]) => pairs(value));
    const name = readBack(svg).names.find((painted) => painted.id === 'worker').points;
    assert.ok(Math.min(...marked.map(([x]) => x)) > Math.max(...name.map(([x]) => x)), `strength ${s}`);
  }
});
