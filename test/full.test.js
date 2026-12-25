import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { runCheck } from '../src/checks.js';
import { BROWSER_CHECKS, MESSAGES, checkPage } from '../src/full.js';
import { writeShop } from './shop.js';
import { drawnDesign, edit, mutate, read, run, sampleDesign, temporary, wideDrawing, write } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';
const WINDOWS = [[1440, 900]];
const NAMES_ON_NAMES = wideDrawing()
  .replace('>Export job</text>', '>Export job</text><text x="150" y="203" font-size="18">Other</text>');

function built(folder) {
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return read(folder, 'page.html');
}

const results = async (page) => Object.fromEntries(
  (await checkPage(page, { windows: WINDOWS })).map((entry) => [entry.name, entry]));

async function failsWith(page, name, pattern = /./) {
  const found = (await results(page))[name];
  assert.equal(found.status, 'fail', `${name} passed`);
  assert.ok(found.failures.some((line) => line.startsWith(MESSAGES[name]) && pattern.test(line)), found.failures.join('\n'));
  return found;
}

test('the sample passes every browser check, in both readings', { skip }, async () => {
  const found = await checkPage(built(sampleDesign()));
  assert.deepEqual(found.map((entry) => entry.name), BROWSER_CHECKS);
  for (const { name, failures, looked } of found) {
    assert.deepEqual(failures, [], name);
    assert.ok(looked || name === 'motion', `${name} looked at nothing`); // the sample has no turning mark
  }
});

test('cut: a frame through a name fails', { skip }, async () => {
  const folder = drawnDesign(wideDrawing());
  edit(folder, 'text.json', (text) => { text.sections[0].picture.box = [100, 100, 80, 200]; });
  await failsWith(built(folder), 'cut', /"Export job" at 'first'/);
});

test('overlap: a name on a name fails', { skip }, async () => {
  await failsWith(built(drawnDesign(NAMES_ON_NAMES)), 'overlap', /"Export job" on "Other"/);
});

test('overlap: the same words written twice in one place are one name', { skip }, async () => {
  const twice = wideDrawing().replace(/<text[^>]*>Export job<\/text>/, '$&$&');
  assert.deepEqual((await results(built(drawnDesign(twice)))).overlap.failures, []);
});

test('sideways: a page wider than the window fails', { skip }, async () => {
  await failsWith(mutate(built(sampleDesign()), 'h1{margin', 'h1{width:3000px;margin'), 'sideways');
});

test('stops: a part that is not lit at its stop fails', { skip }, async () => {
  const page = mutate(built(sampleDesign()), '(stop.lit || []).includes(g.dataset.part)', 'false');
  await failsWith(page, 'stops', /'export-job' at 'overview'/);
});

test('stops: a stop the Scroll reading never reaches fails', { skip }, async () => {
  const page = mutate(built(sampleDesign()), 'if (stop === current) return;', 'if (stop === current || stop.id === "data") return;');
  await failsWith(page, 'stops', /'data' is not reached in Scroll/);
});

test('hover: text that stresses a part its picture does not show fails', { skip }, async () => {
  const folder = drawnDesign(wideDrawing());
  edit(folder, 'text.json', (text) => { text.sections[0].body.push({ text: 'Kept in storage.', about: ['files'] }); });
  const page = built(folder);
  assert.deepEqual((await results(page)).hover.failures, []);
  const broken = mutate(page, 'const shows = ', 'const shows = () => true, unused = ');
  await failsWith(broken, 'hover', /stresses 'files' at Scan/);
});

test('console: an error and a policy refusal fail', { skip }, async () => {
  const page = built(sampleDesign());
  await failsWith(mutate(page, '"use strict";', '"use strict";\nconsole.error("planted");'), 'console', /planted/);
  await failsWith(mutate(page, '<main>', '<main><img src="planted.png" alt="">'), 'console', /planted\.png|Content Security/);
});

test('a page whose script did not finish fails every check', { skip }, async () => {
  const ready = 'document.documentElement.dataset.ready';
  const page = mutate(built(sampleDesign()), ready, `throw new Error("planted");\n${ready}`);
  const found = await checkPage(page, { windows: WINDOWS });
  for (const { name, status, failures } of found) {
    assert.equal(status, 'fail', name);
    assert.ok(failures.some((line) => line.includes(MESSAGES.unfinished)), name);
  }
});

test('check --full exits 0 on a good design, 1 on a bad one, and counts what was not run', { skip }, () => {
  const folder = sampleDesign();
  built(folder);
  const good = run(['check', '--full', folder]);
  assert.equal(good.status, 0, good.stdout + good.stderr);
  assert.match(good.stdout, /NOT RUN: 0 browser checks\n$/);
  const plain = run(['check', folder]);
  assert.match(plain.stdout, new RegExp(`NOT RUN: ${BROWSER_CHECKS.length} browser checks\n$`));
  write(folder, 'drawing.svg', NAMES_ON_NAMES);
  edit(folder, 'design.json', (config) => ({ ...config, drawing: 'drawing.svg' }));
  edit(folder, 'text.json', () => ({ sections: [{ id: 'one', title: 'One', picture: {}, body: [] }] }));
  built(folder);
  const bad = run(['check', '--full', folder]);
  assert.equal(bad.status, 1, bad.stdout);
  assert.match(bad.stdout, new RegExp(MESSAGES.overlap));
});

test('no Chrome is found where there is none, and --full then exits 2', async () => {
  assert.equal(findChrome({ CHROME_PATH: '/nowhere/chrome' }, []), null);
  assert.equal(findChrome({ CHROME_PATH: process.execPath }, []), process.execPath);
  await assert.rejects(runCheck(sampleDesign(), { full: true }, () => null), { exitCode: 2 });
  await assert.rejects(withChrome(async () => {}, null), { exitCode: 2 });
});

test('hover: a phrase naming a part an open view leaves out still fails', { skip }, async () => {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => { sections[1].body[0].about = ['workshop']; });
  await failsWith(built(folder), 'hover', /stresses 'workshop'/);
});
