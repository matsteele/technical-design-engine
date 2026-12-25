// Finding one's way in a long page, in a browser: groups, stops, the narrow window, the divider and the drawing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { edit, read, run, temporary, write } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The shop, built. With `grouped`, its stops are in three text files with a group name each. */
function shop({ grouped = true, config = {}, change } = {}) {
  const folder = writeShop(join(temporary(), 'shop'), change);
  if (grouped) {
    const { sections } = JSON.parse(read(folder, 'text.json'));
    const files = [['Booking', sections.slice(0, 4)], ['Repair', sections.slice(4, 8)], ['Money', sections.slice(8)]];
    files.forEach(([group, part], i) => write(folder, `text${i}.json`, JSON.stringify({ group, sections: part })));
    edit(folder, 'design.json', (old) => ({ ...old, text: ['text0.json', 'text1.json', 'text2.json'] }));
  }
  edit(folder, 'design.json', (old) => ({ ...old, ...config }));
  const built = run(['build', folder]);
  assert.equal(built.status, 0, built.stderr);
  return folder;
}

const wait = (page) => page.evaluate('new Promise((done) => setTimeout(done, 200))');
async function opened(newPage, folder, { width = 1440, height = 900, hash = '' } = {}) {
  const page = await newPage({ width, height, reducedMotion: true });
  await page.goto(join(folder, 'page.html'), hash);
  await wait(page);
  return page;
}
const current = `[...document.querySelectorAll('#groups [aria-current=true]')].map((e) => e.textContent)`;
const names = `[...document.querySelectorAll('#groups button')].map((e) => e.textContent)`;
const topOf = (id) => `Math.round(document.getElementById('${id}').getBoundingClientRect().top)`;

test('with two or more groups the bar names them, marks the current one and goes to its first stop', { skip },
  () => withChrome(async (newPage) => {
    const page = await opened(newPage, shop());
    assert.deepEqual(await page.evaluate(names), ['Booking', 'Repair', 'Money']);
    assert.deepEqual(await page.evaluate(current), ['Booking']);
    await page.evaluate(`document.querySelectorAll('#groups button')[1].click()`);
    await wait(page);
    assert.deepEqual(await page.evaluate(current), ['Repair']);
    assert.ok(await page.evaluate(topOf('repair')) < 120);
    assert.equal(await page.evaluate(`document.querySelectorAll('#contents a').length`), 9);
    await page.evaluate(`document.querySelector('#contents a[href="#money"]').click()`);
    await wait(page);
    assert.deepEqual(await page.evaluate(current), ['Money']);
    assert.deepEqual(page.errors, []);
  }));

test('a link to a section still lands on it under the contents list', { skip }, () => withChrome(async (newPage) => {
  const page = await opened(newPage, shop(), { hash: '#repair' });
  assert.ok(await page.evaluate(topOf('repair')) < 120);
}));

test('with fewer than two groups there is no bar and no list', { skip }, () => withChrome(async (newPage) => {
  const page = await opened(newPage, shop({ grouped: false }));
  assert.equal(await page.evaluate(`document.querySelector('#groups, #contents')`), null);
}));

test('on a narrow window the names scroll sideways in the bar and the page does not', { skip },
  () => withChrome(async (newPage) => {
    const long = (scene, sections) => sections.forEach((s) => { s.title = `${s.title} and everything that goes with it`; });
    const folder = shop({ change: long });
    for (const i of [0, 1, 2]) edit(folder, `text${i}.json`, (file) => ({ ...file, group: `${file.group} and what follows it` }));
    assert.equal(run(['build', folder]).status, 0);
    const page = await opened(newPage, folder, { width: 390, height: 844 });
    assert.equal(await page.evaluate('document.documentElement.scrollWidth <= 390'), true);
    assert.equal(await page.evaluate(`(e => e.scrollWidth > e.clientWidth)(document.querySelector('#groups'))`), true);
  }));
