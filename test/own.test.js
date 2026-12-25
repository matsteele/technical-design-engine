import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { edit, read, run, sampleDesign, write } from './support.js';

function designed(modules) {
  const folder = sampleDesign();
  mkdirSync(join(folder, 'checks'));
  for (const [name, source] of Object.entries(modules)) write(folder, `checks/${name}`, source);
  edit(folder, 'design.json', (config) => ({ ...config, checks: Object.keys(modules).map((name) => `checks/${name}`) }));
  assert.equal(run(['build', folder]).status, 0);
  return folder;
}
const results = (folder) => JSON.parse(read(folder, 'made/checks.json')).results;
const returning = (body) => `export default async (given) => ${body};\n`;

test('a module is given the folder, the design and the page, and an empty list passes', () => {
  const folder = designed({ 'all.js': `export default async ({ folder, design, page }) => (
    folder && design.config.title && design.files.length && page.refs.sections.length && page.html.startsWith('<!doctype')
      ? [] : [{ where: 'given', says: 'something is missing' }]);\n` });
  const result = run(['check', folder]);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /pass {4}checks\/all\.js\n/);
});

test('a finding fails the check, after the engine\'s own', () => {
  const folder = designed({ 'owner.js': returning("[{ where: 'overview', says: 'no owner is named' }]") });
  const result = run(['check', folder]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /fail {4}checks\/owner\.js\n {10}overview: no owner is named/);
  assert.equal(results(folder).at(-1).name, 'checks/owner.js');
});

const BROKEN = {
  'throws.js': ["export default () => { throw new Error('planted'); };\n", /throws\.js: planted/],
  'nothing.js': [returning('undefined'), /nothing\.js: returned no list/],
  'object.js': [returning('({})'), /object\.js: returned no list/],
  'shape.js': [returning("['a string']"), /shape\.js: returned a finding without/],
  'named.js': ['export const check = () => [];\n', /named\.js: has no default export/],
  'syntax.js': ['export default (\n', /syntax\.js: /],
};

test('a module that throws or returns anything but a list fails, named', () => {
  const folder = designed(Object.fromEntries(Object.entries(BROKEN).map(([name, [source]]) => [name, source])));
  const result = run(['check', folder]);
  assert.equal(result.status, 1);
  for (const [, pattern] of Object.values(BROKEN)) assert.match(result.stdout, pattern);
});

test('a module that is not there fails, and one outside the folder is a wrong call', () => {
  const folder = designed({});
  edit(folder, 'design.json', (config) => ({ ...config, checks: ['checks/gone.js'] }));
  assert.match(run(['check', folder]).stdout, /gone\.js: not in the design folder/);
  edit(folder, 'design.json', (config) => ({ ...config, checks: ['../out.js'] }));
  assert.equal(run(['check', folder]).status, 2);
});

test('build never runs them', () => {
  const folder = designed({ 'mark.js': "import { writeFileSync } from 'node:fs';\n"
    + "writeFileSync(new URL('ran', import.meta.url), '');\nexport default () => [];\n" });
  assert.ok(!existsSync(join(folder, 'checks', 'ran')));
  run(['check', folder]);
  assert.ok(existsSync(join(folder, 'checks', 'ran')));
});
