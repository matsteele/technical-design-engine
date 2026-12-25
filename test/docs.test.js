// What the README, the changelog and the skill say, held to what the engine does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE_ROOT } from '../src/config.js';

const doc = (path) => readFileSync(join(ENGINE_ROOT, path), 'utf8');

test("the README's glossary example is a term of its own report export", () => {
  assert.match(doc('README.md'), /\*\*`glossary\.json`\*\*[^\n]*\n\n {4}\{"CSV": "comma-separated values"\}\n/);
});

test('where the words of the placed layout work is said in the README, the skill and the changelog', () => {
  for (const path of ['README.md', 'skills/technical-design/references/drawing.md', 'CHANGELOG.md']) {
    assert.match(doc(path).replace(/\s+/g, ' '), /entry` or `(place: )?bench` part or a `layout\.level`/, path);
  }
});

const unreleased = () => /## Unreleased\n([\s\S]*?)\n## \d/.exec(doc('CHANGELOG.md'))?.[1] ?? '';

test('the changelog promises only what the release has, what to do to move up first', () => {
  const said = unreleased();
  assert.doesNotMatch(said, /"checks"|still being built|accepted beside/);
  const first = said.slice(0, said.indexOf('\nNew:')).replace(/\s+/g, ' ');
  for (const word of ['"layers"', 'theme.css', 'drawing.svg', '`shut`', 'banned phrase']) assert.ok(first.includes(word), word);
});
