// The stage's one clock, in a browser: opening, a change of mind, a jump, and paths that light after their boxes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { BILL, SAFETY, writeShop } from './shop.js';
import { edit, run, temporary, until } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

function shop() {
  const folder = writeShop(join(temporary(), 'shop'));
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return folder;
}
const folder = skip ? null : shop();

const go = (id) => `document.getElementById('${id}').scrollIntoView({ behavior: 'instant', block: 'start' })`;
const wait = (ms) => `new Promise((done) => setTimeout(done, ${ms}))`;
const POINTS = "document.querySelector('#stage g[id$=part-job-sheet] polygon[data-s-points]')";
const NOW = `${POINTS}.getAttribute('points')`;
const SETTLED = `${POINTS}.getAttribute('data-s-points')`;
const AT_REST = "document.querySelector('#stage').hasAttribute('data-rest')";
const numbers = (points) => points.split(/[ ,]+/).map(Number);
// A scroll is followed a frame later, so wait a little before asking for rest.
async function rest(page) {
  await page.evaluate(wait(150));
  await until(page, AT_REST);
}

async function stage(newPage, options = {}, address = '') {
  const page = await newPage({ width: 1440, height: 900, ...options });
  await page.goto(join(folder, 'page.html'), address);
  await page.evaluate("document.querySelector('[data-mode=\"scroll\"]').click()");
  await page.evaluate(wait(200));
  return page;
}

test('opening moves every number from closed to settled, and leaving brings it back', { skip }, () => withChrome(
  async (newPage) => {
    const page = await stage(newPage);
    const closed = await page.evaluate(NOW);
    // The first number that differs from the closed one, taken in its own frame: a fixed wait can miss the middle.
    const [midway, rested, end] = await page.evaluate(`${go('sheet')}; new Promise((done) => { const look = () => (
      ${NOW} !== '${closed}' ? done([${NOW}, ${AT_REST}, ${SETTLED}]) : requestAnimationFrame(look)); look(); })`);
    assert.equal(rested, false);
    assert.notEqual(midway, end);
    await rest(page);
    assert.deepEqual(numbers(await page.evaluate(NOW)), numbers(end));
    await page.evaluate(go('overview'));
    await rest(page);
    assert.deepEqual(numbers(await page.evaluate(NOW)), numbers(closed));
  },
));

test('a change of mind turns round where it is', { skip }, () => withChrome(async (newPage) => {
  const page = await stage(newPage);
  await page.evaluate(`window.seen = []; (function look() {
    seen.push(${POINTS}.getAttribute('points').split(/[ ,]+/).map(Number)[0]); requestAnimationFrame(look); })()`);
  await page.evaluate(`${go('sheet')}; ${wait(400)}; `);
  await page.evaluate(`${go('overview')}; ${wait(1200)}`);
  const seen = await page.evaluate('window.seen');
  const travel = Math.abs(Number((await page.evaluate(SETTLED)).split(/[ ,]+/)[0]) - seen[0]);
  const steps = seen.slice(1).map((value, i) => Math.abs(value - seen[i]));
  assert.ok(Math.max(...steps) < travel / 4, `a jump of ${Math.max(...steps)} in ${travel}`);
  assert.ok(Math.abs(seen.at(-1) - seen[0]) < 0.01);
}));

test('a path never lights before both boxes it joins', { skip }, () => withChrome(async (newPage) => {
  const page = await stage(newPage);
  await page.evaluate(go('visit'));
  await rest(page);
  await page.evaluate(`window.early = []; window.lighted = 0;
    new MutationObserver(() => {
      for (const way of document.querySelectorAll('#stage path.way.on')) {
        window.lighted += 1;
        const { from, to } = way.parentElement.dataset;
        for (const id of [from, ...to.split(' ')]) {
          const box = document.querySelector('#stage g[id$="part-' + id + '"]');
          if (!box.classList.contains('lit')) window.early.push(id);
        }
      }
    }).observe(document.querySelector('#stage'), { subtree: true, attributeFilter: ['class'] });
    ${go('money')}`);
  await rest(page);
  assert.deepEqual(await page.evaluate('window.early'), []);
  assert.ok(await page.evaluate('window.lighted') > 0);
}));

test('a jump, reduced motion and ?motion=off show the end at once', { skip }, () => withChrome(async (newPage) => {
  for (const [options, address, to] of [[{}, '', 'repair'], [{ reducedMotion: true }, '', 'sheet'], [{}, '?motion=off', 'sheet']]) {
    const page = await stage(newPage, options, address);
    const at = await page.evaluate(`${go(to)}; new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(
      () => done([${AT_REST}, ${NOW}, ${SETTLED}]))))`);
    assert.deepEqual([at[0], numbers(at[1])], [true, numbers(at[2])], `${to} ${address}`);
    await page.close();
  }
}));

// The opened view of this stop is on show: its group, its sheets, and its part hidden or kept as a direct visit has it.
const SHOWN = `[...document.querySelectorAll('#stage g[data-made]')].filter((g) => g.style.display !== 'none' && g.style.opacity !== '0')
  .map((g) => g.dataset.open)`;
const dot = (n) => `document.querySelectorAll('#dots button')[${n}].click()`;

test('a jump back to a view that was on its way out shows it', { skip }, () => withChrome(async (newPage) => {
  const page = await stage(newPage);
  await page.evaluate(go('sheet'));
  await rest(page);
  // On to the shop, and within the jump time of that, by its dot to another stop of the same view.
  await page.evaluate(`${go('overview')}; new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))`);
  await page.evaluate(dot(2));
  await rest(page);
  assert.deepEqual(await page.evaluate(SHOWN), ['jobs']);
}));

test('a wheel jerk over a stop and back shows the view again', { skip }, () => withChrome(async (newPage) => {
  const page = await stage(newPage);
  await page.evaluate(go('sheet'));
  await rest(page);
  await page.evaluate(`${go('overview')}; ${wait(60)}`);
  await page.evaluate(`${go('sheet')}; ${wait(60)}`);
  await rest(page);
  assert.deepEqual(await page.evaluate(SHOWN), ['jobs']);
}));

test('a change of mind between boards and another view does not make the building jump', { skip }, () => withChrome(
  async (newPage) => {
    const mixed = writeShop(join(temporary(), 'shop'), (scene, sections) => {
      scene.views.push(structuredClone(BILL), structuredClone(SAFETY));
      for (const [id, open] of [['billed', 'bill'], ['checked', 'safety']]) {
        sections.push({ id, title: id, picture: { open: [open] }, body: [{ text: 'Checked.' }] });
      }
      sections.push({ id: 'done', title: 'done', picture: { lit: ['till'] }, body: [{ text: 'Done.' }] });
    });
    edit(mixed, 'design.json', (config) => ({ ...config, look: 'perspective' }));
    assert.equal(run(['build', mixed]).status, 0);
    // From a closed stop next to the first one, since a stop further off is shown at once.
    for (const [from, first, then, after] of [['money', 'billed', 'checked', 400], ['done', 'checked', 'billed', 600]]) {
      const page = await newPage({ width: 1440, height: 900 });
      await page.goto(join(mixed, 'page.html'), `#scroll/${from}`);
      await rest(page);
      await page.evaluate(`window.seen = []; (function look() {
        seen.push(Number(${NOW}.split(/[ ,]+/)[0])); requestAnimationFrame(look); })()`);
      await page.evaluate(`${go(first)}; ${wait(after)}`);
      await page.evaluate(`${go(then)}; ${wait(200)}`);
      await rest(page);
      const seen = await page.evaluate('window.seen');
      const travel = Math.max(...seen) - Math.min(...seen);
      const steps = seen.slice(1).map((value, i) => Math.abs(value - seen[i]));
      assert.ok(travel > 0 && Math.max(...steps) < travel / 5, `${first}, ${then}: a jump of ${Math.max(...steps)} in ${travel}`);
      await page.close();
    }
  },
));
