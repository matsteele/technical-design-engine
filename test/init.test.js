import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE_ROOT, FORMAT, VERSION } from '../src/config.js';
import { cleanProblems } from '../tools/clean-check.js';
import { read, run, temporary } from './support.js';

function repository(ignore) {
  const root = temporary();
  execFileSync('git', ['init', '-q', root]);
  if (ignore) writeFileSync(join(root, '.gitignore'), ignore);
  return root;
}

test('init writes the design and the README, no engine, and the design builds', () => {
  const root = repository();
  const design = join(root, '.designs', 'report-export');
  assert.equal(run(['init', design]).status, 0);
  const config = JSON.parse(read(design, 'design.json'));
  assert.deepEqual([config.engine, config.format, config.look], [VERSION, FORMAT, 'perspective']);
  assert.match(read(join(root, '.designs'), 'README.md'), /<engine>\/technical-design-engine\.js build/);
  assert.deepEqual(readdirSync(join(root, '.designs')).sort(), ['README.md', 'report-export']);
  const built = run(['build', design]);
  assert.equal(built.status, 0, built.stderr);
  assert.equal(run(['init', design]).status, 2);
});

test('init exits 2 and writes nothing when git would ignore a file', () => {
  const root = repository('text.json\n');
  const result = run(['init', join(root, '.designs', 'r')]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /git ignores/);
  assert.ok(!existsSync(join(root, '.designs')));
});

test('the plugin and the package carry one version, and it is a released one', () => {
  const plugin = JSON.parse(read(join(ENGINE_ROOT, '.claude-plugin'), 'plugin.json'));
  assert.equal(plugin.version, VERSION);
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
  const market = JSON.parse(read(join(ENGINE_ROOT, '.claude-plugin'), 'marketplace.json'));
  assert.deepEqual(market.plugins.map(({ name, source }) => [name, source]), [[plugin.name, './']]);
});

test('the command the skill gives is the engine, and every file the skill names is there', () => {
  const folder = join(ENGINE_ROOT, 'skills', 'technical-design');
  const skill = read(folder, 'SKILL.md');
  const [, entry] = /node "\$\{CLAUDE_PLUGIN_ROOT\}\/([^"]+)"/.exec(skill);
  assert.ok(existsSync(join(ENGINE_ROOT, entry)));
  assert.match(skill, new RegExp(`version ${VERSION.replaceAll('.', '\\.')}`));
  for (const [, name] of skill.matchAll(/`((?:references|assets)\/[\w-]+\.md)`/g)) assert.ok(existsSync(join(folder, name)), name);
});

test('the clean check passes on the package and fails on a planted address', () => {
  assert.deepEqual(cleanProblems(), []);
  const copy = temporary();
  cpSync(join(ENGINE_ROOT, 'sample'), join(copy, 'sample'), { recursive: true });
  writeFileSync(join(copy, 'note.md'), `someone${'@'}mail.example\n`);
  assert.deepEqual(cleanProblems(copy), [`note.md: an email address (someone${'@'}mail.example)`]);
});
