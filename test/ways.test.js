// Flows are pipes: every line between parts has a body, which takes the subject's tint where a stop lights both ends.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { edit, read, run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The shop with the look, its first stop lighting a stretch of the row and a person with the part they use. */
function shop() {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    sections[0].picture = { lit: ['desk', 'job-sheet', 'mechanic', 'workshop'] };
    sections.at(-1).picture = { lit: ['till'] };
  });
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  for (const command of ['build', 'sheet']) {
    const result = run([command, folder]);
    assert.equal(result.status, 0, result.stderr);
  }
  return folder;
}

const lines = (svg) => [...svg.matchAll(/<g class="line[^"]*" data-from="([^"]*)" data-to="([^"]*)">([\s\S]*?)<\/g>/g)]
  .map(([, from, to, inside]) => ({ from, to, inside }));

test('each line between parts is a pipe: a body, a collar at each end, a head, and its centre line', () => {
  const drawing = read(shop(), 'made/drawing.svg');
  const found = lines(drawing);
  for (const { from, to, inside } of found) {
    assert.match(inside, /^<path class="way" d="M[^"]* Z"[^>]*\/>/, `${from} to ${to}`);
    assert.equal(inside.split('class="collar"').length - 1, 2, `${from} to ${to}`);
    assert.match(inside, /class="head"/);
    assert.match(inside, /<path class="flow" d="M[^"]*"[^>]*\/>/);
  }
  assert.ok(found.some(({ from, to }) => from === 'desk' && to === 'job-sheet'));
});

/** The pipes of one picture that are lit, and whether each is painted over what it crosses. */
const SHOWN = (selector) => `[...document.querySelectorAll('${selector} [data-from] > path.way')]
  .filter((way) => way.classList.contains('on')).map((way) => {
    const line = way.parentElement;
    way.ownerSVGElement.scrollIntoView({block: 'center'});
    const centre = line.querySelector('path.flow');
    const onTop = [0.2, 0.35, 0.5, 0.65, 0.8].some((share) => {
      const at = centre.getPointAtLength(share * centre.getTotalLength()).matrixTransform(centre.getScreenCTM());
      return document.elementFromPoint(at.x, at.y)?.parentElement === line;
    });
    return [line.dataset.from + ' ' + line.dataset.to, onTop];
  }).sort()`;

test('a pipe is lit where both ends are lit, on the base too, on the page and the sheet', { skip }, () => withChrome(
  async (newPage) => {
    const folder = shop();
    const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
    await page.goto(join(folder, 'page.html'));
    await page.evaluate('new Promise((done) => setTimeout(done, 200))');
    const first = await page.evaluate(SHOWN('#overview .still'));
    assert.deepEqual(first.map(([line]) => line), ['desk job-sheet', 'job-sheet workshop', 'mechanic job-sheet']);
    assert.deepEqual(first.filter(([, onTop]) => !onTop), []);
    assert.deepEqual(await page.evaluate(SHOWN('#money .still')), []); // one end lit
    await page.goto(join(folder, 'made/sheet.html'));
    assert.equal((await page.evaluate(SHOWN('article:first-child .picture'))).length, first.length);
  }));

test('a hand-on from plate to plate is a pipe too', () => {
  const folder = writeShop(join(temporary(), 'shop'), (scene) => {
    scene.processes[0].to = 'close';
    scene.processes.push({ id: 'close', name: 'Close the books', uses: ['till'] });
  });
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  assert.equal(run(['build', folder]).status, 0);
  const handOn = lines(read(folder, 'made/drawing.svg')).find(({ from, to }) => from === 'fix' && to === 'close');
  assert.ok(handOn.inside.includes('class="way"'));
});
