// Finding one's way in a long page, in a browser: groups, stops, the narrow window, the divider and the drawing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { edit, gives, read, rested, run, temporary, write } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The shop, built. With `grouped`, its stops are in three text files with a group name each. */
function shop({ grouped = true, config = {}, change } = {}) {
  const folder = writeShop(join(temporary(), 'shop'), change);
  if (grouped) {
    const { sections } = JSON.parse(read(folder, 'text.json'));
    const files = [['Booking', sections.slice(0, 4)], ['Repair', sections.slice(4, 8)], ['Money', sections.slice(8)]];
    files.forEach(([group, part], i) => write(folder, `text${i}.json`, JSON.stringify({ group, sections: part })));
    edit(folder, 'design.json', (old) => ({ ...old, text: ['text0.json', 'text1.json', 'text2.json'] }));
  }
  edit(folder, 'design.json', (old) => ({ ...old, ...config }));
  const built = run(['build', folder]);
  assert.equal(built.status, 0, built.stderr);
  return folder;
}

async function opened(newPage, folder, { width = 1440, height = 900, hash = '' } = {}) {
  const page = await newPage({ width, height, reducedMotion: true });
  await page.goto(join(folder, 'page.html'), hash);
  await rested(page);
  return page;
}
const current = `[...document.querySelectorAll('#groups [aria-current=true]')].map((e) => e.textContent)`;
const names = `[...document.querySelectorAll('#groups button')].map((e) => e.textContent)`;
const topOf = (id) => `Math.round(document.getElementById('${id}').getBoundingClientRect().top)`;

test('with two or more groups the bar names them, marks the current one and goes to its first stop', { skip },
  () => withChrome(async (newPage) => {
    const page = await opened(newPage, shop());
    assert.deepEqual(await page.evaluate(names), ['Booking', 'Repair', 'Money']);
    assert.deepEqual(await page.evaluate(current), ['Booking']);
    await page.evaluate(`document.querySelectorAll('#groups button')[1].click()`);
    await gives(page, current, ['Repair']);
    assert.ok(await page.evaluate(topOf('repair')) < 120);
    await page.evaluate(`document.querySelectorAll('#groups button')[2].click()`);
    await gives(page, current, ['Money']);
    // The whole drawing stands first, then the first group's name.
    assert.equal(await page.evaluate(`document.querySelector('#text > figure.whole + .group') !== null`), true);
    assert.deepEqual(page.errors, []);
  }));

test('a link to a section lands on it under the bar', { skip }, () => withChrome(async (newPage) => {
  const page = await opened(newPage, shop(), { hash: '#repair' });
  assert.ok(await page.evaluate(topOf('repair')) < 120);
}));

test('with fewer than two groups there is no bar of names', { skip }, () => withChrome(async (newPage) => {
  const page = await opened(newPage, shop({ grouped: false }));
  assert.equal(await page.evaluate(`document.querySelector('#groups')`), null);
}));

test('on a narrow window the names scroll sideways in the bar and the page does not', { skip },
  () => withChrome(async (newPage) => {
    const long = (scene, sections) => sections.forEach((s) => { s.title = `${s.title} and everything that goes with it`; });
    const folder = shop({ change: long });
    for (const i of [0, 1, 2]) edit(folder, `text${i}.json`, (file) => ({ ...file, group: `${file.group} and what follows it` }));
    assert.equal(run(['build', folder]).status, 0);
    const page = await opened(newPage, folder, { width: 390, height: 844 });
    assert.equal(await page.evaluate('document.documentElement.scrollWidth <= 390'), true);
    assert.equal(await page.evaluate(`(e => e.scrollWidth > e.clientWidth)(document.querySelector('#groups'))`), true);
  }));

/** The shop in seven groups with long names, with a path too long for a phone's line in a point and in a table. */
function sevenGroups() {
  const path = 'src/workshop/reminders/collection_slots_for_the_week.js';
  const folder = shop({ grouped: false, change: (scene, sections) => {
    sections[0].body.push({ text: `Read \`${path}\` first, then https://tracker.example/${'bookings-'.repeat(8)}list.` },
      { table: { head: ['File', 'Holds'], rows: [[`\`${path}\``, path]] } });
  } });
  const { sections } = JSON.parse(read(folder, 'text.json'));
  const files = Array.from({ length: 7 }, (_, i) => `text${i}.json`);
  files.forEach((file, i) => write(folder, file, JSON.stringify({ group: `Group ${i + 1} of the workshop year`,
    sections: sections.slice(i, i === 6 ? undefined : i + 1) })));
  edit(folder, 'design.json', (old) => ({ ...old, text: files }));
  const built = run(['build', folder]);
  assert.equal(built.status, 0, built.stderr);
  return folder;
}

const inSight = `(() => { const bar = document.querySelector('#groups').getBoundingClientRect();
  const name = document.querySelector('#groups [aria-current=true]').getBoundingClientRect();
  return [name.left >= bar.left - 1, name.right <= bar.right + 1]; })()`;

test('at 360 and 390 the page never scrolls sideways, and the bar brings the current group into sight', { skip },
  () => withChrome(async (newPage) => {
    const folder = sevenGroups();
    for (const width of [360, 390]) {
      for (const hash of ['', '#scroll/overview']) {
        const page = await opened(newPage, folder, { width, height: 844, hash });
        assert.equal(await page.evaluate('document.documentElement.scrollWidth'), width, `${width} ${hash}`);
        await page.evaluate(`document.querySelectorAll('#groups button')[6].click()`);
        await gives(page, current, ['Group 7 of the workshop year']);
        await gives(page, inSight, [true, true]);
        await page.evaluate(`document.querySelectorAll('#groups button')[0].click()`);
        await gives(page, inSight, [true, true]);
        await page.close();
      }
      const last = await opened(newPage, folder, { width, height: 844, hash: '#scroll/money' });
      await gives(last, inSight, [true, true]);
    }
  }));

const dots = `[...document.querySelectorAll('#dots button')].filter((e) => !e.hidden).map((e) => e.dataset.ref)`;
const at = `document.querySelector('#stage').dataset.stop`;
/** Press a key and see the stop it leads to. */
async function press(page, stop, key, code = key, number = 0, text) {
  await page.press(key, code, number, text);
  await gives(page, at, stop, key);
}

test('in Scroll the dots and the keys step through stops and groups', { skip }, () => withChrome(async (newPage) => {
  const page = await opened(newPage, shop(), { hash: '#scroll-overview' });
  assert.deepEqual(await page.evaluate(dots), ['1. The shop', '2. The job sheet', "3. Today's jobs", '4. Two lists']);
  await press(page, 'sheet', 'ArrowDown', 'ArrowDown', 40);
  await press(page, 'today', 'PageDown', 'PageDown', 34);
  await press(page, 'two', ' ', 'Space', 32, ' ');
  await press(page, 'today', 'ArrowUp', 'ArrowUp', 38);
  await press(page, 'repair', 'ArrowRight', 'ArrowRight', 39);
  assert.equal((await page.evaluate(dots))[0], '5. The repair');
  await press(page, 'overview', 'ArrowLeft', 'ArrowLeft', 37);
  await press(page, 'money', 'End', 'End', 35);
  await press(page, 'overview', 'Home', 'Home', 36);
  await page.evaluate(`document.querySelectorAll('#dots button')[2].click()`);
  await gives(page, at, 'today');
  await page.evaluate(`document.querySelector('#text').insertAdjacentHTML('afterbegin', '<input>');
    document.querySelector('#text input').focus({preventScroll: true})`);
  await page.press('ArrowDown', 'ArrowDown', 40);
  await rested(page);                                           // nothing to wait for: it has to stay
  assert.equal(await page.evaluate(at), 'today', 'no step while the reader types');
  assert.deepEqual(page.errors, []);
}));

test('in Scan there are no dots and the keys are the browser\'s own', { skip }, () => withChrome(async (newPage) => {
  const page = await opened(newPage, shop());
  assert.equal(await page.evaluate(`getComputedStyle(document.querySelector('#dots')).display`), 'none');
  await page.press('End', 'End', 35);
  await rested(page);
  assert.equal(await page.evaluate('document.body.classList.contains("scroll")'), false);
  assert.deepEqual(page.errors, []);
}));

test('a narrow window reads Scroll with the drawing above the text, in the narrow frame of each stop', { skip },
  () => withChrome(async (newPage) => {
    const page = await opened(newPage, shop(), { width: 390, height: 844 });
    assert.equal(await page.evaluate(`getComputedStyle(document.querySelector('#modes')).display`), 'flex');
    await page.evaluate(`document.querySelector('[data-mode=scroll]').click()`);
    await rested(page);
    for (const stop of ['today', 'money', 'overview']) {
      await page.evaluate(`document.getElementById('${stop}').scrollIntoView({behavior: 'instant'})`);
      await gives(page, at, stop);
      const [drawing, text] = await page.evaluate(`[document.querySelector('#stage').getBoundingClientRect().bottom,
        document.querySelector('#${stop} h2').getBoundingClientRect().top]`);
      assert.ok(text >= drawing, `${stop}: the title is under the drawing`);
    }
    await rested(page);
    await press(page, 'sheet', 'ArrowDown', 'ArrowDown', 40);
    assert.equal(await page.evaluate('document.documentElement.scrollWidth <= 390'), true);
    assert.deepEqual(page.errors, []);
  }));

const widthOfText = `Math.round(document.querySelector('#text').getBoundingClientRect().width / innerWidth * 100)`;
const stored = `localStorage.getItem('design-split')`;
const onDivider = (event) => `document.querySelector('#divider').dispatchEvent(${event})`;

test('the divider moves by drag and by arrows, is kept, and a double click resets it', { skip },
  () => withChrome(async (newPage) => {
    const folder = shop();
    const page = await opened(newPage, folder, { hash: '#scroll-overview' });
    assert.equal(await page.evaluate(widthOfText), 37);
    const mouse = (type, x) => page.call('Input.dispatchMouseEvent', { type, x, y: 500, button: 'left', clickCount: 1 });
    const handle = await page.evaluate(`Math.round(document.querySelector('#divider').getBoundingClientRect().left)`);
    await mouse('mousePressed', handle);
    await mouse('mouseMoved', 720);
    await mouse('mouseReleased', 720);
    await gives(page, widthOfText, 44);                       // the text is what is right of the line
    assert.equal(Math.round(await page.evaluate(stored)), 44);
    assert.equal(await page.evaluate(at), 'overview');
    await page.evaluate(`document.querySelector('#divider').focus()`);
    await page.press('ArrowLeft', 'ArrowLeft', 37);
    await gives(page, widthOfText, 46);
    await rested(page);                                       // nothing to wait for: the stop has to stay
    assert.equal(await page.evaluate(at), 'overview', 'the arrows on the divider do not step');
    const next = await opened(newPage, folder, { hash: '#scroll-sheet' });
    assert.equal(await next.evaluate(widthOfText), 46);
    await next.evaluate(onDivider(`new MouseEvent('dblclick')`));
    assert.equal(await next.evaluate(widthOfText), 37);
    assert.equal(await next.evaluate(stored), null);
    assert.deepEqual([...page.errors, ...next.errors], []);
  }));

test('the divider works where the browser refuses storage', { skip }, () => withChrome(async (newPage) => {
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.call('Page.addScriptToEvaluateOnNewDocument', {
    source: `Object.defineProperty(window, 'localStorage', {get() { throw new DOMException('refused', 'SecurityError'); }});`,
  });
  await page.goto(join(shop(), 'page.html'), '#scroll-overview');
  await rested(page);
  await page.evaluate(`document.querySelector('#divider').focus()`);
  await page.press('ArrowRight', 'ArrowRight', 39);
  await gives(page, widthOfText, 35);
  assert.deepEqual(page.errors, []);
}));

const clickPart = (id, holder = '#stage') => `(document.querySelector('${holder} g[data-part="${id}"]:not([data-open]) polygon,'
  + '${holder} g[data-item="${id}"] polygon')).dispatchEvent(new MouseEvent('click', {bubbles: true}))`;
const reached = `document.querySelector('li.reached')?.dataset.about ?? null`;
const goes = (id) => `document.querySelector('#stage g[data-part="${id}"]:not([data-open])').classList.contains('goes')`;

test('a click on a part goes to the nearest point about it, this stop first', { skip }, () => withChrome(async (newPage) => {
  const page = await opened(newPage, shop(), { hash: '#scroll-overview' });
  assert.equal(await page.evaluate(goes('workshop')), true);
  assert.equal(await page.evaluate(goes('supplier')), false, 'no point is about it');
  await page.evaluate(clickPart('supplier'));
  await rested(page);
  assert.equal(await page.evaluate(reached), null);
  await page.evaluate(clickPart('till'));
  await gives(page, `[${reached}, ${at}]`, ['till cards bank', 'money']);
  await page.evaluate(`document.getElementById('repair').scrollIntoView({behavior: 'instant'})`);
  await gives(page, at, 'repair');
  assert.equal(await page.evaluate(`document.querySelector('#stage g[data-part="workshop"] > title').textContent`), 'Workshop');
  assert.deepEqual(page.errors, []);
}));

test('an item of an opened view leads to its point, and a filtered point is not a target', { skip },
  () => withChrome(async (newPage) => {
    const page = await opened(newPage, shop(), { hash: '#scroll-sheet' });
    await page.evaluate(clickPart('jobs.regular'));
    await gives(page, `[${reached}, ${at}]`, ['jobs.regular', 'two']);
    await page.evaluate(`document.querySelector('[data-filter=sme]').click()`);
    await gives(page, `document.querySelectorAll('#stage g.goes').length`, 0);
    assert.deepEqual(page.errors, []);
  }));

const MOVED = { 'the-till': 'money', 'old-list': 'sheet/lists' };
const named = (scene, sections) => { sections[1].body[0].id = 'lists'; };

test('an old address leads to the new stop or point', { skip }, () => withChrome(async (newPage) => {
  const folder = shop({ config: { moved: MOVED }, change: named });
  const top = (id) => `document.getElementById('${id}').getBoundingClientRect().top < innerHeight * .4`;
  for (const [hash, id, now] of [['#the-till', 'money', '#money'], ['#old-list', 'sheet/lists', '#sheet/lists'],
    ['#scroll-the-till', 'money', '#scroll/money']]) {
    const page = await opened(newPage, folder, { hash });
    assert.equal(await page.evaluate(top(id)), true, hash);
    assert.equal(await page.evaluate('location.hash'), now);
    assert.deepEqual(page.errors, []);
    await page.close();
  }
}));

test('an old address with an unknown target, or one still in use, fails the build', () => {
  const folder = shop();
  for (const [moved, message] of [
    [{ old: 'nowhere' }, /'old' leads to 'nowhere', which is no section or point/],
    [{ old: 'money/gone' }, /no section or point/],
    [{ money: 'sheet' }, /'money' is still an address/],
    [{ '#old': 'money' }, /with no '#'/],
    [['money'], /'moved' must be/],
  ]) {
    edit(folder, 'design.json', (config) => ({ ...config, moved }));
    const built = run(['build', folder]);
    assert.equal(built.status, 1, built.stderr);
    assert.match(built.stderr, message);
  }
});

const reading = `document.body.classList.contains('scroll') ? 'scroll' : 'scan'`;
const goHash = async (page, hash) => {
  // The page's own listener was added first, so it has run when this one does.
  await page.evaluate(`new Promise((done) => {
    addEventListener('hashchange', () => done(), { once: true });
    location.hash = '${hash}';
  })`);
  return page.evaluate(reading);
};

test('the reader\'s own choice of reading holds for later links on a page that opens in Scroll', { skip },
  () => withChrome(async (newPage) => {
    const page = await opened(newPage, shop({ config: { opens: 'scroll' } }));
    assert.equal(await goHash(page, 'money'), 'scroll');
    await page.evaluate(`document.querySelector('[data-mode=scan]').click()`);
    assert.equal(await goHash(page, 'repair'), 'scan');
    assert.equal(await goHash(page, 'scroll/today'), 'scroll', 'an address that names a reading is followed');
    assert.deepEqual(page.errors, []);
  }));

test('an address may name the reading and a point, in a link, in moved and in the text', { skip },
  () => withChrome(async (newPage) => {
    const change = (scene, sections) => {
      sections[5].body[0].id = 'kept';
      sections[0].body.push({ para: 'See [the parts](#scroll/parts/kept).' });
    };
    const folder = shop({ config: { moved: { old: 'scroll/parts/kept' } }, change });
    for (const hash of ['#scroll/parts/kept', '#old']) {
      const page = await opened(newPage, folder, { hash });
      assert.equal(await page.evaluate(reading), 'scroll', hash);
      assert.equal(await page.evaluate(at), 'parts', hash);
      assert.equal(await page.evaluate('location.hash'), '#scroll/parts/kept');
      await page.close();
    }
  }));

const address = `[location.hash, history.length]`;
const read_ = (id) => `document.getElementById('${id}').scrollIntoView({behavior: 'instant'})`;

test('in Scroll the address follows the reader and adds nothing to the history', { skip },
  () => withChrome(async (newPage) => {
    for (const [config, form] of [[{ opens: 'scroll' }, '#'], [{}, '#scroll/']]) {
      const page = await opened(newPage, shop({ config }));
      const [first, entries] = await page.evaluate(address);
      assert.equal(first, '', 'nothing is written before the reader moves');
      if (form === '#scroll/') await page.evaluate(`document.querySelector('[data-mode=scroll]').click()`);
      await page.evaluate(read_('repair'));
      await gives(page, address, [`${form}repair`, entries]);
      const moving = ['parts', 'notify', 'money'].map(read_).join(';');   // in one call: no time to come to rest
      assert.equal(await page.evaluate(`${moving}; location.hash`), `${form}repair`, 'not while it is still moving');
      await gives(page, address, [`${form}money`, entries]);
      await page.evaluate(`document.querySelector('[data-mode=scan]').click()`);
      assert.equal(await page.evaluate('location.hash'), form === '#' ? '#scan/money' : '#money');
      assert.deepEqual(page.errors, []);
      await page.close();
    }
  }));

test('the address of a point stays while its stop is read', { skip }, () => withChrome(async (newPage) => {
  const change = (scene, sections) => { sections[5].body[0].id = 'kept'; };
  const page = await opened(newPage, shop({ config: { opens: 'scroll' }, change }), { hash: '#parts/kept' });
  await rested(page);
  assert.equal(await page.evaluate('location.hash'), '#parts/kept');
  assert.equal(await page.evaluate(at), 'parts');
}));

test('a phone opened at a stop shows its title under the drawing, below a bar of two rows', { skip },
  () => withChrome(async (newPage) => {
    const page = await opened(newPage, shop(), { width: 390, height: 844, hash: '#scroll/today' });
    const [bar, drawing, title] = await page.evaluate(`[document.querySelector('nav').offsetHeight,
      document.querySelector('#stage').getBoundingClientRect().bottom,
      document.querySelector('#today h2').getBoundingClientRect().top]`);
    assert.ok(title >= drawing && title < drawing + 100, `title at ${title}, drawing ends at ${drawing}`);
    assert.ok(bar < 100, `the bar is ${bar} px high`);
  }));

test('the divider\'s keys start from the text\'s width and stop where the style does', { skip }, () => withChrome(async (newPage) => {
  const folder = shop();
  const px = `Math.round(document.querySelector('#text').getBoundingClientRect().width)`;
  const told = `['now', 'max'].map((n) => Number(document.querySelector('#divider').getAttribute('aria-value' + n)))`;
  for (const width of [1000, 1920]) {
    const page = await opened(newPage, folder, { width, hash: '#scroll-overview' });
    const rest = await page.evaluate(px);
    await page.evaluate(`document.querySelector('#divider').focus()`);
    assert.ok(Math.abs((await page.evaluate(told))[0] / 100 * width - rest) < 2, `${width}: says the width it has`);
    if (width === 1000) {
      await page.press('ArrowLeft', 'ArrowLeft', 37);
      assert.ok(await page.evaluate(px) > rest, `${width}: Left widens the text`);
    } else {
      await page.press('End', 'End', 35);
      const widest = await page.evaluate(px);
      assert.equal(widest, 760);
      await page.press('ArrowRight', 'ArrowRight', 39);
      assert.ok(await page.evaluate(px) < widest, `${width}: the first Right after End moves`);
    }
    const [now, most] = await page.evaluate(told);
    assert.ok(now <= most && Math.abs(now / 100 * width - await page.evaluate(px)) < 2);
    assert.deepEqual(page.errors, []);
    await page.close();
  }
}));
