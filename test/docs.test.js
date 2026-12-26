// What the README, the changelog and the skill say, held to what the engine does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TURNED_FILLS } from '../src/look.js';
import { SHEET_FILLS } from '../src/opened.js';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE_ROOT } from '../src/config.js';
import { PLACES } from '../src/load.js';
import { LIMITS } from '../src/viewcheck.js';

const doc = (path) => readFileSync(join(ENGINE_ROOT, path), 'utf8');

test("the README's glossary example is a term of its own report export", () => {
  assert.match(doc('README.md'), /\*\*`glossary\.json`\*\*[^\n]*\n\n {4}\{"CSV": "comma-separated values"\}\n/);
});

test('where the words of the placed layout work is said in the README, the skill and the changelog', () => {
  for (const path of ['README.md', 'skills/technical-design/references/drawing.md', 'CHANGELOG.md']) {
    assert.match(doc(path).replace(/\s+/g, ' '), /entry` or `(place: )?bench` part or a `layout\.level`/, path);
  }
});

const release06 = () => /## 0\.6\.0\n([\s\S]*?)\n## \d/.exec(doc('CHANGELOG.md'))?.[1] ?? '';

test('the changelog of 0.6.0 promises only what it has, what to do to move up first', () => {
  const said = release06();
  assert.doesNotMatch(said, /"checks"|still being built|accepted beside/);
  const first = said.slice(0, said.indexOf('\nNew:')).replace(/\s+/g, ' ');
  for (const word of ['"layers"', 'theme.css', 'drawing.svg', '`shut`', 'banned phrase']) assert.ok(first.includes(word), word);
});

const skill = (name) => doc(`skills/technical-design/references/${name}`);

test('nothing the engine draws is said to be undrawn, and the sheets of an item are counted as the code does', () => {
  for (const text of [doc('README.md'), skill('drawing.md')]) {
    assert.doesNotMatch(/\*\*Not drawn[\s\S]*?\n\n/.exec(text)[0], /cloud|store|screen|gate|mark on a flow|leaves a step/);
  }
  assert.ok(doc('README.md').includes(`\`inside\` on ${LIMITS.insides} lit items, ${LIMITS.sheets} sheets each`));
});

test('both blocks of house.md are said to work only in the repository', () => {
  const bullets = skill('house.md').split('\n- ').filter((part) => /^\*\*(Guards|Decimals)\.\*\*/.test(part));
  assert.equal(bullets.length, 2);
  bullets.forEach((bullet) => assert.match(bullet.replace(/\s+/g, ' '), /(never from your own file|the same `house\.md`)/));
});

test("the library says which of the engine's words draws each of its parts", () => {
  const library = skill('visual-library.md');
  const entry = (name) => library.split(`### \`${name}\``)[1].split('\n### ')[0];
  const words = {
    store: '"shape": "cylinder"', 'external-system': '"shape": "cloud"', 'team-table': '"shape": "team"',
    judge: '"shape": "judge"', gate: '"form": "gates"',
  };
  for (const [name, word] of Object.entries(words)) assert.ok(entry(name).includes(`**Drawn:**`) && entry(name).includes(word), name);
  for (const place of PLACES) assert.ok(library.split('\n').find((line) => line.startsWith('| A part with a place |')).includes(`\`${place}\``), place);
});

test('the rules about the drawing do not contradict what it does', () => {
  assert.doesNotMatch(skill('drawing.md').replace(/\s+/g, ' '), /Nothing is faded|accent is what passes/);
});

test('the skill gives one rule for a publish, and each of its rules once', () => {
  const main = doc('skills/technical-design/SKILL.md').replace(/\s+/g, ' ');
  assert.match(main, /Every publish runs `check --publish` .*about ten seconds/);
  assert.match(main, /Where Chrome is missing, run `check` alone.*not checked in a browser/);
  assert.doesNotMatch(main, /Every publish runs `check` and/);
  assert.doesNotMatch(skill('review.md'), /`check` passes, and its warnings/);
  assert.equal(main.match(/[Aa]sk once, with a recommendation/g).length, 1);
});

// Set by the page's script and layout as it runs, or, for --accent, taken from --link so that a design sets one colour
// and not two: no theme's to give.
const PAGES_OWN = ['--accent', '--above', '--bar', '--gut', '--read-at', '--split', '--stage-high', '--strip', '--under', '--up'];

test('the list of a complete theme.css is what the code reads', () => {
  const code = ['src', 'page', 'addons'].flatMap((folder) => readdirSync(new URL(`../${folder}`, import.meta.url))
    .map((name) => readFileSync(new URL(`../${folder}/${name}`, import.meta.url), 'utf8')));
  const read = new Set([...code.flatMap((source) => [...source.matchAll(/var\((--[a-z][a-z-]*)/g)].map((found) => found[1])),
    ...Object.keys(TURNED_FILLS), ...Object.keys(SHEET_FILLS), '--state']);
  for (const name of PAGES_OWN) read.delete(name);
  const [, listed] = /```theme\n([\s\S]*?)```/.exec(doc('README.md'));
  assert.deepEqual(listed.match(/--[a-z-]+/g).sort(), [...read].sort());
});

test("the README gives the text's width of a wide window and of a narrower one, as the page's style has them", () => {
  const readme = doc('README.md').replace(/\s+/g, ' ');
  const shell = doc('page/shell.html');
  for (const style of ['clamp(340px,var(--split,37vw),760px)', 'clamp(280px,var(--split,calc(45.45vw - 44px)),760px)']) {
    assert.ok(shell.includes(style), style);
  }
  assert.match(readme, /37% of the width, between 340 and 760 px; in a window from 768 to 1099 px [^.]*\.45% less 44 px\), at least 280 px/);
});

test('the Unreleased changes start with what a design may have to change', () => {
  const [, section] = doc('CHANGELOG.md').split(/^## /m);
  if (!section.startsWith('Unreleased')) return;
  assert.match(section, /^Unreleased\n\nBuild again\. Most designs need no change\. Look at these:\n\n- /);
});
