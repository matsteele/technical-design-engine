import { test } from 'node:test';
import assert from 'node:assert/strict';
import { symlinkSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { edit, read, run, sampleDesign, temporary } from './support.js';

test('help lists the commands', () => {
  const help = run(['help']);
  assert.equal(help.status, 0);
  for (const command of ['init', 'draw', 'build', 'check', 'sheet']) assert.match(help.stdout, new RegExp(`  ${command} `));
});

test('an unknown command or flag exits 2', () => {
  assert.equal(run(['publish', 'x']).status, 2);
  assert.equal(run(['build', '--fast', sampleDesign()]).status, 2);
  assert.equal(run(['check', '--fast', sampleDesign()]).status, 2);
  assert.equal(run(['draw', '--step', 'walls', sampleDesign()]).status, 2);
  assert.equal(run(['build']).status, 2);
});

test('another version of the same format builds, says so once and leaves design.json alone', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, engine: '0.0.9' }));
  const before = read(folder, 'design.json');
  const built = run(['build', folder]);
  assert.equal(built.status, 0);
  assert.equal(built.stderr.match(/names engine 0\.0\.9/g).length, 1);
  assert.equal(read(folder, 'design.json'), before);
  const checked = run(['check', folder]);
  assert.equal(checked.status, 0);
  assert.match(checked.stdout, /warn {4}schema[\s\S]*names engine 0\.0\.9/);
});

test('another format exits 2 with both numbers and the version to use', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, engine: '9.9.9', format: 2 }));
  for (const command of ['build', 'check', 'draw', 'sheet']) {
    const result = run([command, folder]);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /format 2, this engine reads format 1: use engine 9\.9\.9 or upgrade the design/);
  }
});

test('a path that leaves the design folder exits 2', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, text: ['../text.json'] }));
  assert.match(run(['build', folder]).stderr, /leaves the design folder/);
  assert.equal(run(['build', folder]).status, 2);
});

test('a link out of the design folder is not written through', () => {
  const folder = sampleDesign();
  symlinkSync(join(temporary(), 'elsewhere.html'), join(folder, 'page.html'));
  assert.equal(run(['build', folder]).status, 2);
  unlinkSync(join(folder, 'page.html'));
  assert.equal(run(['build', folder]).status, 0);
});

test('draw writes one step of the drawing', () => {
  const folder = sampleDesign();
  assert.equal(run(['draw', '--step', 'boxes', '--flat', folder]).status, 0);
});
