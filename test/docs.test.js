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
