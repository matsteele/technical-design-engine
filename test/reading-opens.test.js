import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { edit, run, sampleDesign } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';
const reading = `document.body.classList.contains('scroll') ? 'scroll' : 'scan'`;

test('opens takes "scan" or "scroll" only', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, opens: 'sideways' }));
  const built = run(['build', folder]);
  assert.equal(built.status, 1);
  assert.match(built.stderr, /'opens' must be "scan" or "scroll"/);
});

test('a page that opens in Scroll does so at a link and on a phone, and an address may name the reading', { skip }, () => withChrome(async (newPage) => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, opens: 'scroll' }));
  assert.equal(run(['build', folder]).status, 0);
  const cases = [
    [1440, '', 'scroll'], [1440, '#data', 'scroll'], [1440, '#scroll-data', 'scroll'], [1440, '#no-such-thing', 'scroll'],
    [390, '', 'scroll'], [390, '#data', 'scroll'], [390, '#scan/data', 'scan'], [1440, '#scan/data', 'scan'],
  ];
  for (const [width, hash, expected] of cases) {
    const page = await newPage({ width, height: 844 });
    await page.goto(join(folder, 'page.html'), hash);
    assert.equal(await page.evaluate(reading), expected, `${width} ${hash}`);
    if (!hash) assert.equal(await page.evaluate('scrollY'), 0, 'opening does not scroll past the title');
    await page.close();
  }
  const plain = sampleDesign();
  run(['build', plain]);
  for (const [width, hash, expected] of [[1440, '', 'scan'], [1440, '#data', 'scan'], [390, '', 'scan'],
    [390, '#data', 'scan'], [390, '#scroll/data', 'scroll'], [1440, '#scroll-data', 'scroll']]) {
    const page = await newPage({ width, height: 844 });
    await page.goto(join(plain, 'page.html'), hash);
    assert.equal(await page.evaluate(reading), expected, `opens in Scan: ${width} ${hash}`);
    await page.close();
  }
}));
