import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { MESSAGES, checkPage } from '../src/full.js';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { BILL, STOPS, writeShop } from './shop.js';
import { drawnDesign, edit, read, rested, run, temporary, wideDrawing } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';
const WINDOWS = [[1440, 900]];
/** A frame round the export job whose right edge runs through "File storage" and the line's word. */
const CLOSE = [50, 50, 1230, 300];
const WORD = (ends) => `<text ${ends}x="1240" y="260" font-size="18">writes the file</text>`;

/** Two stops, both framed closer than the drawing: the first lights the export job, the second the files. */
function framed(ends = 'data-from="export-job" data-to="files" ', first = { lit: ['export-job'] }) {
  const folder = drawnDesign(wideDrawing().replace('</svg>', () => `${WORD(ends)}</svg>`));
  edit(folder, 'text.json', (text) => {
    text.sections[0].picture = { ...first, box: CLOSE };
    text.sections[1].picture = { lit: ['files'] };
  });
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return folder;
}

const cuts = async (folder) => (await checkPage(read(folder, 'page.html'), { windows: WINDOWS }))
  .find((entry) => entry.name === 'cut').failures;

test('a name the frame cuts, about nothing the stop shows, is hidden and not a fault', { skip }, async () => {
  assert.deepEqual(await cuts(framed('')), []);
});

test('a cut name of a shown part still fails, and the message says how to clear it', { skip }, async () => {
  const found = await cuts(framed('', { lit: ['export-job', 'files'] }));
  assert.ok(found.length && found.every((line) => line.startsWith(MESSAGES.cut) && line.includes('"File storage"')), found.join('\n'));
  assert.match(MESSAGES.cut, /picture\.box.*view/);
});

test('a cut word of a line fails where either end is shown, and is hidden where neither is', { skip }, async () => {
  const about = await cuts(framed());
  assert.ok(about.length && about.every((line) => line.includes('"writes the file"')), about.join('\n'));
  assert.deepEqual(await cuts(framed('data-from="files" data-to="other" ')), []);
});

const HIDDEN = (selector) => `[...document.querySelectorAll('${selector} text')].map((t) =>
  [t.textContent, getComputedStyle(t).opacity])`;
const [NAME, FILES] = [['Export job', '1'], ['File storage', '0']];

test('the name is hidden in the still, on the stage, in the drawer and on the sheet, and fades back', { skip }, () => withChrome(
  async (newPage) => {
    const folder = framed('data-from="files" data-to="other" ');
    const page = await newPage({ width: 1440, height: 900 });
    const wait = (ms) => page.evaluate(`new Promise((done) => setTimeout(done, ${ms}))`);
    await page.goto(join(folder, 'page.html'));
    await wait(200);
    const expected = [NAME, FILES, ['writes the file', '0']];
    assert.deepEqual(await page.evaluate(HIDDEN('#first .still')), expected);
    // Its view is not given, so Scan frames it on the files it lights: the other part's name is cut and hidden.
    assert.deepEqual((await page.evaluate(HIDDEN('#second .still'))).map(([, opacity]) => opacity), ['0', '1', '1']);
    await page.evaluate(`const figure = document.querySelector('#first .still'); figure.classList.add('zoom'); figure.click()`);
    assert.deepEqual(await page.evaluate(HIDDEN('#drawer-body')), expected);
    await page.evaluate(`document.getElementById('drawer').close(); document.querySelector('[data-mode="scroll"]').click()`);
    await wait(900);
    assert.deepEqual(await page.evaluate(HIDDEN('#stage')), expected);
    assert.match(await page.evaluate(`getComputedStyle(document.querySelector('#stage text')).transition`), /opacity 0\.6s/);
    await page.evaluate(`document.getElementById('second').scrollIntoView({behavior: 'instant', block: 'start'})`);
    await wait(900);
    assert.deepEqual((await page.evaluate(HIDDEN('#stage'))).map(([, opacity]) => opacity), ['1', '1', '1']);
    assert.equal(run(['sheet', folder]).status, 0);
    await page.goto(join(folder, 'made/sheet.html'));
    await wait(200);
    assert.deepEqual(await page.evaluate(HIDDEN('article:first-child .picture')), expected);
    assert.deepEqual(page.errors, []);
  }));

test('draw says which parts the word of a line is about', () => {
  const scene = loadScene({
    parts: [{ id: 'a', place: 'own' }, { id: 'b', place: 'behind', feeds: 'a', verb: 'sends' }],
    processes: [{ id: 'p', uses: ['a'], in: 'a file' }],
  });
  const svg = renderScene(scene);
  assert.match(svg, /<g class="line on-floor" data-from="b" data-to="a">(?:(?!<\/g>).)*>sends</);
  assert.match(svg, /<text class="small" data-from="p"[^>]*>in: a file</);
});

test('a design that opens in Scroll has its stills read after the page has looked at them', { skip }, async () => {
  const folder = framed('data-from="files" data-to="other" ');
  edit(folder, 'design.json', (config) => ({ ...config, opens: 'scroll' }));
  assert.equal(run(['build', folder]).status, 0);
  assert.deepEqual(await cuts(folder), []);
});

test('a hand drawing that names a word\'s ends as data-ends is read as before', { skip }, async () => {
  const shown = await cuts(framed('data-ends="files other" '));
  assert.deepEqual(shown, []);
  assert.notDeepEqual(await cuts(framed('data-ends="export-job files" ')), []);
});

/* The page's key: its entries, those that do not show whole inside the stage, the smallest words, and what of a key
   the drawing on the stage still holds */
const KEY = `(() => {
  const stage = document.querySelector('#stage'), frame = stage.getBoundingClientRect();
  const entries = [...stage.querySelectorAll('.legend > span')];
  return [entries.length, entries.filter((e) => { const b = e.getBoundingClientRect();
    return !b.width || b.left < frame.left - 1 || b.right > frame.right + 1; }).length,
    Math.min(...entries.map((e) => parseFloat(getComputedStyle(e).fontSize))),
    stage.querySelector(':scope > svg').querySelectorAll('g.key, g.key-sign').length];
})()`;

test('the key is part of the page: whole and readable at every stop', { skip }, () => withChrome(async (newPage) => {
  const folder = writeShop(join(temporary(), 'shop'), (scene) => { scene.key = 'marks'; scene.views.push(structuredClone(BILL)); });
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  assert.equal(run(['build', folder]).status, 0);
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(folder, 'page.html'), '#scroll/overview');
  for (const { id } of STOPS) {
    await page.evaluate(`document.getElementById('${id}').scrollIntoView({ behavior: 'instant' });
      new Promise((done) => setTimeout(done, 200))`);
    const [entries, cut, size, left] = await page.evaluate(KEY);
    assert.ok(entries > 3, 'there is a key');
    assert.deepEqual([cut, size, left], [0, 12, 0], id);
  }
}));

test('a page without scripts shows the drawing, and no button that does nothing', { skip }, () => withChrome(async (newPage) => {
  const folder = writeShop(join(temporary(), 'shop'));
  assert.equal(run(['build', folder]).status, 0);
  const page = await newPage({ width: 390, height: 844 });
  await page.call('Emulation.setScriptExecutionDisabled', { value: true });
  await page.goto(join(folder, 'page.html'));
  const { result } = await page.call('Runtime.evaluate', { returnByValue: true, expression: `[
    document.querySelector('#drawing > svg').getBoundingClientRect().width,
    [...document.querySelectorAll('nav button')].some((b) => b.checkVisibility()),
    document.querySelector('nav .title').textContent, document.documentElement.scrollWidth <= innerWidth]` });
  const [wide, buttons, title, fits] = result.value;
  assert.ok(wide > 300, `the drawing is ${wide} px wide`);
  assert.deepEqual([buttons, title, fits], [false, 'Repair shop', true]);
}));

test('the keyboard reaches a part that leads to the text, and Enter follows it', { skip }, () => withChrome(async (newPage) => {
  const folder = writeShop(join(temporary(), 'shop'));
  assert.equal(run(['build', folder]).status, 0);
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(folder, 'page.html'), '#scroll/overview');       // in Scan a picture opens larger instead
  await rested(page);
  const reached = await page.evaluate(`(() => {
    const parts = [...document.querySelectorAll('#stage g.goes')];
    return [parts.length, parts.filter((g) => g.tabIndex === 0 && g.getAttribute('role') === 'link').length,
      parts.every((g) => g.querySelector('title').textContent)];
  })()`);
  assert.ok(reached[0] > 0);
  assert.deepEqual(reached.slice(1), [reached[0], true]);
  await page.evaluate(`document.querySelector('#stage g.goes[id$=part-till]').focus()`);
  await page.press('Enter', 'Enter', 13, '\\r');
  assert.equal(await page.evaluate("document.querySelector('li.reached').textContent.includes('card service')"), true);
}));

/* Every word of a process and of a line in one picture: whether it shows, whole, inside the picture */
const LINE_WORDS = (svg) => `[...document.querySelectorAll('${svg} [data-from] text, ${svg} text[data-from]')]
  .filter((text) => !text.closest('.away')).map((text) => {
    const word = text.getBoundingClientRect(), room = text.ownerSVGElement.getBoundingClientRect();
    return [text.textContent, getComputedStyle(text).opacity === '1'
      && word.left >= room.left - 1 && word.right <= room.right + 1 && word.top >= room.top - 1 && word.bottom <= room.bottom + 1];
  })`;

// The browser check does not count a hidden word, so the frame is asked for each of them
test('a stop with `keep` frames the words of the process it lights and of the lines that stay', { skip }, () => withChrome(
  async (newPage) => {
    const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
      sections[0].picture = { lit: ['fix'], keep: ['workshop', 'till'], view: ['desk'] };
    });
    edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
    assert.equal(run(['build', folder]).status, 0);
    for (const [hash, svg] of [['', '#overview .still'], ['#scroll/overview', '#stage']]) {
      for (const width of [1440, 390]) {
        const page = await newPage({ width, height: 900, reducedMotion: true });
        await page.goto(join(folder, 'page.html'), hash);
        await rested(page);
        const words = await page.evaluate(LINE_WORDS(svg));
        assert.ok(words.some(([text]) => text.startsWith('in: ')), `${width}${hash}: ${words}`);
        assert.deepEqual(words.filter(([, whole]) => !whole), [], `${width}${hash}`);
        await page.close();
      }
    }
  }));

test('a stop that shows only what it keeps takes no notice of `view` when it hides cut names', () => {
  const crop = new Function(`${readFileSync(new URL('../page/crop.js', import.meta.url), 'utf8')}\nreturn { stopIds };`)();
  const svg = { querySelector: () => null };
  assert.deepEqual([...crop.stopIds(svg, { view: ['desk'], lit: ['fix'], keep: ['till'] })], ['fix']);
  assert.ok(crop.stopIds(svg, { view: ['desk'], lit: ['fix'] }).has('desk'));
});
