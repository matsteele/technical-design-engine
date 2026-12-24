import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { checkPage } from '../src/full.js';
import { readFrame } from '../src/frames.js';
import { edit, mutate, read, run, sampleDesign, write } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';
const MOCK = `<!doctype html>
<html><head><style>body{font:16px sans-serif}</style></head>
<body><p id="out">waiting</p>
<script type="application/json" id="data">{"rows": 3}</script>
<script>
document.getElementById('out').textContent = 'rows ' + JSON.parse(document.getElementById('data').textContent).rows;
let reach = 'no';
try { reach = parent.document.title; } catch (error) { reach = 'cut off'; }
parent.postMessage(document.getElementById('out').textContent + ', ' + reach, '*');
</script></body></html>
`;

function mocked(mock = MOCK) {
  const folder = sampleDesign();
  mkdirSync(join(folder, 'frames'));
  write(folder, 'frames/screen.html', mock);
  edit(folder, 'text.json', (text) => {
    text.sections[0].body.push({ para: 'A screen.', more: [{ label: 'The screen', blocks: [{ frame: 'screen', note: 'Invented.' }] }] });
  });
  return folder;
}

const built = (folder) => {
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return read(folder, 'page.html');
};

async function runsInTheDrawer(newPage, html) {
  const folder = sampleDesign();
  write(folder, 'shown.html', html);
  const page = await newPage({ width: 1440, height: 900 });
  await page.call('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.said = []; addEventListener('message', (event) => window.said.push(event.data));`,
  });
  await page.goto(join(folder, 'shown.html'));
  assert.equal(await page.evaluate(`document.querySelectorAll('iframe').length`), 0, 'filled before the drawer opens');
  await page.evaluate(`[...document.querySelectorAll('button[data-drawer]')].find((b) => b.textContent === 'The screen').click()`);
  await page.evaluate('new Promise((done) => setTimeout(done, 500))');
  const frame = await page.evaluate(`(() => { const f = document.querySelector('#drawer iframe');
    return f && [f.getAttribute('sandbox'), f.title]; })()`);
  assert.deepEqual(frame, ['allow-scripts', 'The screen']);
  assert.deepEqual(await page.evaluate('window.said.filter((s) => window === window.top)'), ['rows 3, cut off']);
  assert.deepEqual(page.errors, []);
  await page.evaluate(`document.getElementById('drawer').close()`);
  await page.evaluate('new Promise((done) => setTimeout(done, 100))');
  assert.equal(await page.evaluate(`document.querySelectorAll('iframe').length`), 0);
}

test('a mock-up fills its drawer, runs its script and stays cut off from the page', { skip }, () => withChrome(async (newPage) => {
  const html = built(mocked());
  await runsInTheDrawer(newPage, html);
  const unhashed = html.replace(/(script-src 'sha256-[^']+') 'sha256-[^']+'/, '$1');
  assert.notEqual(unhashed, html);
  await assert.rejects(runsInTheDrawer(newPage, unhashed), { code: 'ERR_ASSERTION' }, 'the script ran without its hash');
  const unsandboxed = mutate(html, 'frame.setAttribute("sandbox", "allow-scripts");', '');
  await assert.rejects(runsInTheDrawer(newPage, unsandboxed), { code: 'ERR_ASSERTION' });
}));

test('a page with a mock-up passes the browser checks and holds no head tag in text', { skip }, async () => {
  const html = built(mocked());
  assert.equal(html.split('<head').length - 1, 2, 'only the page\'s own <head> and <header>');
  for (const { name, failures } of await checkPage(html, { windows: [[1440, 900]] })) assert.deepEqual(failures, [], name);
});

test('a mock-up that loads from outside, or has an inline handler, stops the build', () => {
  for (const [markup, cause] of [
    ['<link rel="stylesheet" href="https://tracker.example/a.css">', /<link href> loads from outside/],
    ['<img src="picture.png">', /<img src> loads from outside/],
    ['<script src="a.js"></script>', /<script src> loads from outside/],
    ['<style>@import "a.css";</style>', /@import/],
    ['<p style="background:url(a.png)">x</p>', /url\(a\.png\) loads from outside/],
    ['<button onclick="go()">x</button>', /inline handlers/],
  ]) {
    const result = run(['build', mocked(`${markup}${MOCK}`)]);
    assert.equal(result.status, 1, markup);
    assert.match(result.stderr, cause);
  }
  assert.deepEqual(readFrame('<a href="https://tracker.example/">go</a><img src="data:,">'
    + '<script>const html = `<img src="${x}">`;</script><!-- <img src="y.png"> -->').problems, []);
});

test('a missing mock-up fails and an unused one warns', () => {
  const missing = mocked();
  edit(missing, 'text.json', (text) => { text.sections[0].body.at(-1).more[0].blocks[0].frame = 'gone'; });
  assert.match(run(['build', missing]).stderr, /no frames\/gone\.html/);
  const checked = run(['check', missing]);
  assert.equal(checked.status, 1);
  assert.match(checked.stdout, /fail {4}frames[\s\S]*no frames\/gone\.html[\s\S]*screen\.html is not used/);
  const unused = mocked();
  edit(unused, 'text.json', (text) => { text.sections[0].body.pop(); });
  built(unused);
  assert.match(run(['check', unused]).stdout, /warn {4}frames/);
});

test('a frame block is allowed in a drawer only', () => {
  const folder = mocked();
  edit(folder, 'text.json', (text) => { text.sections[0].body.push({ text: 'Here.', detail: [{ frame: 'screen' }] }); });
  assert.match(run(['build', folder]).stderr, /unknown key 'frame'/);
});
