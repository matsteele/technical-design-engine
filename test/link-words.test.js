// The words of a stack's links stand clear of its sheets and their names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stackPictures } from '../src/drawn-stack.js';
import { TURNED } from '../src/kit.js';
import { meets, width } from '../src/lines.js';
import { allMarks } from '../src/marks.js';
import { QUIET_SIZE } from '../src/opened.js';

const BOX = { x0: 0, x1: 120, y0: 0, y1: 90, z0: 32, z1: 82, shape: 'box' };
const items = ['bookings', 'parts', 'tools', 'stock'].map((id) => ({ id, name: id }));
const view = (links) => ({ id: 'shop', of: 'bench', form: 'layers', items, links });
const open = (links) => stackPictures(view(links), BOX, [], { marks: allMarks({}), project: TURNED.project }).open.svg;

const pointsOf = (text) => text.split(' ').map((pair) => pair.split(',').map(Number));
const faces = (svg) => [...svg.matchAll(/<polygon class="(?:front|top|side)[^"]*" points="([^"]+)"/g)].map((m) => pointsOf(m[1]));
function wordBox(svg, name) {
  const [, x, y] = new RegExp(`<text class="mid dim" x="([^"]+)" y="([^"]+)">${name}</text>`).exec(svg).map(Number);
  const half = width(name, QUIET_SIZE, false) / 2;
  return [[x - half, y - 7], [x + half, y - 7], [x + half, y + 7], [x - half, y + 7]];
}
const liesOn = (svg, name) => faces(svg).filter((face) => meets(wordBox(svg, name), face)).length;

test('the name of a pin stands clear of the sheet over the ones it goes through', () => {
  assert.equal(liesOn(open([{ through: ['parts', 'tools'], name: 'Booked for a week' }]), 'Booked for a week'), 0);
});

test('the name of a row of dots stands clear of the sheet under the case', () => {
  const link = { around: ['bookings', 'parts'], name: 'Box', row: { name: 'Visits of the month', count: 4 } };
  assert.equal(liesOn(open([link]), 'Visits of the month'), 0);
});
