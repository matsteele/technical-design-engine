// The sheet of stops and the page frame a stop by one rule.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';
const frames = (selector) => `[...document.querySelectorAll('${selector}')]
  .map((svg) => svg.getAttribute('viewBox').split(' ').map(Number))`;
/* The stops that frame something of their own: Scan frames one without on what it lights, the sheet on the whole */
const FRAMING = `stops.filter((stop) => (stop.open || []).length || (stop.view && stop.view !== 'all'))`;

test('the sheet gives each stop the frame the page gives its still', { skip }, () => withChrome(async (newPage) => {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    sections.at(-1).picture.view = ['till', 'cards', 'bank'];
    // A lit part far along the row: with it the view's names would be too small, so the page keeps to the view.
    for (let i = 0; i < 8; i += 1) scene.parts.push({ id: `bay${i}`, name: `Bay ${i}`, place: 'own', order: 6 + i });
    sections.push({ id: 'far', title: 'Far', picture: { open: ['jobs'], lit: ['bay7'] },
      body: [{ text: 'The far bay.', about: ['bay7'] }] });
  });
  for (const command of ['build', 'sheet']) assert.equal(run([command, folder]).status, 0);
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(folder, 'page.html'));
  await page.evaluate('new Promise((done) => setTimeout(done, 300))');
  const ids = await page.evaluate(`${FRAMING}.map((stop) => stop.id).filter((id) => inScan.has(id))`);
  const all = await page.evaluate('stops.map((stop) => stop.id)');
  assert.ok(ids.length > 3, ids.join(' '));
  const onPage = [];
  for (const id of ids) onPage.push(...await page.evaluate(frames(`#${id} .still svg`)));
  await page.goto(join(folder, 'made/sheet.html'));
  const onSheet = await page.evaluate(frames('.picture > svg'));
  assert.equal(onSheet.length, all.length);
  onPage.forEach((frame, i) => {
    const there = onSheet[all.indexOf(ids[i])];
    assert.ok(frame.every((v, at) => Math.abs(v - there[at]) <= 1), `${ids[i]}: page ${frame.map(Math.round)}, sheet ${there}`);
  });
}));
