import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome } from '../src/browser.js';
import { checkPage } from '../src/full.js';
import { drawnDesign, edit, read, run, wideDrawing } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** A view of the export job, in the same place as every other, with one name in it. */
const view = (name, words) => `<g id="open-${name}" data-part="export-job" data-box="100 100 300 200" style="display:none">`
  + `<text x="130" y="200" font-size="18">${words}</text></g>`;

/** Two views in one place, and the closed name under them. Only the first view is ever opened. */
function twoViews() {
  const svg = wideDrawing().replace('</svg>', () => `${view('inside', 'Daily run')}${view('other', 'Offer picker')}</svg>`);
  const folder = drawnDesign(svg);
  edit(folder, 'text.json', (text) => { text.sections[1].picture = { open: ['inside'] }; });
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return read(folder, 'page.html');
}

test('cut and overlap ignore a name in a view that is not open', { skip }, async () => {
  const found = await checkPage(twoViews(), { windows: [[1440, 900]] });
  for (const { name, failures } of found) assert.deepEqual(failures, [], name);
});
