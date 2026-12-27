// The Scan reading as a document: the whole drawing once, small pictures under titles, the contents at the right.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { drawnDesign, gives, rested, run, temporary, write } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The shop with a stop that repeats the one before it and one that shows the whole drawing again. */
function shop(change = () => {}) {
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
    change(sections);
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

/** Two parts lit by a small stop. The line between them has a word over them, out of reach of their boxes; the line
    from the bank to a part far off has one the frame's edge runs through. */
function lines() {
  const part = (id, x, y) => `<g id="part-${id}" data-part="${id}" data-box="${x} ${y} 100 60">`
    + `<polygon points="${x},${y} ${x + 100},${y} ${x + 100},${y + 60} ${x},${y + 60}" fill="none" stroke="#000"/></g>`;
  const line = (from, to, words, x, y) => `<g data-from="${from}" data-to="${to}"><path class="way" d="M0,0"/>`
    + `<text x="${x}" y="${y}" font-size="13" text-anchor="middle">${words}</text></g>`;
  const folder = drawnDesign('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 900">'
    + `${part('till', 700, 400)}${part('bank', 1100, 400)}${part('shop', 100, 400)}`
    + `${line('till', 'bank', 'takings of the day', 950, 150)}`
    + `${line('bank', 'shop', 'a long word of a line that is not lit', 350, 430)}</svg>`);
  write(folder, 'text.json', JSON.stringify({ sections: [
    { id: 'first', title: 'First', picture: { lit: ['till', 'bank', 'till>bank'] }, body: [{ para: 'One.' }] },
  ] }));
  assert.equal(run(['build', folder]).status, 0);
  return folder;
}

test('a picture Scan frames itself holds the words of the lit lines and leaves out those it would cut', { skip }, () => withChrome(
  async (newPage) => {
    const page = await newPage({ width: 1440, height: 900 });
    await page.goto(join(lines(), 'page.html'));
    await rested(page);
    await page.evaluate('document.querySelector("[data-mode=scan]").click()');
    await gives(page, `(() => {
      const svg = document.querySelector('#first figure.still svg'), frame = svg.getBoundingClientRect();
      return [...svg.querySelectorAll('text')].map((text) => {
        const box = text.getBoundingClientRect();
        if (text.classList.contains('cropped')) return 'left out';
        return box.left >= frame.left && box.right <= frame.right && box.top >= frame.top && box.bottom <= frame.bottom
          ? 'held' : 'cut';
      });
    })()`, ['held', 'left out'], 'the lit word, then the other');
    assert.deepEqual(page.errors, []);
  }));

test('a filter that hides the section being read goes to the first one it keeps', { skip }, () => withChrome(async (newPage) => {
  const folder = shop((sections) => sections.find((s) => s.id === 'repair').body
    .push({ text: 'The order of the steps.', mark: 'sme' }));
  for (const [width, height] of [[1440, 900], [390, 844]]) {
    const page = await newPage({ width, height, reducedMotion: true });
    await page.goto(join(folder, 'page.html'), '#scan/whole');
    await rested(page);
    await page.evaluate(`document.querySelector('[data-filter=sme]').click()`);
    await rested(page);
    const [title, bar] = await page.evaluate(`[[...document.querySelectorAll('#text section')].find((s) => !s.hidden)
      .querySelector('h2').getBoundingClientRect().top, ${under}]`);
    assert.ok(title >= bar && title < height / 2, `the title stands at ${title} under a bar that ends at ${bar}`);
    await page.close();
  }
}));

test('on paper the pictures are as wide as the text, and no room for scrolling is printed', { skip }, () => withChrome(
  async (newPage) => {
    const page = await newPage({ width: 1440, height: 900 });
    await page.goto(join(shop(), 'page.html'));
    await rested(page);
    await page.call('Emulation.setEmulatedMedia', { media: 'print' });
    const [narrow, padding] = await page.evaluate(`(() => {
      const text = document.querySelector('#text'), style = getComputedStyle(text);
      const inner = (e) => e.clientWidth - parseFloat(getComputedStyle(e).paddingLeft) - parseFloat(getComputedStyle(e).paddingRight);
      return [[...text.querySelectorAll('figure.still')].filter((f) => f.getBoundingClientRect().width < inner(f.parentElement) - 1)
        .length, style.paddingBottom];
    })()`);
    assert.deepEqual([narrow, padding], [0, '0px']);
  }));
