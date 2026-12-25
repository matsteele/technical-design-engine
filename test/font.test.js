// A font of the design's own: embedded in the page, held to its folder and size, and its wider names found.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findChrome } from '../src/browser.js';
import { checkPage } from '../src/full.js';
import { edit, read, run, sampleDesign } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The sample with fonts/a.woff2 and b.woff2 of these sizes: the signature and nothing a browser can draw with. */
function withFont(font, { size = 1000 } = {}) {
  const folder = sampleDesign();
  mkdirSync(join(folder, 'fonts'));
  for (const name of ['a', 'b']) {
    writeFileSync(join(folder, 'fonts', `${name}.woff2`), Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(size)]));
  }
  edit(folder, 'design.json', (config) => ({ ...config, font }));
  return folder;
}
const face = { file: 'fonts/a.woff2', name: 'House Sans', weight: '400 700' };

test('the font is embedded, named for the page and the drawing, and the policy allows it', () => {
  const folder = withFont([face, { file: 'fonts/b.woff2', name: 'House Sans' }]);
  const built = run(['build', folder]);
  assert.equal(built.status, 0, built.stderr);
  const page = read(folder, 'page.html');
  assert.equal(page.match(/@font-face\{font-family:"House Sans";src:url\(data:font\/woff2;base64,/g).length, 2);
  assert.match(page, /font-weight:400 700;/);
  assert.match(page, /svg\.drawing,:is\(#stage,\.still,\.zoomed\) > svg\{font-family:"House Sans",Helvetica/);
  assert.match(page, /font-src data:;/);
});

test('a page without a font allows none', () => {
  const folder = sampleDesign();
  run(['build', folder]);
  assert.doesNotMatch(read(folder, 'page.html'), /font-src|@font-face|<meta name="design-font"/);
});

test('a font that is missing, outside, not WOFF2, too large or badly written is a clear fault', () => {
  const faults = [
    [withFont({ ...face, file: 'fonts/none.woff2' }), 1, /no fonts\/none\.woff2 in the design folder/],
    [withFont({ ...face, file: '../a.woff2' }), 2, /leaves the design folder/],
    [withFont({ ...face, file: 'text.json' }), 1, /'font' must be/],
    [withFont({ ...face, name: 'x";}' }), 1, /'font' must be/],
    [withFont([]), 1, /'font' must be/],
    [withFont([face, { ...face, file: 'fonts/b.woff2' }], { size: 210 * 1024 }), 1, /the files are 421 KB, more than 400 KB/],
  ];
  const notWoff = withFont(face);
  writeFileSync(join(notWoff, 'fonts', 'a.woff2'), 'OTTO then more');
  faults.push([notWoff, 1, /fonts\/a\.woff2 is not a WOFF2 font/]);
  for (const [folder, status, message] of faults) {
    const built = run(['build', folder]);
    assert.equal(built.status, status, built.stderr);
    assert.match(built.stderr, message);
  }
});

test('a name the font makes wider than its part fails the check for names', { skip }, async () => {
  const folder = withFont(face);
  run(['build', folder]);
  // Stands in for a wide font: the spacing holds only for names still drawn in the design's font.
  const wide = '<style>.drawing text:not([style*="font-family"]){letter-spacing:14px}</style></head>';
  const failures = async (html) => (await checkPage(html, { windows: [[1440, 900]] }))
    .find((result) => result.name === 'names').failures.join('\n');
  const page = read(folder, 'page.html');
  assert.doesNotMatch(await failures(page), /wider than its part/);
  assert.match(await failures(page.replace('</head>', () => wide)), /wider than its part.*"Export job"/);
});
