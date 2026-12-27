// The frame every design has: tabs from groups or eyebrows, and the number line over each title.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { edit, gives, read, rested, run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The shop in one text file with no group, its sections under the eyebrows `name(i)` gives. */
function shop(name) {
  const folder = writeShop(join(temporary(), 'shop'));
  edit(folder, 'text.json', (text) => {
    text.sections.forEach((section, i) => { section.eyebrow = name(i); });
  });
  const built = run(['build', folder]);
  assert.equal(built.status, 0, built.stderr);
  return folder;
}
const lines = (folder) => [...read(folder, 'page.html').matchAll(/<p class="eyebrow">(.*?)<\/p>/g)].map((m) => m[1]);
const tabs = `[...document.querySelectorAll('#groups button')].map((e) => e.textContent)`;
const current = `[...document.querySelectorAll('#groups [aria-current=true]')].map((e) => e.textContent)`;
const NAMES = Array.from({ length: 11 }, (_, i) => `Area of work ${i + 1}`);

test('with no group anywhere, neighbouring eyebrows are the tabs and the numbers restart', () => {
  const folder = shop((i) => ['Booking · one', 'Booking · two', 'Booking', 'Money'][i] ?? 'Money · more');
  assert.deepEqual(lines(folder).slice(0, 5), ['<b>01</b> · Booking · one', '<b>02</b> · Booking · two',
    '<b>03</b> · Booking', '<b>01</b> · Money', '<b>02</b> · Money · more']);
  assert.doesNotMatch(read(folder, 'page.html'), /<p class="group">/);
});

test('eyebrows that come back, or that no two neighbours share, are labels: no tabs, numbers straight through', () => {
  const kinds = ['Why', 'Data', 'Data', 'Compute', 'Decision', 'Compute', 'Decision', 'Results', 'Money'];
  for (const folder of [shop((i) => kinds[i]), shop((i) => `Area ${i} · a label`)]) {
    const found = lines(folder);
    assert.deepEqual(found.map((line) => line.slice(0, 9)), found.map((_, i) => `<b>0${i + 1}</b>`));
    assert.doesNotMatch(read(folder, 'page.html'), /<section [^>]*data-group/);
  }
  assert.equal(lines(shop((i) => kinds[i]))[3], '<b>04</b> · Compute');
});

test('an eyebrow is not split inside a link, whose words and address are still checked', () => {
  const folder = shop((i) => (i < 2 ? '[Data · x](#money) · one' : 'Money'));
  assert.deepEqual(lines(folder).slice(0, 3),
    ['<b>01</b> · Data · x · one', '<b>02</b> · Data · x · one', '<b>01</b> · Money']);
  edit(folder, 'text.json', (text) => { text.sections[0].eyebrow = '[Data · x](#nowhere) · one'; });
  assert.match(run(['check', folder]).stdout, /fail +links[\s\S]*nowhere/);
});

test('many tabs stay on one line and scroll inside the bar, with the current one in sight', { skip },
  () => withChrome(async (newPage) => {
    const folder = shop((i) => NAMES[Math.max(0, i - 1)]);
    for (const [width, hash] of [[1440, ''], [1440, '#scroll/money'], [390, '#money']]) {
      const page = await newPage({ width, height: 844, reducedMotion: true });
      await page.goto(join(folder, 'page.html'), hash);
      await rested(page);
      const count = await page.evaluate(`document.querySelectorAll('#text section').length`);
      assert.equal((await page.evaluate(tabs)).length, count - 1);
      assert.equal(await page.evaluate(`new Set([...document.querySelectorAll('#groups button')].map((b) => b.offsetTop)).size`), 1);
      assert.equal(await page.evaluate('document.documentElement.scrollWidth'), width);
      await page.evaluate(`[...document.querySelectorAll('#text section')].at(-1).scrollIntoView({behavior: 'instant'})`);
      await gives(page, `(() => { const bar = document.querySelector('#groups').getBoundingClientRect(),
        tab = document.querySelector('#groups [aria-current=true]')?.getBoundingClientRect();
        return Boolean(tab) && tab.left >= bar.left - 1 && tab.right <= bar.right + 1; })()`, true);
      assert.equal((await page.evaluate(current)).length, 1);
      await page.close();
    }
  }));

test('without scripts the eyebrow groups are links in the bar', { skip }, () => withChrome(async (newPage) => {
  const folder = shop((i) => NAMES[Math.min(i, 2)]);
  const page = await newPage({ width: 1440, height: 900 });
  await page.call('Emulation.setScriptExecutionDisabled', { value: true });
  await page.goto(join(folder, 'page.html'));
  const { result } = await page.call('Runtime.evaluate', { returnByValue: true,
    expression: `[...document.querySelectorAll('nav a')].map((a) => [a.textContent, a.checkVisibility()])` });
  assert.deepEqual(result.value, NAMES.slice(0, 3).map((name) => [name, true]));
}));

test('with neither groups nor eyebrows there are no tabs', { skip }, () => withChrome(async (newPage) => {
  const folder = shop(() => undefined);
  assert.match(lines(folder)[1], /^<b>02<\/b>$/);
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(folder, 'page.html'));
  await rested(page);
  assert.equal(await page.evaluate(`document.querySelector('#groups')`), null);
}));

test('on a phone the key and the dots each have their own room, and every control takes a finger', { skip },
  () => withChrome(async (newPage) => {
    const folder = shop((i) => NAMES[Math.min(Math.floor(i / 3), 10)]);
    const page = await newPage({ width: 390, height: 844, reducedMotion: true });
    await page.goto(join(folder, 'page.html'), '#scroll/money');
    await rested(page);
    assert.equal(await page.evaluate(`(() => {
      const box = (e) => e.getBoundingClientRect();
      const keys = [...document.querySelectorAll('#stage .legend > span')].map(box);
      const dots = [...document.querySelectorAll('#dots button')].filter((b) => !b.hidden).map(box);
      const drawing = box(document.querySelector('#stage > svg'));
      if (!keys.length || !dots.length) return 'no key or no dots';
      if (keys.some((k) => k.left < 12 || k.right > 378)) return 'the key leaves the margins';
      if (dots.some((d) => keys.some((k) => d.top < k.bottom) || d.top < drawing.bottom)) return 'a dot lies on the key';
      // A tap 20 px off a dot's middle, above or below, is still that dot's.
      const dot = [...document.querySelectorAll('#dots button')].filter((b) => !b.hidden).at(-1), d = box(dot);
      const [x, y] = [d.left + d.width / 2, d.top + d.height / 2];
      if ([y - 20, y + 20].some((at) => document.elementFromPoint(x, at) !== dot)) return 'a dot is small to tap';
      const small = [...document.querySelectorAll('nav button')].filter((b) => b.checkVisibility() && box(b).height < 44);
      return small.map((b) => b.textContent).join() || 'ok';
    })()`), 'ok');
  }));

test('a row of tabs fades only the edges that have more behind them, and holds the current tab whole', { skip },
  () => withChrome(async (newPage) => {
    const folder = shop((i) => NAMES[Math.max(0, i - 1)]);
    const page = await newPage({ width: 390, height: 844, reducedMotion: true });
    await page.goto(join(folder, 'page.html'), '#money');
    await rested(page);
    const bar = `document.querySelector('#groups')`;
    const seen = `[${bar}.classList.contains('more-before'), ${bar}.classList.contains('more-after')]`;
    const whole = `(() => { const room = ${bar}.getBoundingClientRect(),
      tab = document.querySelector('#groups [aria-current=true]').getBoundingClientRect();
      return tab.left >= room.left - 1 && tab.right <= room.right + 1; })()`;
    await page.evaluate(`[...document.querySelectorAll('#text section')][0].scrollIntoView({behavior: 'instant'})`);
    await gives(page, seen, [false, true]);
    for (const mode of ['scroll', 'scan']) {
      await page.evaluate(`[...document.querySelectorAll('#groups button')][5].click(),
        document.querySelector('[data-mode=${mode}]').click()`);
      await gives(page, current, [NAMES[5]]);                 // the row has followed, and moves no more by itself
      await gives(page, seen, [true, true]);
      await gives(page, whole, true);
    }
    // The row follows a tab that changes its width a frame later, so the reader's own scroll comes after that.
    await page.evaluate('new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 100))))');
    await page.evaluate(`${bar}.scrollLeft = ${bar}.scrollWidth`);
    await gives(page, seen, [true, false]);
    assert.equal(await page.evaluate('document.documentElement.scrollWidth'), 390);
  }));

test('the title gives way where the tabs do not fit beside it, and only there', { skip }, () => withChrome(async (newPage) => {
  const facts = `(() => { const bar = document.querySelector('#groups'), title = document.querySelector('nav .title');
    return { tabs: bar.children.length, title: title.checkVisibility({ visibilityProperty: true }),
      whole: bar.scrollWidth <= bar.clientWidth, fades: bar.classList.contains('more-after') }; })()`;
  // Eyebrows make tabs only where one stretch holds two stops, so the first two share the first name
  const open = async (count, name, width) => {
    const folder = shop((i) => name(Math.max(0, Math.min(i, count) - 1)));
    const page = await newPage({ width, height: 900, reducedMotion: true });
    await page.goto(join(folder, 'page.html'));
    await rested(page);
    return page;
  };
  const long = (i) => `Areas of work, ${i + 1}.`;
  const few = await open(3, long, 1440);
  assert.deepEqual(await few.evaluate(facts), { tabs: 3, title: true, whole: true, fades: false });
  await few.close();
  const many = await open(8, long, 1440);
  const over = await many.evaluate(`(() => { const bar = document.querySelector('#groups'),
    title = document.querySelector('nav .title'), tabs = [...bar.children].reduce((sum, b) => sum + b.offsetWidth + 2, -2);
    return tabs - (bar.clientWidth - title.offsetWidth); })()`);
  assert.ok(over > 0, `these tabs would fit beside the title (${over} px): they test nothing`);
  assert.deepEqual(await many.evaluate(facts), { tabs: 8, title: false, whole: true, fades: false });
  await many.close();
  const tooMany = await open(8, (i) => `A much longer area of the work ${i + 1}`, 1440);
  assert.deepEqual(await tooMany.evaluate(facts), { tabs: 8, title: false, whole: false, fades: true });
}));

test('a numbered line inside a point shows its number where the dash would be', { skip }, () => withChrome(async (newPage) => {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    sections[0].body[0].sub = ['1. Book it in.', 'Or write it down.'];
  });
  assert.equal(run(['build', folder]).status, 0);
  for (const hash of ['', '#scroll/overview']) {
    const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
    await page.goto(join(folder, 'page.html'), hash);
    await rested(page);
    const seen = await page.evaluate(`(() => { const [one, other] = document.querySelectorAll('#overview ul.points ul li');
      const number = one.querySelector('.no'), ink = getComputedStyle(number);
      const probe = one.appendChild(document.createElement('i'));
      probe.style.color = 'var(--accent)';
      const found = { number: number.textContent, accent: ink.color === getComputedStyle(probe).color,
        inDashPlace: number.getBoundingClientRect().left < one.getBoundingClientRect().left + 8,
        dashes: [one, other].map((li) => getComputedStyle(li, '::before').display !== 'none') };
      probe.remove();
      return found; })()`);
    assert.deepEqual(seen, { number: '1.', accent: true, inDashPlace: true, dashes: [false, true] }, hash);
    await page.close();
  }
}));

test('a list under a paragraph inside a point stands one level further in', { skip }, () => withChrome(async (newPage) => {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    sections[0].body[0].detail = ['It has two needs:', { list: ['A stand.', 'A light.'] }];
  });
  assert.equal(run(['build', folder]).status, 0);
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(folder, 'page.html'));
  await rested(page);
  const further = await page.evaluate(`document.querySelector('#overview ul.under li').getBoundingClientRect().left
    - document.querySelector('#overview ul.points li > p').getBoundingClientRect().left`);
  assert.ok(further >= 16, `${further} px further in than the paragraph`);
}));

test('without scripts a question and a subject-matter point keep the dot', { skip }, () => withChrome(async (newPage) => {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    sections[0].body[0].mark = 'sme';
    sections[0].body.push({ question: 'Who books it in?', options: [{ label: 'The desk' }, { label: 'The mechanic' }] });
  });
  assert.equal(run(['build', folder]).status, 0);
  const page = await newPage({ width: 1440, height: 900 });
  await page.call('Emulation.setScriptExecutionDisabled', { value: true });
  await page.goto(join(folder, 'page.html'));
  const { result } = await page.call('Runtime.evaluate', { returnByValue: true,
    expression: `[...document.querySelectorAll('#overview ul.points > li')].map((li) => [li.dataset.mark,
      getComputedStyle(li, '::before').display])` });
  assert.deepEqual(result.value, [['sme', 'block'], ['input', 'block']]);
}));
