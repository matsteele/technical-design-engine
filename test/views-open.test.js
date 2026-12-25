import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { MESSAGES, checkPage } from '../src/full.js';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { VIEWS } from '../src/viewcheck.js';
import { allMarks } from '../src/marks.js';
import { SHOP_MARKS, opened, writeShop } from './shop.js';
import { read, run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

function shop(change) {
  return writeShop(join(temporary(), 'shop'), change);
}

function checked(folder) {
  run(['build', folder]);
  run(['check', folder]);
  const report = JSON.parse(read(folder, 'made/checks.json'));
  return Object.fromEntries(report.results.map((entry) => [entry.name, entry]));
}

test('the shop passes every check, its beside view and its lit items among them', () => {
  const found = checked(shop());
  assert.deepEqual(Object.values(found).filter((entry) => entry.status !== 'pass').map((entry) => entry.name), []);
  assert.equal(found.views.looked, 4);
});

const failsViews = (change) => checked(shop(change)).views.failures.join('\n');
const moreSteps = (count) => (scene) => {
  scene.views[1] = { id: 'repair', of: 'workshop', form: 'steps', items: Array.from({ length: count },
    (_, i) => ({ id: `s${i}`, name: `Step ${i}` })) };
};
const plain = (change) => (scene, sections) => {
  for (const section of sections) section.picture.lit = (section.picture.lit ?? []).filter((id) => !id.startsWith('repair.'));
  for (const section of sections) for (const item of section.body) item.about = item.about.filter((id) => !id.startsWith('repair.'));
  change(scene, sections);
};

test('views fails on nine steps and passes on eight', () => {
  assert.match(failsViews(plain(moreSteps(9))), new RegExp(`view 'repair' ${VIEWS.items}`));
  assert.equal(failsViews(plain(moreSteps(8))), '');
});

test('views fails on each other limit', () => {
  const lit = (ids) => (scene, sections) => { sections[5].picture.lit = ids.map((id) => `repair.${id}`); };
  assert.match(failsViews(lit(['strip', 'sort', 'fit', 'test'])), new RegExp(VIEWS.lit));
  assert.match(failsViews((scene) => { scene.views[1].items[0].name = 'x'.repeat(29); }), new RegExp(VIEWS.name));
  assert.match(failsViews((scene) => { scene.views[1].items[1].beside = true; }), new RegExp(VIEWS.pairs));
  const six = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, mark: 'tick' }));
  const seven = [...six, { id: 'g', mark: 'tick' }];
  assert.match(failsViews((scene) => { scene.views[0].items[0].inside = seven; }), new RegExp(VIEWS.sheets));
  const wide = 'Wwwwwwwwwwwwwwwwwwwwwwwwwwww';
  assert.match(failsViews((scene) => { scene.views[0].items[1].name = wide; }), new RegExp(VIEWS.wide));
  const tall = (scene) => {
    scene.views[0].items[0].inside = six.slice(0, 4);
    scene.views[0].items[1].inside = six.slice(0, 4).map(({ id, mark }) => ({ id: `${id}2`, mark }));
  };
  assert.match(failsViews((scene, sections) => { tall(scene); sections[3].picture.lit = ['jobs.today', 'jobs.regular']; }),
    new RegExp(VIEWS.high));
  assert.ok(failsViews((scene, sections) => { sections[5].picture.box = [0, -300, 900, 500]; }).includes(VIEWS.frames));
});

test('views passes a view no stop opens, and one whose stops light different parts', () => {
  assert.equal(failsViews((scene, sections) => {
    sections.splice(6, 1);
    sections[1].picture.lit = ['desk'];
    sections[2].picture.lit = ['jobs.today', 'till'];
  }), '');
});

test('parts fails an item that is not there, and a lit item whose view the stop does not open', () => {
  const none = checked(shop((scene, sections) => { sections[2].picture.lit = ['jobs.tomorrow']; }));
  assert.match(none.parts.failures.join('\n'), /'tomorrow' is not an item of view 'jobs'/);
  const shut = checked(shop((scene, sections) => { sections[0].picture.lit = ['jobs.today']; }));
  assert.match(shut.parts.failures.join('\n'), /lights 'jobs\.today' but does not open 'jobs'/);
});

const boxOf = (svg, id) => new RegExp(`id="${id}"[^>]*data-box="([^"]*)"`).exec(svg)[1].split(' ').map(Number);
const render = (asked, layout, faults = []) => renderScene(loadScene({ ...opened(), ...(layout && { layout }) }, [],
  allMarks(SHOP_MARKS)), { asked, faults });

test('a view that would cover a lit part stands beside its own, right and then left', () => {
  const [partX, , partWide] = boxOf(render({}), 'part-workshop');
  const above = boxOf(render({}), 'open-repair');
  assert.ok(above[1] < -200);
  const bar = { repair: { parts: ['fix'] } };
  const moved = boxOf(render(bar), 'open-repair');
  assert.ok(moved[0] + moved[2] > partX + partWide + 100 || moved[0] < partX - 100, `${moved}`);
});

test('where no place is clear, the fault names the view\'s part and what it would cover', () => {
  const faults = [];
  render({ repair: { parts: ['fix', 'job-sheet', 'till', 'reminders'] } }, undefined, faults);
  assert.match(faults.join('\n'), new RegExp(`view 'repair' ${VIEWS.noPlace}.*'workshop'.*'(fix|till|job-sheet)'`));
});

test('layout.at puts a view where it says, and needs why', () => {
  const at = (side) => boxOf(render({}, { repair: { at: side, why: 'to look' } }), 'open-repair');
  const [partX, , partWide] = boxOf(render({}), 'part-workshop');
  assert.ok(at('left')[0] < partX - 100);
  assert.ok(at('right')[0] + at('right')[2] > partX + partWide + 100);
  assert.throws(() => render({}, { repair: { at: 'right' } }), /needs why/);
  assert.throws(() => render({}, { repair: { at: 'below', why: 'no' } }), /at is above, right, left/);
});

const openStops = `stops.filter((stop) => (stop.open || []).length)`;

test('the page at 1440 and 390 px: every browser check passes, and each made view keeps its part', { skip }, async () => {
  const folder = shop();
  assert.equal(run(['build', folder]).status, 0);
  const results = await checkPage(read(folder, 'page.html'), { windows: [[1440, 900], [390, 844]] });
  assert.deepEqual(results.flatMap((entry) => entry.failures), []);
  assert.ok(results.find((entry) => entry.name === 'names').looked > 20);
});

test('a still holds its own view and set only, and the stops of a view share one frame', { skip }, () => withChrome(
  async (newPage) => {
    const folder = shop();
    assert.equal(run(['build', folder]).status, 0);
    const page = await newPage({ width: 1440, height: 900 });
    await page.goto(join(folder, 'page.html'));
    const held = await page.evaluate(`${openStops}.map((stop) => {
      const svg = document.querySelector('#' + stop.id + ' figure.still svg');
      return [stop.id, [...svg.querySelectorAll('g[data-made]')].map((g) => g.dataset.open),
        svg.querySelectorAll('g.set').length, svg.getAttribute('viewBox')];
    })`);
    for (const [, views, sets] of held) assert.deepEqual([views.length, sets], [1, 1]);
    const frames = new Map(held.map(([, [view]]) => [view, new Set()]));
    for (const [, [view], , frame] of held) frames.get(view).add(frame);
    assert.deepEqual([...frames.values()].map((set) => set.size), [1, 1, 1, 1]);
    const gone = await page.evaluate(`[...document.querySelectorAll('#sheet figure.still svg .away[data-part]')]
      .map((g) => g.dataset.part)`);
    assert.ok(gone.includes('workshop'), gone.join(' '));
  }));

test('names fails where a name of an open view is too small to read', { skip }, async () => {
  const folder = shop();
  assert.equal(run(['build', folder]).status, 0);
  const small = read(folder, 'page.html').replace('.drawing g.view text{text-anchor:start;font-size:13px',
    '.drawing g.view text{text-anchor:start;font-size:6px');
  const results = await checkPage(small, { windows: [[1440, 900]] });
  const names = results.find((entry) => entry.name === 'names');
  assert.ok(names.failures.length && names.failures.every((line) => line.startsWith(MESSAGES.names)), names.failures.join('\n'));
});

const viewNameSizes = `[...document.querySelectorAll('#stage svg g[data-made] text')]
  .filter((text) => text.getBoundingClientRect().width && text.checkVisibility())
  .map((text) => parseFloat(getComputedStyle(text).fontSize) * text.getScreenCTM().a)`;

test('a made view fills its frame at 1440: every name of it reads at 11 to 20 px', { skip }, () => withChrome(
  async (newPage) => {
    const folder = shop();
    assert.equal(run(['build', folder]).status, 0);
    const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
    await page.goto(join(folder, 'page.html'));
    await page.evaluate(`document.querySelector('[data-mode="scroll"]').click()`);
    for (const id of await page.evaluate(`${openStops}.map((stop) => stop.id)`)) {
      await page.evaluate(`document.getElementById('${id}').scrollIntoView({ behavior: 'instant' })`);
      await page.evaluate('new Promise((done) => setTimeout(done, 400))');
      const sizes = await page.evaluate(viewNameSizes);
      assert.ok(sizes.length && Math.min(...sizes) >= 11 && Math.max(...sizes) <= 20.1, `${id}: ${sizes.map(Math.round)}`);
    }
  }));

test('a process opens its own steps over its name, and the frame may cut the bar', () => {
  const svg = renderScene(loadScene(opened(), [], allMarks(SHOP_MARKS)), { faults: [] });
  const box = (id) => svg.split(`id="${id}"`)[1].match(/data-box="([^"]+)"/)[1].split(' ').map(Number);
  const [view, bar] = [box('open-visit'), box('part-fix')];
  assert.ok(view[2] < bar[2] + 120 && view[1] < bar[1], `${view} ${bar}`);
  const beside = opened();
  beside.layout = { visit: { at: 'right', why: 'no' } };
  assert.throws(() => loadScene(beside, [], allMarks(SHOP_MARKS)), /stands over its bar/);
});

const framedShare = `(() => {
  const svg = document.querySelector('#stage svg'), [, , wide, tall] = svg.getAttribute('viewBox').split(' ').map(Number);
  const view = [...svg.querySelectorAll('g[data-made]')].find((g) => g.style.display !== 'none');
  const [, , w, h] = view.dataset.box.split(' ').map(Number);
  return { share: Math.max((w + 44) / wide, (h + 44) / tall), px: svg.getScreenCTM().a };
})()`;

test('a made view is not held back to show more of the drawing', { skip }, () => withChrome(async (newPage) => {
  const folder = shop();
  assert.equal(run(['build', folder]).status, 0);
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(folder, 'page.html'));
  await page.evaluate(`document.querySelector('[data-mode="scroll"]').click()`);
  for (const id of await page.evaluate(`${openStops}.map((stop) => stop.id)`)) {
    await page.evaluate(`document.getElementById('${id}').scrollIntoView({ behavior: 'instant' })`);
    await page.evaluate('new Promise((done) => setTimeout(done, 400))');
    const { share, px } = await page.evaluate(framedShare);
    assert.ok(share > 0.98 || px > 1.5, `${id}: the view fills ${share.toFixed(2)} of its frame at ${px.toFixed(2)} px a unit`);
  }
}));

const nameless = `[...document.querySelectorAll('#stage svg g[data-part]:not([data-open]):not(.slab):not(.away)')]
  .filter((g) => g.querySelector('text.cropped')).map((g) => g.dataset.part)`;

test('while a view is open no box on the stage is left without its name', { skip }, () => withChrome(async (newPage) => {
  const folder = shop();
  assert.equal(run(['build', folder]).status, 0);
  const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
  await page.goto(join(folder, 'page.html'));
  await page.evaluate(`document.querySelector('[data-mode="scroll"]').click()`);
  for (const id of await page.evaluate(`${openStops}.map((stop) => stop.id)`)) {
    await page.evaluate(`document.getElementById('${id}').scrollIntoView({ behavior: 'instant' })`);
    await page.evaluate('new Promise((done) => setTimeout(done, 400))');
    assert.deepEqual(await page.evaluate(nameless), [], id);
  }
}));
