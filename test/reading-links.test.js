// Where an address and a link leave the reader, in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { edit, rested, run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';
const SIZES = [[1440, 900], [390, 844]];
const DEEP = '#parts/deep';

/** The shop, built, with a point deep in the text and a link to it in the first section. */
function shop(config = {}) {
  const change = (scene, sections) => {
    sections[5].body.push({ id: 'deep', text: 'A point deep in the text.' });
    sections[0].body.push({ text: `See [the deep point](${DEEP}).` });
  };
  const folder = writeShop(join(temporary(), 'shop'), change);
  edit(folder, 'design.json', (old) => ({ ...old, ...config }));
  const built = run(['build', folder]);
  assert.equal(built.status, 0, built.stderr);
  return join(folder, 'page.html');
}

async function opened(newPage, path, [width, height], hash = '') {
  const page = await newPage({ width, height, reducedMotion: true });
  await page.goto(path, hash);
  await rested(page);
  return page;
}

const follow = `document.querySelector('#text a[href="${DEEP}"]').click()`;
const facts = `(() => {
  const scroll = document.body.classList.contains('scroll'), nav = document.querySelector('nav').offsetHeight;
  const strip = !scroll && innerWidth < 900 ? document.querySelector('#contents')?.offsetHeight ?? 0 : 0;
  const bar = nav + strip;                       // in a narrow Scan the contents' strip stands under the bar
  const covered = scroll && innerWidth < 768 ? nav + document.querySelector('#stage').offsetHeight : 0;
  return { reading: scroll ? 'scroll' : 'scan', hash: location.hash, bar, covered,
    line: covered + (innerHeight - covered) * .4,
    top: document.getElementById('parts/deep').getBoundingClientRect().top,
    stop: document.querySelector('#stage')?.dataset.stop };
})()`;

/** The point stands where it can be read: under the bar in Scan, just above the reading line in Scroll. */
async function assertPoint(page, reading, where, address = DEEP) {
  const seen = await page.evaluate(facts), said = `${where}: ${JSON.stringify(seen)}`;
  assert.equal(seen.reading, reading, said);
  assert.equal(seen.hash, address, said);
  if (reading === 'scan') assert.ok(seen.top >= seen.bar && seen.top <= seen.bar + 16, said);
  else {
    assert.ok(seen.top >= seen.covered && seen.top <= seen.line && seen.top >= seen.line - 16, said);
    assert.equal(seen.stop, 'parts', said);
  }
}

const pick = (mode) => `document.querySelector('[data-mode=${mode}]').click()`;

test('a link keeps the reading the reader is in', { skip }, () => withChrome(async (newPage) => {
  const inScan = shop(), inScroll = shop({ opens: 'scroll' });
  for (const size of SIZES) {
    let page = await opened(newPage, inScan, size);
    await page.evaluate(pick('scroll'));
    await rested(page);
    await page.evaluate(follow);
    await rested(page);
    // in Scroll the address then names the reading, which is not the page's own
    await assertPoint(page, 'scroll', `${size[0]}, opens in Scan, picked Scroll`, '#scroll/parts/deep');
    await page.close();
    page = await opened(newPage, inScroll, size, '#scan/overview');
    await page.evaluate(follow);
    await rested(page);
    await assertPoint(page, 'scan', `${size[0]}, opens in Scroll, reading in Scan`);
    assert.deepEqual(page.errors, []);
    await page.close();
  }
}));

test('an address that cannot be decoded counts as none', { skip }, () => withChrome(async (newPage) => {
  for (const [reading, config] of [['scan', {}], ['scroll', { opens: 'scroll' }]]) {
    const page = await opened(newPage, shop(config), SIZES[0], '#100%');
    assert.equal((await page.evaluate(facts)).reading, reading);
    await page.evaluate('scrollTo(0, 2000)');
    await rested(page);
    assert.deepEqual(page.errors, []);
    await page.close();
  }
}));

test('the address of a point, loaded or clicked again, leaves the point in sight', { skip },
  () => withChrome(async (newPage) => {
    for (const [reading, config] of [['scan', {}], ['scroll', { opens: 'scroll' }]]) {
      const path = shop(config);
      for (const size of SIZES) {
        const page = await opened(newPage, path, size, DEEP);
        await assertPoint(page, reading, `${size[0]}, loaded`);
        await page.evaluate(`scrollTo(0, 0); ${follow}`);
        await rested(page);
        await assertPoint(page, reading, `${size[0]}, clicked at the same address`);
        assert.deepEqual(page.errors, []);
        await page.close();
      }
    }
  }));

test('a change of reading measures the bar and the drawing before it scrolls', { skip }, () => withChrome(async (newPage) => {
  const page = await opened(newPage, shop(), SIZES[1]);
  // no observer has run between the change and the reading of where the point stands
  const off = await page.evaluate(`(() => {
    document.documentElement.style.removeProperty('--bar');
    document.body.style.removeProperty('--stage-high');
    const point = document.getElementById('parts/deep');
    setMode('scroll', point);
    const covered = document.querySelector('nav').offsetHeight + document.querySelector('#stage').offsetHeight;
    return point.getBoundingClientRect().top - (covered + (innerHeight - covered) * .4 - 8);
  })()`);
  assert.ok(Math.abs(off) < 1, `${off} px from where it comes to rest`);
  assert.deepEqual(page.errors, []);
}));
