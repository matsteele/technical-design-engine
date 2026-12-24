// The lift: what it draws, what a lift stop leaves out, and what it refuses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { edit, read, run, sampleDesign, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The sample with the look, its first stop lifting the export job. */
function lifted(picture = {}, config = {}) {
  const folder = sampleDesign();
  edit(folder, 'design.json', (was) => ({ ...was, look: 'layers', ...config }));
  edit(folder, 'text.json', (text) => { Object.assign(text.sections[0].picture, { lift: ['export-job'] }, picture); });
  return folder;
}
function built(folder) {
  for (const command of ['build', 'sheet']) {
    const result = run([command, folder]);
    assert.equal(result.status, 0, result.stderr);
  }
  return read(folder, 'made/drawing.svg');
}
const group = (svg, id) => new RegExp(`<g id="part-${id}"[\\s\\S]*?(?=<g id="(part|open)-|<g class="(leg|line))`).exec(svg)[0];
const numbers = (text) => text.split(/[\s,]+/).map(Number);

test('a lifted part rises by most of its depth over its footprint, on three upright ties', () => {
  const part = group(built(lifted()), 'export-job');
  assert.match(part, /data-lift="38" data-on="worker"/);
  const [fl, , fr, , br, bry] = numbers(/class="print" points="([^"]*)"/.exec(part)[1]).slice(0, 6);
  const ties = [...part.matchAll(/class="tie" x1="([^"]*)" y1="([^"]*)" x2="([^"]*)" y2="([^"]*)"/g)].map((m) => m.slice(1).map(Number));
  assert.equal(ties.length, 3);
  for (const [x1, y1, x2, y2] of ties) assert.ok(x1 === x2 && y1 - y2 === 38);
  assert.deepEqual(ties.map(([x]) => x), [fl, fr, br]);
  assert.equal(ties[2][1], bry);
  assert.match(part, /<g class="body" style="--up:-38px"><polygon class="side"/);
});

test('only a part a stop lifts gets a body group', () => {
  const svg = built(lifted());
  assert.doesNotMatch(group(svg, 'worker'), /class="body"/);
  const plain = sampleDesign();
  edit(plain, 'design.json', (was) => ({ ...was, look: 'layers' }));
  assert.doesNotMatch(built(plain), /class="(body|lift)"/);
});

const REFUSED = [
  ['a part that extends no base', { lift: ['files'] }, /'files' cannot be lifted/],
  ['two parts', { lift: ['export-job', 'worker'] }, /a stop lifts one part, not 2/],
  ['a part it opens', { open: ['job'], lit: [] }, /lifts and opens 'export-job'/],
  ['a part under a process it lights', { lit: ['export'] }, /lifts 'export-job' and shows 'export' over it/],
  ['a part the drawing lacks', { lift: ['nothing'] }, /'nothing' is not in the drawing/],
];
for (const [what, picture, cause] of REFUSED) {
  test(`a stop cannot lift ${what}`, () => {
    const folder = lifted(picture);
    const result = run(['build', folder]);
    assert.equal(result.status, 1);
    assert.match(result.stderr, cause);
    const checked = run(['check', folder]);
    assert.equal(checked.status, 1);
    assert.match(checked.stdout, /^fail {4}lift /m);
    assert.match(checked.stdout, cause);
  });
}

test('a lift without the look is an error, and a flat drawing ignores it', () => {
  const without = lifted({}, { look: undefined });
  const result = run(['build', without]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /'lift' needs "look": "layers"/);
  built(lifted({}, { flat: true }));
});

test('the check warns where the lifted part and its base share a state', () => {
  const folder = lifted();
  built(folder);
  assert.match(run(['check', folder]).stdout, /^pass {4}lift {9}1 lifts$/m);
  edit(folder, 'scene.json', (scene) => { scene.parts[1].state = 'exists'; });
  built(folder);
  assert.match(run(['check', folder]).stdout, /^warn {4}lift[\s\S]*'export-job' and 'worker' both have the state 'exists'/m);
});

/** What one picture shows of the lift: the body's rise, and which lines and plates are left out. */
const SEEN = (selector) => `(() => {
  const svg = document.querySelector('${selector}');
  const body = svg.querySelector('[data-part="export-job"] > .body, [id$="part-export-job"] > .body');
  const named = (e) => e.dataset.from ? e.getAttribute('class').split(' ')[0] + ' ' + e.dataset.from + ' ' + (e.dataset.to || '')
    : 'part ' + e.dataset.part;
  return {
    rise: new DOMMatrix(getComputedStyle(body).transform).f,
    ties: getComputedStyle(body.previousElementSibling).opacity,
    away: [...svg.querySelectorAll('.away')].map((e) => named(e).trim()).sort(),
  };
})()`;

const AWAY = ['leg export export-job', 'part export', 'small export'];

test('the page and the sheet raise the part and leave out what would end in the air', { skip }, () => withChrome(
  async (newPage) => {
    const folder = lifted();
    built(folder);
    const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
    await page.goto(join(folder, 'page.html'));
    await page.evaluate('new Promise((done) => setTimeout(done, 300))');
    const still = await page.evaluate(SEEN('#overview .still svg'));
    assert.deepEqual(still, { rise: -38, ties: '1', away: AWAY }); // the person's and the outside lines stay
    assert.deepEqual(await page.evaluate(SEEN('#data .still svg')), { rise: 0, ties: '0', away: [] });
    await page.goto(join(folder, 'made/sheet.html'));
    await page.evaluate('new Promise((done) => setTimeout(done, 300))');
    assert.deepEqual(await page.evaluate(SEEN('article:first-child .picture svg')), still);
    assert.deepEqual(page.errors, []);
  }));

test('a row line into a lifted part is left out', { skip }, () => withChrome(async (newPage) => {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    sections[0].picture = { lit: ['job-sheet', 'shop'], lift: ['job-sheet'] };
  });
  edit(folder, 'design.json', (config) => ({ ...config, look: 'layers' }));
  assert.equal(run(['build', folder]).status, 0);
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(folder, 'page.html'));
  await page.evaluate('new Promise((done) => setTimeout(done, 300))');
  const away = await page.evaluate(`[...document.querySelectorAll('#overview .still .line')]
    .map((line) => [line.dataset.from + ' ' + line.dataset.to, line.classList.contains('away')])`);
  assert.deepEqual(away.filter(([name]) => name.includes('job-sheet')).sort(),
    [['desk job-sheet', true], ['job-sheet workshop', true], ['mechanic job-sheet', false]]);
}));

test('the frame of a lift stop grows to hold the raised box', () => {
  const source = readFileSync(new URL('../page/crop.js', import.meta.url), 'utf8');
  const { stopFrame } = new Function(`${source}\nreturn { stopFrame };`)();
  const drawing = { querySelector: () => ({ dataset: { box: '0 10 100 80', lift: '38' } }) };
  const stop = { view: 'all', lift: ['a'] };
  assert.deepEqual(stopFrame(drawing, stop, [stop], [0, 0, 200, 200], [800, 600], false).frame, [0, -36, 200, 236]);
});
