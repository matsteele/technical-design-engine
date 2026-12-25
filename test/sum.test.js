import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, withChrome } from '../src/browser.js';
import { renderText } from '../src/text.js';
import { edit, read, run, sampleDesign, write } from './support.js';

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
    assert.match(page, /\.sum\[data-sum=done\]::before,a\.state\[data-state=exists\]::before\{/);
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
        const bullet = getComputedStyle(m.parentElement).listStyleType;
        return m.hidden ? [null, bullet] : [m.getAttribute('aria-label'), bullet, m.title, m.textContent]; })()`);
    };
    assert.deepEqual(await after({}), shown('not started'));
    assert.deepEqual(await after({ 'DEMO-1': 'exists', 'DEMO-2': 'exists' }), shown('done'));
    assert.deepEqual(await after({ 'DEMO-1': 'exists', 'DEMO-2': 'canceled' }), shown('done'));
    assert.deepEqual(await after({ 'DEMO-1': 'exists', 'DEMO-2': 'not-started' }), shown('started'));
    assert.deepEqual(await after({ 'DEMO-1': 'canceled', 'DEMO-2': 'canceled' }), [null, 'disc']);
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
