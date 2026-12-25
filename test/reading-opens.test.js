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

test('the page opens in the named reading, in Scan at a section link and on a phone with no address', { skip }, () => withChrome(async (newPage) => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, opens: 'scroll' }));
  assert.equal(run(['build', folder]).status, 0);
  const cases = [
    [1440, '', 'scroll'], [1440, '#data', 'scan'], [1440, '#scroll-data', 'scroll'], [1440, '#no-such-thing', 'scroll'],
    [390, '', 'scan'], [390, '#scroll-data', 'scroll'],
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
  const page = await newPage({ width: 1440, height: 900 });
  await page.goto(join(plain, 'page.html'));
  assert.equal(await page.evaluate(reading), 'scan');
}));
