import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { drawnDesign, run, wideDrawing } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

const MEASURE = `JSON.stringify([...document.querySelectorAll('.still')].map((figure) => {
  const svg = figure.querySelector('svg').getBoundingClientRect(), box = figure.getBoundingClientRect();
  return {width: svg.width, height: svg.height, box: box.width, right: svg.right, left: svg.left,
    zoom: figure.classList.contains('zoom'), tabindex: figure.getAttribute('tabindex'),
    page: document.documentElement.scrollWidth, window: [innerWidth, innerHeight]};
}))`;

async function open(newPage, svg, width, height) {
  const folder = drawnDesign(svg);
  const built = run(['build', folder]);
  assert.equal(built.status, 0, built.stderr);
  const page = await newPage({ width, height });
  await page.goto(join(folder, 'page.html'));
  await page.evaluate('new Promise((done) => setTimeout(done, 200))');
  return page;
}

test('a still never passes its column or the screen, and is small under a title', { skip }, () => withChrome(async (newPage) => {
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844], [1440, 400]]) {
    const page = await open(newPage, wideDrawing(), width, height);
    const stills = JSON.parse(await page.evaluate(MEASURE));
    assert.equal(stills.length, 3);                        // the whole drawing, then one for each section
    for (const [n, still] of stills.entries()) {
      assert.ok(still.width <= still.box + 0.5 && still.left >= 0 && still.right <= width, `width at ${width}`);
      assert.ok(still.box <= Math.min(1200, width - 32) + 0.5);
      assert.ok(still.height <= (n ? Math.min(220, height) : height * 0.45) + 0.5, `height at ${width}x${height}`);
      assert.ok(still.page <= width);
    }
    await page.close();
  }
}));

test('a still with names too small opens larger in the drawer on tap or Enter', { skip }, () => withChrome(async (newPage) => {
  const phone = await open(newPage, wideDrawing(), 390, 844);
  const [still] = JSON.parse(await phone.evaluate(MEASURE));
  assert.deepEqual([still.zoom, still.tabindex], [true, '0']);
  const drawer = `(() => { const d = document.getElementById('drawer'), holder = d.querySelector('.zoomed');
    const size = () => parseFloat(holder.querySelector('text').getAttribute('font-size'))
      * holder.querySelector('text').getScreenCTM().a;
    return d.open && {name: size(), scrolls: holder.scrollWidth > holder.clientWidth + 100}; })()`;
  for (const act of [
    () => phone.evaluate(`document.querySelector('.still').click()`),
    async () => {
      await phone.evaluate(`document.querySelector('.still').focus()`);
      await phone.press('Enter', 'Enter', 13, '\r');
    },
  ]) {
    await act();
    const shown = await phone.evaluate(drawer);
    assert.ok(shown.name >= 9, `the name is ${shown.name}px in the drawer`);
    assert.equal(shown.scrolls, true);
    await phone.evaluate(`document.getElementById('drawer').close()`);
  }
}));

test('a still whose names read opens larger too', { skip }, () => withChrome(async (newPage) => {
  const wide = await open(newPage, wideDrawing(), 1440, 900);
  const [still] = JSON.parse(await wide.evaluate(MEASURE));
  assert.deepEqual([still.zoom, still.tabindex], [true, '0']);
  await wide.evaluate(`document.querySelector('.still').click()`);
  assert.equal(await wide.evaluate(`document.getElementById('drawer').open`), true);
  assert.deepEqual(wide.errors, []);
}));
