// The look in a browser: a full check of a design that uses all of it, and what the style rules settle on the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { edit, run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';
const INK = 'rgb(35, 39, 43)';
const ACCENT = 'rgb(194, 90, 0)';

/** The shop with the look, one lift, and a mark on the focus part. */
function shop() {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    scene.parts.find((part) => part.id === 'workshop').mark = 'tick';
    sections.splice(1, 0, { id: 'new', title: 'A new job sheet', picture: { lit: ['job-sheet', 'shop'], lift: ['job-sheet'] },
      body: [{ text: 'The job sheet is new.', about: ['job-sheet'] }] });
  });
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return folder;
}

const STROKE = (selector) => `[...new Set([...document.querySelectorAll('#overview .still ${selector}')]
  .map((e) => getComputedStyle(e).stroke))]`;

test('a lift, a marked focus and the layer names pass the full check', { skip }, () => {
  const result = run(['check', '--full', shop()]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test('the focus mark stays ink, only hover is orange, and hover still outlines in orange', { skip }, () => withChrome(
  async (newPage) => {
    const folder = shop();
    const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
    await page.goto(join(folder, 'page.html'));
    await page.evaluate('new Promise((done) => setTimeout(done, 300))');
    assert.deepEqual(await page.evaluate(STROKE('.main g.art polyline')), [INK]);
    assert.deepEqual(await page.evaluate(STROKE('.leg.headed line.near')), ['none']); // its pipe stands for it
    assert.deepEqual(await page.evaluate(STROKE('.leg:not(.headed) line')), [INK]);
    assert.deepEqual(await page.evaluate(STROKE('[data-part="workshop"] > polygon')), [INK]);
    await page.evaluate(`document.querySelector('#overview .points-at, #overview [data-about]')
      .dispatchEvent(new MouseEvent('mouseenter'))`);
    assert.deepEqual(await page.evaluate(STROKE('[data-part="workshop"] > polygon')), [ACCENT]);
    assert.deepEqual(page.errors, []);
  }));

const FILL = (part) => `getComputedStyle(document.querySelector('#new .still [data-part="${part}"] .top')).fill`;

test('only the work a stop lights takes the strong fill: lit ground takes the pale one', { skip }, () => withChrome(
  async (newPage) => {
    const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
    await page.goto(join(shop(), 'page.html'));
    await page.evaluate('new Promise((done) => setTimeout(done, 300))');
    assert.equal(await page.evaluate(FILL('job-sheet')), 'rgb(180, 216, 223)'); // --subject-top
    assert.equal(await page.evaluate(FILL('shop')), 'rgb(228, 240, 242)'); // --rest-top
  }));
