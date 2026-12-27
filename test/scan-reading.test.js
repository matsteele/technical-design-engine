// The Scan reading as a document: the whole drawing once, small pictures under titles, the contents at the right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { gives, rested, run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The shop with a stop that repeats the one before it and one that shows the whole drawing again. */
function shop() {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    const after = (id, more) => sections.splice(sections.findIndex((s) => s.id === id) + 1, 0, more);
    const section = (id, title, picture) => ({ id, title, picture, body: [{ text: `${title}.` }] });
    after('sheet', section('again', 'The sheet again', { open: ['jobs'] }));
    sections.push(section('whole', 'The whole shop', {}));
    // Runs of one eyebrow make the groups.
    let group = 'Booking';
    for (const each of sections) {
      group = { repair: 'Repair', money: 'Money' }[each.id] ?? group;
      each.eyebrow = group;
    }
  });
  assert.equal(run(['build', folder]).status, 0);
  return folder;
}

const PICTURES = `(() => {
  const column = document.querySelector('#text').getBoundingClientRect();
  return [...document.querySelectorAll('figure.still')].map((figure) => {
    const box = figure.querySelector('svg').getBoundingClientRect();
    return { at: figure.closest('section')?.id ?? 'start', height: box.height, width: box.width,
      left: box.left - column.left - 20, column: column.width - 40, label: figure.getAttribute('aria-label'),
      button: figure.tabIndex === 0 && figure.getAttribute('role') === 'button' };
  });
})()`;

test('the whole drawing once, then small pictures at the left of the text, none for a repeat', { skip }, () => withChrome(
  async (newPage) => {
    const folder = shop();
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      const page = await newPage({ width, height });
      await page.goto(join(folder, 'page.html'));
      await rested(page);
      const [whole, ...small] = await page.evaluate(PICTURES);
      assert.deepEqual([whole.at, whole.label], ['start', 'Open larger: Repair shop']);
      assert.ok(whole.height <= height * 0.45 + 0.5 && whole.width <= whole.column + 0.5, `${whole.width}x${whole.height}`);
      const at = small.map((picture) => picture.at);
      assert.ok(at.includes('sheet') && !at.includes('again') && !at.includes('whole'), at.join(' '));
      for (const picture of small) {
        assert.ok(picture.height <= 220.5 && picture.width <= picture.column + 0.5, `${picture.at} ${picture.height}`);
        assert.ok(Math.abs(picture.left) < 1, `${picture.at} stands ${picture.left} px in`);
        assert.ok(picture.button, picture.at);
      }
      assert.equal(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), true);
      assert.deepEqual(page.errors, []);
      await page.close();
    }
  }));

test('a small picture opens larger on a click, Enter and Space', { skip }, () => withChrome(async (newPage) => {
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(shop(), 'page.html'));
  await rested(page);
  const figure = `document.querySelector('#overview figure.still')`;
  for (const act of [
    () => page.evaluate(`${figure}.click()`),
    async () => { await page.evaluate(`${figure}.focus()`); await page.press('Enter', 'Enter', 13, '\r'); },
    async () => { await page.evaluate(`${figure}.focus()`); await page.press(' ', 'Space', 32, ' '); },
  ]) {
    await act();
    const [open, larger, small] = await page.evaluate(`[document.getElementById('drawer').open,
      document.querySelector('.zoomed svg')?.getBoundingClientRect().height,
      ${figure}.querySelector('svg').getBoundingClientRect().height]`);
    assert.ok(open && larger > small, `${larger} over ${small}`);
    await page.evaluate(`document.getElementById('drawer').close()`);
  }
  assert.deepEqual(page.errors, []);
}));

const LIST = `(() => {
  const all = (selector) => [...document.querySelectorAll(selector)].filter((e) => e.checkVisibility());
  const nav = document.querySelector('#contents');
  return { groups: all('#contents li.here > a, #contents-list > li > a').map((a) => a.textContent),
    current: all('#contents [aria-current]').map((a) => a.hash), shown: all('#contents-list li li a').map((a) => a.hash),
    label: nav.getAttribute('aria-label') };
})()`;
const top = (id) => `Math.round(document.getElementById('${id}').getBoundingClientRect().top)`;
const under = `[...document.querySelectorAll('body > nav, #contents')].reduce((low, e) =>
  Math.max(low, e.matches('#contents') && innerWidth >= 900 ? 0 : e.getBoundingClientRect().bottom), 0)`;

test('the list stands right of the text and follows a scroll, a filter and a link; Scroll has none', { skip }, () => withChrome(
  async (newPage) => {
    const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
    await page.goto(join(shop(), 'page.html'));
    await rested(page);
    const list = () => page.evaluate(LIST);
    let seen = await list();
    assert.equal(seen.label, 'Contents');
    assert.deepEqual(seen.current, ['#scan/overview']);
    assert.ok(seen.shown.includes('#scan/sheet') && !seen.shown.includes('#scan/money'), seen.shown.join(' '));
    const [text, contents] = await page.evaluate(`['#text', '#contents'].map((s) => {
      const box = document.querySelector(s).getBoundingClientRect();
      return { left: box.left, right: box.right, width: box.width };
    })`);
    assert.ok(text.width <= 760.5 && contents.width >= 200 && contents.width <= 240, JSON.stringify([text, contents]));
    assert.ok(contents.left - text.right >= 32, `a gap of ${contents.left - text.right}`);
    await page.evaluate(`document.getElementById('repair').scrollIntoView({ behavior: 'instant' })`);
    await gives(page, `${LIST}.current`, ['#scan/repair']);
    assert.ok((await list()).shown.includes('#scan/parts'));
    await page.evaluate(`document.querySelector('#contents a[href="#scan/parts"]').click()`);
    await gives(page, `[location.hash, ${LIST}.current]`, ['#scan/parts', ['#scan/parts']]);
    const [at, bar] = [await page.evaluate(top('parts')), await page.evaluate(under)];
    assert.ok(at >= bar && at <= bar + 16, `${at} under ${bar}`);
    await page.evaluate(`document.querySelector('[data-filter=input]').click()`);
    const [links, sections, dimmed] = await page.evaluate(`[
      [...document.querySelectorAll('#contents-list a[href]')].filter((a) => a.checkVisibility()).map((a) => a.hash),
      [...document.querySelectorAll('#text section')].filter((s) => !s.hidden).map((s) => '#scan/' + s.id),
      [...document.querySelectorAll('#contents a[aria-disabled]')].length]`);
    assert.ok(links.every((hash) => sections.includes(hash)), `${links} of ${sections}`);
    assert.equal(dimmed, await page.evaluate(`document.querySelectorAll('#groups button:disabled').length`));
    await page.evaluate(`document.querySelector('[data-mode=scroll]').click()`);
    assert.equal(await page.evaluate(`document.querySelector('#contents').checkVisibility()`), false);
    assert.deepEqual(page.errors, []);
  }));

test('under 900 px it is a strip that opens over the text and closes; no width scrolls sideways', { skip }, () => withChrome(
  async (newPage) => {
    const folder = shop();
    for (const [width, height] of [[900, 1024], [768, 1024], [390, 844]]) {
      const page = await newPage({ width, height, reducedMotion: true });
      await page.goto(join(folder, 'page.html'));
      await rested(page);
      assert.equal(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), true, `${width}`);
      const strip = `document.querySelector('#contents .strip')`;
      const state = `[${strip}.getAttribute('aria-expanded'), document.querySelector('#contents-list').checkVisibility()]`;
      if (width >= 900) {
        assert.equal(await page.evaluate(`${strip}.checkVisibility()`), false);
        await page.close();
        continue;
      }
      assert.deepEqual(await page.evaluate(state), ['false', false]);
      if (width < 768) assert.ok(await page.evaluate(`${strip}.offsetHeight`) >= 44);
      for (const close of [
        () => page.press('Escape', 'Escape', 27),
        () => page.evaluate(`document.querySelector('h1').click()`),
      ]) {
        await page.evaluate(`${strip}.click()`);
        assert.deepEqual(await page.evaluate(state), ['true', true]);
        assert.ok(await page.evaluate(`document.querySelector('#contents-list').offsetHeight <= innerHeight * 0.6`));
        await close();
        assert.deepEqual(await page.evaluate(state), ['false', false]);
      }
      await page.evaluate(`${strip}.click(); document.querySelector('#contents a[href="#scan/sheet"]').click()`);
      await gives(page, `[location.hash, ${state}]`, ['#scan/sheet', ['false', false]]);
      const [at, bar] = [await page.evaluate(top('sheet')), await page.evaluate(under)];
      assert.ok(at >= bar && at <= bar + 16, `${width}: ${at} under ${bar}`);
      await gives(page, `document.querySelector('#contents .now').textContent`, 'The job sheet');
      assert.deepEqual(page.errors, []);
      await page.close();
    }
  }));
