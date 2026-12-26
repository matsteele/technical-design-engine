// The Scan reading as a document: the whole drawing once, small pictures under titles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { rested, run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The shop with a stop that repeats the one before it and one that shows the whole drawing again. */
function shop() {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    const after = (id, more) => sections.splice(sections.findIndex((s) => s.id === id) + 1, 0, more);
    const section = (id, title, picture) => ({ id, title, picture, body: [{ text: `${title}.` }] });
    after('sheet', section('again', 'The sheet again', { open: ['jobs'] }));
    sections.push(section('whole', 'The whole shop', {}));
  });
  assert.equal(run(['build', folder]).status, 0);
  return folder;
}

const PICTURES = `(() => {
  const column = document.querySelector('#text').getBoundingClientRect();
  return [...document.querySelectorAll('figure.still')].map((figure) => {
    const box = figure.querySelector('svg').getBoundingClientRect();
    return { at: figure.closest('section')?.id ?? 'start', height: box.height, width: box.width,
      left: box.left - column.left - 20, column: column.width - 40, label: figure.getAttribute('aria-label'),
      button: figure.tabIndex === 0 && figure.getAttribute('role') === 'button' };
  });
})()`;

test('the whole drawing once, then small pictures at the left of the text, none for a repeat', { skip }, () => withChrome(
  async (newPage) => {
    const folder = shop();
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      const page = await newPage({ width, height });
      await page.goto(join(folder, 'page.html'));
      await rested(page);
      const [whole, ...small] = await page.evaluate(PICTURES);
      assert.deepEqual([whole.at, whole.label], ['start', 'Open larger: Repair shop']);
      assert.ok(whole.height <= height * 0.45 + 0.5 && whole.width <= whole.column + 0.5, `${whole.width}x${whole.height}`);
      const at = small.map((picture) => picture.at);
      assert.ok(at.includes('sheet') && !at.includes('again') && !at.includes('whole'), at.join(' '));
      for (const picture of small) {
        assert.ok(picture.height <= 220.5 && picture.width <= picture.column + 0.5, `${picture.at} ${picture.height}`);
        assert.ok(Math.abs(picture.left) < 1, `${picture.at} stands ${picture.left} px in`);
        assert.ok(picture.button, picture.at);
      }
      assert.equal(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
      assert.deepEqual(page.errors, []);
      await page.close();
    }
  }));

test('a small picture opens larger on a click, Enter and Space', { skip }, () => withChrome(async (newPage) => {
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(shop(), 'page.html'));
  await rested(page);
  const figure = `document.querySelector('#overview figure.still')`;
  for (const act of [
    () => page.evaluate(`${figure}.click()`),
    async () => { await page.evaluate(`${figure}.focus()`); await page.press('Enter', 'Enter', 13, '\r'); },
    async () => { await page.evaluate(`${figure}.focus()`); await page.press(' ', 'Space', 32, ' '); },
  ]) {
    await act();
    const [open, larger, small] = await page.evaluate(`[document.getElementById('drawer').open,
      document.querySelector('.zoomed svg')?.getBoundingClientRect().height,
      ${figure}.querySelector('svg').getBoundingClientRect().height]`);
    assert.ok(open && larger > small, `${larger} over ${small}`);
    await page.evaluate(`document.getElementById('drawer').close()`);
  }
  assert.deepEqual(page.errors, []);
}));
