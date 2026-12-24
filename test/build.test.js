import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { edit, read, run, sampleDesign, write } from './support.js';

const built = (folder) => {
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return read(folder, 'page.html');
};
const fails = (folder, cause) => {
  const result = run(['build', folder]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, cause);
};

test('builds the sample to the same bytes twice', () => {
  const folder = sampleDesign();
  const page = built(folder);
  assert.equal(built(folder), page);
  assert.ok(existsSync(join(folder, 'made/drawing.svg')));
  assert.ok(!page.includes(folder));
});

test('the policy holds the hash of the one script', () => {
  const page = built(sampleDesign());
  const scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.ok(page.includes(`script-src 'sha256-${createHash('sha256').update(scripts[0][1]).digest('base64')}'`));
});

test('a theme with the same names in both rules is put in', () => {
  const folder = sampleDesign();
  write(folder, 'theme.css', ':root{--lit:#123456}\n@media (prefers-color-scheme:dark){:root{--lit:#654321}}\n');
  assert.ok(built(folder).includes('--lit:#123456'));
});

test('a theme that sets a name in one rule only fails', () => {
  const folder = sampleDesign();
  write(folder, 'theme.css', ':root{--lit:red;--ink:black}@media (prefers-color-scheme:dark){:root{--lit:red}}');
  fails(folder, /set in one rule only: --ink/);
  write(folder, 'theme.css', ':root{--lit:red}body{color:red}');
  fails(folder, /expected :root/);
});

test('a missing file stops the build', () => {
  const folder = sampleDesign();
  unlinkSync(join(folder, 'text.json'));
  fails(folder, /no text\.json/);
});

test('a part or view the drawing lacks stops the build', () => {
  const folder = sampleDesign();
  edit(folder, 'text.json', (text) => { text.sections[1].picture = { lit: ['nothing'], open: ['nowhere'] }; });
  fails(folder, /'nothing' is not in the drawing[\s\S]*no view 'nowhere'/);
});

test('a link to a section that is not there stops the build', () => {
  const folder = sampleDesign();
  edit(folder, 'text.json', (text) => { text.sections[2].body.push({ para: 'See [this](#gone).' }); });
  fails(folder, /no section or point '#gone'/);
});

test('a state key that is not in states.json stops the build', () => {
  const folder = sampleDesign();
  edit(folder, 'text.json', (text) => { text.sections[2].body.push({ para: '[[It|DEMO-9]] is built.' }); });
  fails(folder, /'DEMO-9' is not in states\.json/);
});
