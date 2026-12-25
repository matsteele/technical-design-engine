// The boards' motion on the stage's clock, in a browser: out of the shelf first, the turn last, and back again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { BILL, writeShop } from './shop.js';
import { edit, run, temporary, until } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

function shop() {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    scene.views.push(structuredClone(BILL));
    sections.push({ id: 'billed', title: 'The bill', picture: { open: ['bill'] }, body: [{ text: 'Billed.' }] });
  });
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return folder;
}

const BOARD = "document.querySelector('#stage g[data-item=\"bill.booked\"] polygon.front')";
const PART = "document.querySelector('#stage g[id$=part-till] polygon[data-s-points]')";
/* The stage held at one position on its way to the boards */
const AT = (p) => `clock.p = ${p}; draw(clock); [${BOARD}.getAttribute('points'), ${PART}.getAttribute('points'),
  document.querySelector('#stage g[data-item="bill.booked"] .label').getAttribute('opacity')]`;

test('the camera holds until the boards turn, and they are named last', { skip }, () => withChrome(async (newPage) => {
  const folder = shop();
  const page = await newPage({ width: 1440, height: 900 });
  await page.goto(join(folder, 'page.html'));
  await page.evaluate("document.querySelector('[data-mode=\"scroll\"]').click()");
  await page.evaluate("document.getElementById('money').scrollIntoView({ behavior: 'instant' })");
  await until(page, "document.querySelector('#stage').hasAttribute('data-rest')");
  await page.evaluate(`document.getElementById('billed').scrollIntoView({ behavior: 'instant' });
    new Promise((done) => setTimeout(done, 80)).then(() => cancelAnimationFrame(clock.frame))`);
  const [shut, spread, settled] = [await page.evaluate(AT(0)), await page.evaluate(AT(540)), await page.evaluate(AT(1000))];
  assert.equal(await page.evaluate('clock.kind'), 'boards');
  assert.notEqual(spread[0], shut[0], 'the boards have come out');
  assert.equal(spread[1], shut[1], 'the building has not turned');
  assert.notEqual(settled[1], shut[1]);
  assert.deepEqual([spread[2], settled[2]], ['0', '1']);
}));
