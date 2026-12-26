import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { makeSheet } from '../src/sheet.js';
import { readDrawing } from '../src/svg.js';
import { writeShop } from './shop.js';
import { edit, read, run, sampleDesign, temporary } from './support.js';

const golden = (name) => readFileSync(new URL(`golden/${name}`, import.meta.url), 'utf8');
const drawing = readDrawing(golden('sheet-drawing.svg')); // the drawing the Python warnings were written over

for (const name of ['starter', 'mixed']) {
  test(`prints the same warnings as the Python for the ${name} stops`, () => {
    const { stops } = JSON.parse(golden(`sheet-${name}.json`));
    assert.equal(makeSheet(stops, drawing).text, golden(`sheet-${name}.txt`));
  });
}

test('sheet writes made/sheet.html with a picture for each pictured section', () => {
  const folder = sampleDesign();
  const result = run(['sheet', folder]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^1\. Overview \[overview\]/);
  assert.equal(read(folder, 'made/sheet.html').match(/<svg /g).length, 4);
});

const FRAMED = () => readDrawing('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 400">'
  + ['shop:0', 'till:200', 'books:800'].map((part) => {
    const [id, x] = part.split(':');
    return `<g id="part-${id}" data-box="${x} 100 100 100"><text>${id}</text></g>`;
  }).join('')
  + '<g id="open-inside" data-part="shop" data-box="0 0 100 100"><text>Inside</text></g>'
  + '<g id="open-gates" data-part="till" data-with="books" data-made="gates" data-items="a" data-box="200 0 100 100"></g>'
  + '<g id="open-checks" data-part="shop" data-with="till" data-made="gates" data-items="a" data-box="0 0 100 100"></g>'
  + '</svg>');

const STOP = { view: 'all', lit: [], open: [], names: [] };
const lines = (...stops) => makeSheet(stops.map((stop, i) => ({ ...STOP, id: `s${i}`, title: `Stop ${i}`, ...stop })), FRAMED())
  .text.split('\n').filter((line) => line.includes('warning'));

test('a stop whose view frames what it lights or opens is one move, and a framed part is shown', () => {
  const opened = { open: ['inside'], view: ['shop'] };
  assert.deepEqual(lines({}, opened), []);
  assert.deepEqual(lines(opened, { view: ['till', 'books'], lit: ['till'], names: ['books'] }), []);
  assert.deepEqual(lines(opened, { view: ['till'], lit: ['books'] }),
    ["   warning, two moves: closes 'inside' and the frame moves away from it"]);
  assert.deepEqual(lines({ view: ['shop'] }, { view: ['books'], open: ['inside'] }),
    ["   warning, two moves: opens 'inside' and the frame moves away from it"]);
  assert.deepEqual(lines(opened, { view: ['books'], open: ['gates'] }),
    ["   warning, two moves: opens 'gates' and closes 'inside'"]);
});

test('a stop that opens gates is judged the same whichever gates they are', () => {
  for (const open of [['gates'], ['checks']]) {
    for (const view of [['shop'], ['books']]) assert.deepEqual(lines({ view: ['shop'] }, { view, open }), []);
  }
});

test('in a sheet the words of what a process takes in fade with it, and stay while it is lit', () => {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    sections.push({ id: 'one-part', title: 'One part', picture: { view: ['till', 'fix'], lit: ['till'] }, body: [{ text: 'Paid.' }] },
      { id: 'one-job', title: 'One job', picture: { view: ['till', 'fix'], lit: ['fix'] }, body: [{ text: 'Fixed.' }] });
  });
  edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  assert.equal(run(['sheet', folder]).status, 0);
  const html = read(folder, 'made/sheet.html');
  const words = (title) => {
    const [, cell] = html.split(`${title}</h2>`);
    return /<text[^>]*data-from="fix"[^>]*>/.exec(cell.split('</article>')[0])[0];
  };
  assert.match(words('One part'), /class="[^"]*\brests"/);
  assert.doesNotMatch(words('One job'), /\brests\b/);
  assert.match(html, /\[data-rest=subject\]>text\.rests\{opacity:0\.5\}/);
});
