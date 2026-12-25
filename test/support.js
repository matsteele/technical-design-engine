// Helpers for the tests: a copy of the sample design in a temporary folder, and a run of the command.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { ENGINE_ROOT, FORMAT, VERSION } from '../src/config.js';

export const ENTRY = join(ENGINE_ROOT, 'technical-design-engine.js');

export const temporary = () => mkdtempSync(join(tmpdir(), 'technical-design-engine-'));

export function sampleDesign() {
  const folder = temporary();
  cpSync(join(ENGINE_ROOT, 'sample'), folder, { recursive: true });
  edit(folder, 'design.json', (config) => ({ engine: VERSION, format: FORMAT, ...config }));
  return folder;
}

export const read = (folder, name) => readFileSync(join(folder, name), 'utf8');
export const write = (folder, name, content) => writeFileSync(join(folder, name), content);

export function edit(folder, name, change) {
  const data = JSON.parse(read(folder, name));
  write(folder, name, JSON.stringify(change(data) ?? data, null, 2));
}

export function run(args, options = {}) {
  return spawnSync(process.execPath, [options.entry ?? ENTRY, ...args], { encoding: 'utf8', ...options });
}

/** Wait until `expression` is true in the page, up to a limit: a busy machine takes its time. */
export async function until(page, expression, limit = 10_000) {
  const end = Date.now() + limit;
  while (!(await page.evaluate(expression))) {
    assert.ok(Date.now() < end, `not true within ${limit} ms: ${expression}`);
    await page.evaluate('new Promise((done) => setTimeout(done, 50))');
  }
}

/** Assert what `expression` gives in the page, waiting up to a limit for it to give that. */
export async function gives(page, expression, expected, message, limit = 10_000) {
  const end = Date.now() + limit;
  let seen = await page.evaluate(expression);
  while (!isDeepStrictEqual(seen, expected) && Date.now() < end) {
    await page.evaluate('new Promise((done) => setTimeout(done, 50))');
    seen = await page.evaluate(expression);
  }
  assert.deepEqual(seen, expected, message);
}

/** Wait until the page has run its script and then neither scrolled nor changed its address for half a second. */
export const rested = (page) => until(page, `new Promise((done) => {
  const now = () => [document.documentElement.dataset.ready, scrollY, location.hash].join();
  const was = now();
  setTimeout(() => done(document.documentElement.dataset.ready !== undefined && now() === was), 500);
})`);

/** A drawing far wider than a phone, its two names `size` units high. */
export function wideDrawing(size = 18) {
  const part = (id, x, name) => `<g id="part-${id}" data-box="${x} 100 300 200">`
    + `<polygon points="${x},100 ${x + 300},100 ${x + 300},300 ${x},300" fill="none" stroke="#000"/>`
    + `<text x="${x + 30}" y="200" font-size="${size}">${name}</text></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 500">${part('export-job', 100, 'Export job')}`
    + `${part('files', 1200, 'File storage')}</svg>`;
}

/** The sample design with its drawing replaced, one stop lighting each part. */
export function drawnDesign(svg) {
  const folder = sampleDesign();
  write(folder, 'drawing.svg', svg);
  edit(folder, 'design.json', (config) => ({ ...config, drawing: 'drawing.svg' }));
  write(folder, 'text.json', JSON.stringify({ sections: [
    { id: 'first', title: 'First', picture: { lit: ['export-job'] }, body: [{ para: 'One.' }] },
    { id: 'second', title: 'Second', picture: { lit: ['files'] }, body: [{ para: 'Two.' }] },
  ] }));
  return folder;
}

/** The page with one piece replaced. A changed script gets the hash the content policy asks for. */
export function mutate(page, from, to) {
  assert.ok(page.includes(from), `the page does not hold ${from}`);
  const changed = page.replace(from, () => to);
  const script = /<script>([\s\S]*?)<\/script>/.exec(changed)[1];
  const hash = createHash('sha256').update(script).digest('base64');
  return changed.replace(/script-src 'sha256-[^']+'/, `script-src 'sha256-${hash}'`);
}
