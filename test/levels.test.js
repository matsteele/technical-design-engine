// The names of the layers: one for each layer there is, and only where the whole drawing is framed closed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { edit, read, run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The shop with the look, with stops that frame it whole, closer, opened and lifted. */
function shop() {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    sections[0].picture = { lit: ['workshop'] };
    sections[1].picture = { open: ['jobs'] };
    sections[2].picture = { view: ['till', 'cards'] };
    sections[3].picture = { lit: ['job-sheet'], lift: ['job-sheet'] };
  });
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective', levels: true }));
  for (const command of ['build', 'sheet']) {
    const result = run([command, folder]);
    assert.equal(result.status, 0, result.stderr);
  }
  return folder;
}

test('one name for each layer, top to bottom, apart and left of every part', () => {
  const drawing = read(shop(), 'made/drawing.svg');
  const group = /<g class="levels" data-left="([^"]*)"[^>]*>([\s\S]*?)<\/g>/.exec(drawing);
  const names = [...group[2].matchAll(/<text x="([^"]*)" y="([^"]*)"[^>]*>([^<]*)<\/text>/g)];
  assert.deepEqual(names.map((m) => m[3]), ['Process', 'Outside', 'The design', 'What it stands on', 'People']);
  names.slice(1).forEach((name, i) => assert.ok(name[2] - names[i][2] >= 19));
  const leftmost = Math.min(...[...drawing.matchAll(/data-box="(-?\d+) /g)].map((m) => Number(m[1])));
  const ends = [...group[2].matchAll(/ x2="([^"]*)"/g)].map((m) => Number(m[1]));
  assert.ok(ends.every((end, i) => end > Number(names[i][1])) && Number(group[1]) < leftmost);
});

const SHOWN = (id) => `(() => {
  const svg = document.querySelector('${id}');
  const name = svg.querySelector('.levels text');
  return [getComputedStyle(name.parentElement).display !== 'none',
    Math.round(parseFloat(getComputedStyle(name).fontSize) * name.getScreenCTM()?.a || 0)];
})()`;

test('the names show at a whole closed stop only, at 9 px or more', { skip }, () => withChrome(async (newPage) => {
  const folder = shop();
  const look = async (width, height, path, ids) => {
    const page = await newPage({ width, height, reducedMotion: true });
    await page.goto(join(folder, path));
    await page.evaluate('new Promise((done) => setTimeout(done, 300))');
    const found = [];
    for (const id of ids) found.push(await page.evaluate(SHOWN(id)));
    assert.deepEqual(page.errors, []);
    await page.close();
    return found;
  };
  // The whole drawing at the start of Scan, then stills framed on less than the whole, opened or not.
  const stills = ['.whole', '#overview .still', '#sheet .still', '#today .still'].map((at) => `${at} svg`);
  const wide = await look(1440, 900, 'page.html', stills);
  assert.deepEqual(wide.map(([shown]) => shown), [false, false, false, false]); // the column is too narrow for them
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(folder, 'page.html'));
  await page.evaluate('new Promise((done) => setTimeout(done, 300))');
  await page.evaluate(`document.querySelector('.still.whole').click()`);     // the larger picture has the room
  const [shown, size] = await page.evaluate(SHOWN('.zoomed svg'));
  assert.ok(shown && size >= 9, `${shown}, ${size} px`);
  assert.deepEqual((await look(390, 844, 'page.html', stills)).map(([shown]) => shown), [false, false, false, false]);
  const sheet = await look(1440, 900, 'made/sheet.html', ['article:nth-child(1) .picture svg', 'article:nth-child(2) .picture svg']);
  assert.deepEqual(sheet.map(([shown]) => shown), [true, false]);
}));
