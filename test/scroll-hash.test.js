// A page opened straight at a stop of the Scroll reading that opens a view.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

test('a page opened at #scroll- on a stop with an opened view runs to its end', { skip }, () => withChrome(async (newPage) => {
  const folder = writeShop(join(temporary(), 'shop'));
  assert.equal(run(['build', folder]).status, 0);
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(folder, 'page.html'), '#scroll-sheet');
  await page.evaluate('new Promise((done) => setTimeout(done, 300))');
  assert.deepEqual(page.errors, []);
  assert.equal(await page.evaluate("document.documentElement.dataset.ready !== undefined"), true);
}));
