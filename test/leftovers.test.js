// What a removed feature leaves behind: names imported and never used, and comments on what is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ENGINE_ROOT } from '../src/config.js';

const sources = ['src', 'page'].flatMap((folder) => readdirSync(join(ENGINE_ROOT, folder))
  .filter((name) => /\.(js|html)$/.test(name)).map((name) => `${folder}/${name}`));
const read = (path) => readFileSync(join(ENGINE_ROOT, path), 'utf8');

test('every name a source file imports is used in it', () => {
  const unused = sources.flatMap((path) => {
    const text = read(path);
    const rest = text.replace(/^import\s[^;]*;$/gm, '');
    return [...text.matchAll(/^import\s*\{([^}]*)\}/gm)]
      .flatMap(([, names]) => names.split(',').map((name) => name.trim().split(/\s+as\s+/).at(-1)).filter(Boolean))
      .filter((name) => !new RegExp(`(?<![\\w$])${name}(?![\\w$])`).test(rest))
      .map((name) => `${path}: ${name}`);
  });
  assert.deepEqual(unused, []);
});

test('no comment speaks of the path surface or a file that is not there', () => {
  assert.deepEqual(sources.filter((path) => /path surface|sheet\.py/.test(read(path))), []);
});
