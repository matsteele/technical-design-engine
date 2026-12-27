// The reader's switch to dark, in a browser whose computer is set to dark: the page still opens light.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { edit, gives, rested, run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

const TABS = ['Booking and collection', 'Reminders and follow-ups', 'Repairs in the workshop', 'Payments and the bank',
  'Parts and the suppliers', 'Customers and their bikes', 'Records kept at the desk', 'Safety before handing back',
  'Reports for the accountant', 'Opening hours and staffing'];

/** The turning shop, built, with a tab for every one of ten long names. */
function shop() {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    sections.push({ ...sections[0], id: 'last' }, { ...sections[0], id: 'after' });
    // Eyebrows make tabs only where one stretch holds two stops: the last two share a name
    sections.forEach((section, i) => { section.eyebrow = TABS[Math.min(i, TABS.length - 1)]; });
  });
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  const built = run(['build', folder]);
  assert.equal(built.status, 0, built.stderr);
  return join(folder, 'page.html');
}

/** A page whose computer is set to dark. */
async function onADarkComputer(newPage, path, { width = 1440, height = 900, before, hash = '#scroll/today' } = {}) {
  const page = await newPage({ width, height, reducedMotion: true });
  await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' },
    { name: 'prefers-reduced-motion', value: 'reduce' }] });
  if (before) await page.call('Page.addScriptToEvaluateOnNewDocument', { source: before });
  await page.goto(path, hash);
  await rested(page);
  return page;
}

// The page's ground and words, a face of the drawing, and the top of a sheet and a name of the opened view.
const colours = `(() => {
  const of = (selector, what) => getComputedStyle(document.querySelector(selector))[what];
  return [of('body', 'backgroundColor'), of('body', 'color'), of('#stage [id^="stage-part-"] polygon', 'fill'),
    of('#stage g[data-made]:not([style*=none]) polygon', 'fill'), of('#stage g[data-made]:not([style*=none]) text', 'fill'),
    of('html', 'colorScheme')];
})()`;
const pressed = `document.querySelector('#scheme').getAttribute('aria-pressed')`;
const click = `document.querySelector('#scheme').click()`;

test('the page opens light, the switch turns all of it dark and back, and the choice is kept', { skip },
  () => withChrome(async (newPage) => {
    const path = shop();
    // What the page holds when its root is first marked: nothing has been painted yet.
    const page = await onADarkComputer(newPage, path, { before: `new MutationObserver(() => {
      if (document.documentElement?.dataset.scheme) window.paintedBefore ??= performance.getEntriesByType('paint').length;
    }).observe(document, {subtree: true, childList: true, attributes: true});` });
    const light = await page.evaluate(colours);
    assert.deepEqual([light[0], light[5], await page.evaluate(pressed)], ['rgb(255, 255, 255)', 'light', 'false']);
    await page.evaluate(click);
    const dark = await page.evaluate(colours);
    assert.deepEqual([dark[0], dark[5], await page.evaluate(pressed)], ['rgb(23, 25, 28)', 'dark', 'true']);
    light.forEach((colour, i) => assert.notEqual(dark[i], colour, `colour ${i} did not change`));
    await page.call('Page.reload');
    await gives(page, colours, dark, 'after a reload');
    assert.equal(await page.evaluate('window.paintedBefore'), 0);
    await page.evaluate(click);
    assert.deepEqual(await page.evaluate(colours), light);
    await page.evaluate(`localStorage.removeItem('design-scheme')`);
    assert.deepEqual(page.errors, []);
  }));

test('where storage is refused the switch works, by keyboard too', { skip }, () => withChrome(async (newPage) => {
  const page = await onADarkComputer(newPage, shop(), {
    before: `Object.defineProperty(window, 'localStorage', {get() { throw new DOMException('refused', 'SecurityError'); }});`,
  });
  assert.equal(await page.evaluate(`document.querySelector('#scheme').getAttribute('aria-label')`), 'Dark');
  await page.evaluate(`document.querySelector('#scheme').focus()`);
  await page.press('Enter', 'Enter', 13, '\r');
  await gives(page, pressed, 'true');
  await page.press(' ', 'Space', 32, ' ');
  await gives(page, pressed, 'false');
  assert.deepEqual(page.errors, []);
}));

test('the switch has its room in the bar, and on a phone at the end of the filters', { skip },
  () => withChrome(async (newPage) => {
    const path = shop();
    for (const width of [1440, 1024, 900, 768, 390, 360]) {
      const page = await onADarkComputer(newPage, path, { width, height: 844, hash: '#last' });
      const found = await page.evaluate(`(() => {
        const box = (e) => e.getBoundingClientRect();
        const apart = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
        const button = box(document.querySelector('#scheme')), modes = box(document.querySelector('#modes'));
        const others = [...document.querySelectorAll('nav button:not(#scheme), .title')].filter((e) => e.checkVisibility()
          && !e.closest('#groups'));
        const row = box(document.querySelector('#groups'));
        const tab = box(document.querySelector('#groups [aria-current=true]'));
        const filter = box(document.querySelector('#filter'));
        return {
          wide: document.documentElement.scrollWidth,
          clear: others.every((e) => apart(box(e), button)),
          whole: tab.left >= row.left - 1 && tab.right <= row.right + 1,
          placed: innerWidth < 768 ? button.top >= filter.top && button.bottom <= filter.bottom && button.right <= filter.right
            : button.left - modes.right < 10 && button.left >= modes.right,
          size: innerWidth < 768 ? [button.width, button.height] : null,
        };
      })()`);
      assert.deepEqual(found, { wide: width, clear: true, whole: true, placed: true, size: width < 768 ? [44, 44] : null },
        `${width} wide`);
      await page.close();
    }
    const plain = await newPage({ width: 1440, height: 900 });
    await plain.call('Emulation.setScriptExecutionDisabled', { value: true });
    await plain.goto(path);
    const { result } = await plain.call('Runtime.evaluate', { returnByValue: true,
      expression: `document.querySelector('#scheme').checkVisibility()` });
    assert.equal(result.value, false);
  }));
