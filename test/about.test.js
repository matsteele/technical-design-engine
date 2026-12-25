import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, withChrome } from '../src/browser.js';
import { edit, read, run, sampleDesign, write } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The sample with two state phrases, the first in a sentence that has a source. */
function built(states, live) {
  const folder = sampleDesign();
  write(folder, 'states.json', JSON.stringify(states));
  edit(folder, 'text.json', (text) => {
    text.sections[0].body.push({ text: '[[A|DEMO-1]] and [[B|DEMO-2]].', source: 'The note' });
  });
  if (live) {
    write(folder, 'live.js', 'async function liveStates() { return window.answer; }\n');
    edit(folder, 'design.json', (config) => ({ ...config, live: 'live.js' }));
  }
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return folder;
}
const SAVED = { 'DEMO-1': { state: 'exists', title: 'Write <the> export', read: '24 Dec 2026' }, 'DEMO-2': { state: 'exists' } };

test('a phrase carries the title and date it has, and nothing without them', () => {
  const page = read(built(SAVED), 'page.html');
  assert.ok(page.includes('data-tip="Write &#60;the&#62; export\nread 24 Dec 2026"'));
  assert.match(page, /data-issue="DEMO-2" href=/);
});

test('a title that is not a string is an error', () => {
  const folder = built(SAVED);
  write(folder, 'states.json', '{"DEMO-1": {"state": "exists", "title": 3}}');
  assert.match(run(['build', folder]).stderr, /'DEMO-1' has a title that is not a string/);
});

const SHOW = (event) => `(() => { const [a, b] = document.querySelectorAll('#text a.state');
  return [a, b].map((link) => { link.dispatchEvent(new Event('${event}', { bubbles: true }));
    const tip = document.querySelector('#tip'); return [tip.hidden ? null : tip.textContent, link.getAttribute('title')]; }); })()`;

async function shown(folder, answer, event) {
  let found;
  await withChrome(async (newPage) => {
    const page = await newPage({ width: 1440, height: 900 });
    await page.call('Page.addScriptToEvaluateOnNewDocument', { source: `window.answer = ${JSON.stringify(answer)}` });
    await page.goto(`${folder}/page.html`);
    await page.evaluate('new Promise((done) => setTimeout(done, 150))');
    found = await page.evaluate(SHOW(event));
  });
  return found;
}

for (const event of ['pointerover', 'focusin']) {
  test(`${event} gives the saved title and date, then the sentence's source`, { skip }, async () => {
    assert.deepEqual(await shown(built(SAVED), {}, event),
      [['Write <the> export\nread 24 Dec 2026\nThe note', null], ['The note', null]]);
  });
}

test('the live answer gives its own title and the date of this read, and no state', { skip }, async () => {
  const [first, second] = await shown(built(SAVED, true),
    { 'DEMO-1': 'in-progress', 'DEMO-2': { state: 'exists', title: 'Keep the file' } }, 'pointerover');
  assert.match(first[0], /^Write <the> export\nread .*\nThe note$/);
  assert.match(second[0], /^Keep the file\nread .*\nThe note$/);
  assert.doesNotMatch(`${first[0]} ${second[0]}`, /in progress|exists|not started/);
  assert.deepEqual([first[1], second[1]], [null, null]);
});
