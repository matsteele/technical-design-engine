// The frame every design has: tabs from groups or eyebrows, and the number line over each title.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { edit, gives, read, rested, run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The shop in one text file with no group, its sections under the eyebrows `name(i)` gives. */
function shop(name) {
  const folder = writeShop(join(temporary(), 'shop'));
  edit(folder, 'text.json', (text) => {
    text.sections.forEach((section, i) => { section.eyebrow = name(i); });
  });
  const built = run(['build', folder]);
  assert.equal(built.status, 0, built.stderr);
  return folder;
}
const lines = (folder) => [...read(folder, 'page.html').matchAll(/<p class="eyebrow">(.*?)<\/p>/g)].map((m) => m[1]);
const tabs = `[...document.querySelectorAll('#groups button')].map((e) => e.textContent)`;
const current = `[...document.querySelectorAll('#groups [aria-current=true]')].map((e) => e.textContent)`;
const NAMES = Array.from({ length: 11 }, (_, i) => `Area of work ${i + 1}`);

test('with no group anywhere, neighbouring eyebrows are the tabs and the numbers restart', () => {
  const folder = shop((i) => ['Booking · one', 'Booking · two', 'Booking', 'Money'][i] ?? 'Money · more');
  assert.deepEqual(lines(folder).slice(0, 5), ['<b>01</b> · Booking · one', '<b>02</b> · Booking · two',
    '<b>03</b> · Booking', '<b>01</b> · Money', '<b>02</b> · Money · more']);
  assert.doesNotMatch(read(folder, 'page.html'), /<p class="group">/);
});

test('eleven tabs stay on one line and scroll inside the bar, with the current one in sight', { skip },
  () => withChrome(async (newPage) => {
    const folder = shop((i) => NAMES[Math.min(i, 10)]);
    for (const [width, hash] of [[1440, ''], [1440, '#scroll/money'], [390, '#money']]) {
      const page = await newPage({ width, height: 844, reducedMotion: true });
      await page.goto(join(folder, 'page.html'), hash);
      await rested(page);
      const count = await page.evaluate(`document.querySelectorAll('#text section').length`);
      assert.equal((await page.evaluate(tabs)).length, Math.min(count, 11));
      assert.equal(await page.evaluate(`new Set([...document.querySelectorAll('#groups button')].map((b) => b.offsetTop)).size`), 1);
      assert.equal(await page.evaluate('document.documentElement.scrollWidth'), width);
      await page.evaluate(`[...document.querySelectorAll('#text section')].at(-1).scrollIntoView({behavior: 'instant'})`);
      await gives(page, `(() => { const bar = document.querySelector('#groups').getBoundingClientRect(),
        tab = document.querySelector('#groups [aria-current=true]')?.getBoundingClientRect();
        return Boolean(tab) && tab.left >= bar.left - 1 && tab.right <= bar.right + 1; })()`, true);
      assert.equal((await page.evaluate(current)).length, 1);
      await page.close();
    }
  }));

test('without scripts the eyebrow groups are links in the bar', { skip }, () => withChrome(async (newPage) => {
  const folder = shop((i) => NAMES[Math.min(i, 2)]);
  const page = await newPage({ width: 1440, height: 900 });
  await page.call('Emulation.setScriptExecutionDisabled', { value: true });
  await page.goto(join(folder, 'page.html'));
  const { result } = await page.call('Runtime.evaluate', { returnByValue: true,
    expression: `[...document.querySelectorAll('nav a')].map((a) => [a.textContent, a.checkVisibility()])` });
  assert.deepEqual(result.value, NAMES.slice(0, 3).map((name) => [name, true]));
}));

test('with neither groups nor eyebrows there are no tabs', { skip }, () => withChrome(async (newPage) => {
  const folder = shop(() => undefined);
  assert.match(lines(folder)[1], /^<b>02<\/b>$/);
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(folder, 'page.html'));
  await rested(page);
  assert.equal(await page.evaluate(`document.querySelector('#groups')`), null);
}));
