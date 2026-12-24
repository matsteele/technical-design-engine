import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { edit, mutate, read, run, sampleDesign, write } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';
const KEYS = Array.from({ length: 12 }, (_, i) => `DEMO-${i + 1}`);

/** A design whose states are all saved as not started, one phrase for each key and one again in a drawer. */
function tracked(live) {
  const folder = sampleDesign();
  const states = Object.fromEntries(KEYS.map((key) => [key, { state: 'not-started' }]));
  write(folder, 'states.json', JSON.stringify(states));
  edit(folder, 'text.json', (text) => {
    const phrases = KEYS.map((key, i) => `[[part ${i + 1}|${key}]]`).join(', ');
    text.sections[0].body.push({ para: `${phrases}.`, more: [{ label: 'More', blocks: ['[[again|DEMO-1]]'] }] });
  });
  edit(folder, 'design.json', (config) => ({ ...config, live }));
  return folder;
}

const built = (folder) => {
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return read(folder, 'page.html');
};
const linear = () => built(tracked({ addon: 'linear', server: 'demo-connector' }));
const own = () => {
  const folder = tracked('live.js');
  write(folder, 'live.js', 'async function liveStates(keys) { return window.answer(keys); }\n');
  return built(folder);
};

/** A connector that answers as the tracker's does. Set before the page's own script runs. */
const FAKE = `window.calls = []; window.mode = 'fine';
const TYPES = { 'DEMO-1': 'completed', 'DEMO-2': 'started', 'DEMO-3': 'canceled', 'DEMO-4': 'completed', 'DEMO-11': 'completed' };
const issue = (key) => ({ identifier: key, statusType: TYPES[key] ?? 'unstarted',
  status: key === 'DEMO-4' ? "Won't Do" : '<img src=x id=injected>' });
window.claude = { use: async () => ({ callTool: async (server, tool, input) => {
  window.calls.push([server, tool, input.entities?.length]);
  if (window.mode === 'refused') throw { code: 'approval_required' };
  return { structuredContent: { entities: input.entities.map((e) => issue(e.id)) } };
} }) };`;

/** Open a built page with `fake` in place, and report what its state phrases show. */
async function open(newPage, html, fake) {
  const folder = sampleDesign();
  write(folder, 'shown.html', html);
  const page = await newPage({ width: 1440, height: 900 });
  await page.call('Page.addScriptToEvaluateOnNewDocument', { source: fake });
  await page.goto(join(folder, 'shown.html'));
  const settle = () => page.evaluate('new Promise((done) => setTimeout(done, 150))');
  const shown = () => page.evaluate(`[...document.querySelectorAll('#text a.state')].map((a) =>
    [a.dataset.state, a.getAttribute('aria-label'), a.getAttribute('title')?.replace(/read .*/, 'read')])`);
  const again = async (mode) => {
    await page.evaluate(`window.mode = '${mode}'; document.dispatchEvent(new Event('visibilitychange'))`);
    await settle();
  };
  await settle();
  return { page, shown, again, settle };
}

const SAVED = (n) => ['not-started', `part ${n} (not started)`, null];

async function replaced(newPage, html) {
  const { page, shown } = await open(newPage, html, FAKE);
  const states = await shown();
  assert.deepEqual(states.slice(0, 5), [
    ['exists', 'part 1 (exists)', 'exists, read'],
    ['in-progress', 'part 2 (in progress)', 'in progress, read'],
    SAVED(3), SAVED(4),
    ['not-started', 'part 5 (not started)', 'not started, read'],
  ]);
  assert.equal(states[10][0], 'exists');
  assert.deepEqual(await page.evaluate('window.calls'),
    [['demo-connector', 'RetrieveEntities', 10], ['demo-connector', 'RetrieveEntities', 2]]);
  await page.evaluate(`[...document.querySelectorAll('button[data-drawer]')].find((b) => b.textContent === 'More').click()`);
  assert.equal(await page.evaluate(`document.querySelector('#drawer-body a.state').dataset.state`), 'exists');
  assert.equal(await page.evaluate(`!!document.getElementById('injected')`), false);
  assert.deepEqual(page.errors, []);
}

async function refusalKeepsSaved(newPage, html) {
  const { page, shown, again } = await open(newPage, html, FAKE);
  await again('refused');
  assert.deepEqual((await shown()).slice(0, 2), [SAVED(1), SAVED(2)]);
  const calls = await page.evaluate('window.calls.length');
  await again('fine');
  assert.equal(await page.evaluate('window.calls.length'), calls, 'asked again after a refusal');
  assert.deepEqual(page.errors, []);
}

const ANSWERS = `window.mode = 'fine'; window.answer = () => window.mode === 'error'
  ? Promise.reject(new Error('away')) : { 'DEMO-1': 'exists', 'DEMO-2': 'shipped', 'DEMO-3': 'toString', 'DEMO-4': null };`;

async function badValuesIgnored(newPage, html) {
  const { page, shown, again } = await open(newPage, html, ANSWERS);
  assert.deepEqual((await shown()).slice(0, 4), [['exists', 'part 1 (exists)', 'exists, read'], SAVED(2), SAVED(3), SAVED(4)]);
  await again('error');
  assert.deepEqual((await shown())[0], SAVED(1));
  assert.deepEqual(page.errors, []);
}

const CASES = [
  ['states read from the connector replace the saved ones', linear, replaced, 'a.setAttribute("data-state", state);', ''],
  ['a refusal keeps the saved states', linear, refusalKeepsSaved, 'restoreState(a);\n    const', 'const'],
  ['a value the page does not know, or an error, keeps the saved state', own, badValuesIgnored,
    'if (Object.hasOwn(words, state))', 'if (state)'],
];

for (const [name, make, scenario, from, to] of CASES) {
  test(name, { skip }, () => withChrome(async (newPage) => {
    const html = make();
    await scenario(newPage, html);
    await assert.rejects(scenario(newPage, mutate(html, from, to)), { code: 'ERR_ASSERTION' }, 'the mutated page passed');
  }));
}

test('the states are read again on the interval', { skip }, () => withChrome(async (newPage) => {
  const { page, settle } = await open(newPage, mutate(linear(), 'const LIVE_EVERY = 300000;', 'const LIVE_EVERY = 50;'), FAKE);
  await settle();
  assert.ok(await page.evaluate('window.calls.length') > 4);
}));

test('a design without live carries none of it, and the policy gains no connection', () => {
  const plain = built(sampleDesign());
  for (const word of ['liveStates', 'LIVE_', 'window.claude', 'iframe']) assert.ok(!plain.includes(word), word);
  assert.ok(!linear().includes('connect-src'));
});

test('a live file that is missing, does not parse or names no add-on stops the build', () => {
  const cases = [
    ['gone.js', /no gone\.js/], [{ addon: 'other', server: 'x' }, /no add-on 'other'/],
    [{ addon: 'linear' }, /'live' must be/],
  ];
  for (const [live, cause] of cases) assert.match(run(['build', tracked(live)]).stderr, cause);
  const folder = tracked('live.js');
  write(folder, 'live.js', 'async function liveStates( {');
  assert.match(run(['build', folder]).stderr, /live\.js: /);
});

const policyOf = (folder) => /Content-Security-Policy" content="([^"]*)"/.exec(built(folder))[1];
const RUNTIME = 'https://*.frame.claudeusercontent.com/_runtime/';
const HOST = 'https://tracker.example/api/';

test('only the add-on lets the host load its scripts, and a file of its own names its one host', () => {
  assert.match(policyOf(tracked({ addon: 'linear', server: 'Linear' })), new RegExp(`script-src [^;]*${RUNTIME.replace('*', '\\*')}`));
  const own = tracked('live.js');
  write(own, 'live.js', 'async function liveStates() { return {}; }\n');
  for (const folder of [sampleDesign(), own]) assert.ok(!policyOf(folder).includes('https:'), 'a page without the add-on');
  edit(own, 'design.json', (config) => ({ ...config, live: { file: 'live.js', host: HOST } }));
  const named = policyOf(own);
  assert.match(named, new RegExp(`script-src [^;]* ${HOST};`));
  assert.ok(named.includes(`connect-src ${HOST};`));
  for (const host of ['https://tracker.example', HOST.replace('https', 'http'), `${HOST} ${HOST}other/`,
    `${HOST};img-src *`, "https://tracker.example/'unsafe-inline'", `https:${'//'}*/`]) {
    edit(own, 'design.json', (config) => ({ ...config, live: { file: 'live.js', host } }));
    assert.match(run(['build', own]).stderr, /'live' must be/, host);
  }
});
