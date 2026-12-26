import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, withChrome } from '../src/browser.js';
import { renderText } from '../src/text.js';
import { edit, gives, read, run, sampleDesign, write } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';
const STATES = { 'DEMO-1': 'exists', 'DEMO-2': 'in-progress', 'DEMO-3': 'not-started' };
const states = new Map(Object.entries(STATES).map(([key, state]) => [key, { state }]));
const sumOf = (point) => /data-sum="([^"]+)"/.exec(
  renderText([{ name: 't', data: { sections: [{ id: 's', title: 'S', body: [point] }] } }], states).sections)?.[1];

test('a point sums the states of its phrases, its sub-points among them', () => {
  assert.equal(sumOf({ text: '[[A|DEMO-1]] and [[B|DEMO-1]].' }), 'done');
  assert.equal(sumOf({ text: '[[A|DEMO-1]].', sub: ['[[C|DEMO-3]].'] }), 'started');
  assert.equal(sumOf({ text: '[[B|DEMO-2]] and [[C|DEMO-3]].' }), 'started');
  assert.equal(sumOf({ text: '[[C|DEMO-3]].' }), 'not started');
  assert.equal(sumOf({ text: 'None.' }), undefined);
  assert.equal(sumOf({ text: 'A.', more: [{ label: 'M', blocks: ['[[A|DEMO-1]]'] }] }), undefined);
});

test('a design with no states has none of the mark\'s styles', () => {
  const folder = sampleDesign();
  run(['build', folder]);
  assert.ok(!read(folder, 'page.html').includes('.sum'));
});

test('a phrase, a point and a lede with a state share one set of signs', () => {
  for (const place of ['point', 'lede']) {
    const folder = sampleDesign();
    write(folder, 'states.json', JSON.stringify({ 'DEMO-1': { state: 'exists' } }));
    if (place === 'lede') edit(folder, 'design.json', (config) => ({ ...config, lede: '[[It|DEMO-1]] is built.' }));
    else edit(folder, 'text.json', (text) => { text.sections[0].body.push({ text: '[[A|DEMO-1]].' }); });
    assert.equal(run(['build', folder]).status, 0);
    const page = read(folder, 'page.html');
    assert.match(page, /\.sum\[data-sum=done\]::before,a\.state\[data-state=exists\]::after\{/);
    assert.ok(!page.includes('\\25CF'));
  }
});

const shown = (word) => [word, 'none', '', ''];

test('the live add-on keeps the mark up to date and leaves canceled out', { skip }, async () => {
  const folder = sampleDesign();
  write(folder, 'states.json', JSON.stringify(Object.fromEntries(Object.keys(STATES).map((key) => [key, { state: 'not-started' }]))));
  write(folder, 'live.js', 'async function liveStates() { return window.answer; }\n');
  edit(folder, 'design.json', (config) => ({ ...config, live: 'live.js' }));
  edit(folder, 'text.json', (text) => { text.sections[0].body.push({ id: 'p-sum', text: '[[A|DEMO-1]] [[B|DEMO-2]].' }); });
  assert.equal(run(['build', folder]).status, 0);
  await withChrome(async (newPage) => {
    const page = await newPage({ width: 1440, height: 900 });
    await page.call('Page.addScriptToEvaluateOnNewDocument', { source: 'window.answer = {}' });
    await page.goto(`${folder}/page.html`);
    const after = async (answer) => {
      await page.evaluate(`window.answer = ${JSON.stringify(answer)}; document.dispatchEvent(new Event('visibilitychange'))`);
      await page.evaluate('new Promise((done) => setTimeout(done, 100))');
      return page.evaluate(`(() => { const m = document.querySelector('[id="overview/p-sum"] .sum');
        const bullet = getComputedStyle(m.parentElement, '::before').display; // the dot, gone where the mark is
        return m.hidden ? [null, bullet] : [m.getAttribute('aria-label'), bullet, m.title, m.textContent]; })()`);
    };
    assert.deepEqual(await after({}), shown('not started'));
    assert.deepEqual(await after({ 'DEMO-1': 'exists', 'DEMO-2': 'exists' }), shown('done'));
    assert.deepEqual(await after({ 'DEMO-1': 'exists', 'DEMO-2': 'canceled' }), shown('done'));
    assert.deepEqual(await after({ 'DEMO-1': 'exists', 'DEMO-2': 'not-started' }), shown('started'));
    assert.deepEqual(await after({ 'DEMO-1': 'canceled', 'DEMO-2': 'canceled' }), [null, 'block']);
    assert.deepEqual(await after({}), shown('not started'));
  });
});

test('the sum is the bullet of a point, and stands after the number of a step', () => {
  const point = { text: '[[A|DEMO-1]].' };
  const html = renderText([{ name: 't', data: { sections: [{ id: 's', title: 'S', body: [point, { steps: [point] }] }] } }], states)
    .sections;
  const mark = '<span class="sum" data-sum="done" role="img" aria-label="done"></span><strong>';
  assert.equal(html.split(`<li>${mark}`).length, 3, html);
});

/** The sample with these points at the end of its first section, built. */
function withPoints(body, more = () => {}) {
  const folder = sampleDesign();
  write(folder, 'states.json', JSON.stringify(Object.fromEntries(Object.entries(STATES).map(([key, state]) => [key, { state }]))));
  edit(folder, 'text.json', (text) => { text.sections[0].body.push(...body); });
  more(folder);
  const built = run(['build', folder]);
  assert.equal(built.status, 0, built.stderr);
  return folder;
}

/** Of each point by id: whether its mark is read out, and which of its phrases draw a sign. */
const SIGNS = `Object.fromEntries([...document.querySelectorAll('#text li[id]')].filter((li) => li.querySelector(':scope > .sum')).map((li) => [li.id.split('/')[1],
  [li.querySelector(':scope > .sum').getAttribute('aria-hidden') !== 'true',
    [...li.querySelectorAll('a.state')].map((a) => getComputedStyle(a, '::after').display !== 'none')]]))`;

test('a point and its first phrase in one state are marked once, and the state is read once', { skip }, () => {
  const folder = withPoints([
    { id: 'same', text: '[[A|DEMO-1]] is built.' },
    { id: 'mixed', text: '[[A|DEMO-1]] and [[C|DEMO-3]].' },
    { id: 'half', text: 'First [[B|DEMO-2]], then [[more of it|DEMO-2]].' },
    { id: 'below', text: 'A list.', sub: ['[[A|DEMO-1]].'] },
  ]);
  return withChrome(async (newPage) => {
    const page = await newPage({ width: 1440, height: 900 });
    await page.goto(`${folder}/page.html`);
    assert.deepEqual(await page.evaluate(SIGNS), {
      same: [false, [false]], mixed: [true, [true, true]], half: [false, [false, true]], below: [true, [true]],
    });
  });
});

test('the live add-on pairs the marks again as the states change', { skip }, () => {
  const folder = withPoints([{ id: 'p', text: '[[A|DEMO-1]] and [[B|DEMO-2]].' }], (to) => {
    write(to, 'live.js', 'async function liveStates() { return window.answer; }\n');
    edit(to, 'design.json', (config) => ({ ...config, live: 'live.js' }));
  });
  return withChrome(async (newPage) => {
    const page = await newPage({ width: 1440, height: 900 });
    await page.call('Page.addScriptToEvaluateOnNewDocument', { source: 'window.answer = {}' });
    await page.goto(`${folder}/page.html`);
    const after = (answer) => gives(page, `(window.answer = ${JSON.stringify(answer)},
      document.dispatchEvent(new Event('visibilitychange')), ${SIGNS})`, answer.expected);
    await after({ expected: { p: [true, [true, true]] } });
    await after({ 'DEMO-2': 'exists', expected: { p: [false, [false, true]] } });
    await after({ expected: { p: [true, [true, true]] } });
  });
});

/** The quads of every `::after` of a state phrase, in page order. */
async function signQuads(page) {
  const { root } = await page.call('DOM.getDocument', { depth: -1 });
  const found = [];
  const walk = (node) => {
    const of = Object.fromEntries((node.attributes ?? []).flatMap((value, i, all) => (i % 2 ? [] : [[value, all[i + 1]]])));
    if (node.nodeName === 'A' && of.class?.split(' ').includes('state')) found.push(...node.pseudoElements ?? []);
    (node.children ?? []).forEach(walk);
  };
  walk(root);
  return Promise.all(found.map(async ({ nodeId }) => (await page.call('DOM.getContentQuads', { nodeId })).quads[0]));
}

test('at 390 a sign stands on the line its phrase ends on, just after its last word', { skip }, () => {
  // Phrases that start at every place along a line, several of them running over its end.
  const body = Array.from({ length: 24 }, (_, i) => ({ text: `Then ${'we go '.repeat(i % 12)}${'on '.repeat(i >> 3)}to `
    + '[[collect every booking of the coming week|DEMO-3]] and [[the rest|DEMO-1]] of it.' }));
  const folder = withPoints(body);
  return withChrome(async (newPage) => {
    const page = await newPage({ width: 390, height: 844 });
    await page.goto(`${folder}/page.html`);
    const ends = await page.evaluate(`[...document.querySelectorAll('#text a.state')].map((a) => {
      const rects = [...a.getClientRects()], last = rects.at(-1);
      return { top: last.top, bottom: last.bottom, right: last.right, width: last.width, lines: rects.length };
    })`);
    const signs = await signQuads(page);
    assert.equal(signs.length, ends.length);
    assert.ok(ends.some((at) => at.lines > 1), 'some phrases wrap');
    ends.forEach((at, i) => {
      const [x, y] = [(signs[i][0] + signs[i][4]) / 2, (signs[i][1] + signs[i][5]) / 2];
      assert.ok(y > at.top + 3 && y < at.bottom - 3, `sign ${i} at ${y}, its line ${at.top} to ${at.bottom}`);
      assert.ok(x < at.right && x > at.right - 16, `sign ${i} at ${x}, its phrase ending at ${at.right}`);
      assert.ok(at.width > 30, `sign ${i} stands alone at a line end`);
    });
  });
});
