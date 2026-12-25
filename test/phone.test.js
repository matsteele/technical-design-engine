// No name of an opened view is too small to read on a phone, and what a stop does not light is not named there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { BILL, SAFETY, writeShop } from './shop.js';
import { edit, run, temporary, until } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The shop with boards, gates and steps on a board beside its stacks, one item lit at a stop of each. */
function shop() {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    scene.views.push(structuredClone(BILL), structuredClone(SAFETY));
    for (const [id, open, lit] of [['billed', 'bill', 'bill.billed'], ['checked', 'safety', 'safety.brakes']]) {
      sections.push({ id, title: id, picture: { open: [open], lit: [lit] }, body: [{ text: 'Checked.' }] });
    }
  });
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return folder;
}

const NAMES = `[...document.querySelectorAll('#stage svg g[data-made] text')]
  .filter((text) => text.getClientRects().length && text.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
  .map((text) => {
    const { a, b } = text.getScreenCTM();
    return [text.textContent, parseFloat(getComputedStyle(text).fontSize) * Math.hypot(a, b), text.classList.contains('dim')];
  })`;

test('at 390 every name an opened view shows is 9 px or more, and none is an unlit one', { skip }, () => withChrome(
  async (newPage) => {
    const folder = shop();
    const page = await newPage({ width: 390, height: 844, reducedMotion: true });
    await page.goto(join(folder, 'page.html'));
    await page.evaluate("document.querySelector('[data-mode=\"scroll\"]').click()");
    for (const stop of ['today', 'parts', 'billed', 'checked']) {
      const names = await page.evaluate(`document.getElementById('${stop}').scrollIntoView({ behavior: 'instant' });
        new Promise((done) => setTimeout(() => done(${NAMES}), 400))`);
      assert.ok(names.length, `${stop} shows names`);
      assert.deepEqual(names.filter(([, px, dim]) => px < 9 || dim), [], stop);
    }
  },
));

test('at 390 a drawing too small to read opens larger on a tap, and its names are then 9 px or more', { skip }, () => withChrome(
  async (newPage) => {
    const page = await newPage({ width: 390, height: 844, reducedMotion: true });
    await page.goto(join(shop(), 'page.html'), '#scroll/overview');
    await until(page, "document.querySelector('#stage').classList.contains('zoom')");
    assert.equal(await page.evaluate("document.querySelector('#stage').getAttribute('role')"), 'button');
    await page.evaluate("document.querySelector('#stage g[id$=part-workshop]').dispatchEvent(new MouseEvent('click', { bubbles: true }))");
    const [open, sizes] = await page.evaluate(`[document.querySelector('#drawer').open,
      [...document.querySelectorAll('#drawer text')].filter((t) => t.textContent.trim() && t.getClientRects().length && !t.closest('.cropped, .away'))
        .map((t) => parseFloat(getComputedStyle(t).fontSize) * Math.hypot(t.getScreenCTM().a, t.getScreenCTM().b))]`);
    assert.equal(open, true);
    assert.ok(sizes.length && Math.min(...sizes) >= 9, `smallest ${Math.min(...sizes)}`);
    await page.close();
    const wide = await newPage({ width: 1440, height: 900, reducedMotion: true });
    await wide.goto(join(shop(), 'page.html'), '#scroll/overview');
    await until(wide, "document.querySelector('#stage').hasAttribute('data-rest')");
    assert.equal(await wide.evaluate("document.querySelector('#stage').classList.contains('zoom')"), false);
  },
));

test('at 390 the names of a view on its way out keep their size', { skip }, () => withChrome(async (newPage) => {
  const page = await newPage({ width: 390, height: 844 });
  await page.goto(join(shop(), 'page.html'), '#scroll/billed');
  const sizes = "[...document.querySelectorAll('#stage g[id=stage-open-bill] text')].map((t) => getComputedStyle(t).fontSize).join()";
  await until(page, "document.querySelector('#stage').hasAttribute('data-rest')");
  const before = await page.evaluate(sizes);
  assert.equal(await page.evaluate("document.querySelector('#stage').dataset.stop"), 'billed');
  // Read in the frame after the stage has turned to the next stop, while the boards are still leaving.
  const after = await page.evaluate(`document.getElementById('money').scrollIntoView({ behavior: 'instant' });
    new Promise((done) => { const look = () => document.querySelector('#stage').dataset.stop === 'money'
      ? done(${sizes}) : requestAnimationFrame(look); look(); })`);
  assert.ok(before);
  assert.equal(after, before);
}));

test('at 390 compared lines keep their names where another board is lit', { skip }, () => withChrome(async (newPage) => {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    scene.views.push(structuredClone(BILL));
    sections.push({ id: 'booked', title: 'booked', picture: { open: ['bill'], lit: ['bill.booked'] }, body: [{ text: 'In.' }] });
  });
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  assert.equal(run(['build', folder]).status, 0);
  const page = await newPage({ width: 390, height: 844, reducedMotion: true });
  await page.goto(join(folder, 'page.html'), '#scroll/booked');
  await until(page, "document.querySelector('#stage').hasAttribute('data-rest')");
  const names = (await page.evaluate(NAMES)).map(([name]) => name);
  assert.deepEqual(names.sort(), ['Booked in', 'Charged', 'Extra', 'Quoted', 'work']);
}));
