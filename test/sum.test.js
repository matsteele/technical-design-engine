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
  assert.ok(!read(folder, 'page.html').includes('.sum{'));
});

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
        return m.hidden ? null : m.textContent; })()`);
    };
    assert.equal(await after({}), '\u25CC not started');
    assert.equal(await after({ 'DEMO-1': 'exists', 'DEMO-2': 'exists' }), '\u25CF done');
    assert.equal(await after({ 'DEMO-1': 'exists', 'DEMO-2': 'canceled' }), '\u25CF done');
    assert.equal(await after({ 'DEMO-1': 'exists', 'DEMO-2': 'not-started' }), '\u25CB started');
    assert.equal(await after({ 'DEMO-1': 'canceled', 'DEMO-2': 'canceled' }), null);
    assert.equal(await after({}), '\u25CC not started');
  });
});
