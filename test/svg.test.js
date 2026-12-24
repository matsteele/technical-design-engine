import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { readDrawing } from '../src/svg.js';

const golden = new URL('golden/', import.meta.url);
const drawing = (inside, root = 'viewBox="0 0 10 10"') => `<svg ${root}>${inside}</svg>`;
const PART = '<g id="part-a" data-box="0 0 5 5"><rect width="1" height="1"/></g>';

test('reads every golden drawing', () => {
  for (const name of readdirSync(golden).filter((n) => n.endsWith('.svg'))) {
    assert.ok(readDrawing(readFileSync(new URL(name, golden), 'utf8')).parts.size > 0, name);
  }
});

test('adds the class and completes a view', () => {
  const read = readDrawing(drawing(`${PART}<g id="open-a"></g>`));
  assert.match(read.svg, /class="drawing"/);
  assert.match(read.svg, /id="open-a" data-part="a" data-box="0 0 5 5"/);
  assert.equal(read.views.get('a').empty, true);
});

const REFUSED = [
  ['<script>x()</script>', /element <script>/],
  ['<rect onclick="x()"/>', /attribute 'onclick'/],
  ['<!-- note -->', /comment/],
  ['<style>@import "a.css";</style>', /@import/],
  ['<style>.a{fill:url(a.png)}</style>', /url\(/],
  ['<rect fill="url(a.png)"/>', /url\(/],
  ['<rect id="x"/><rect id="x"/>', /duplicate id 'x'/],
  ['<rect id="drawer"/>', /used by the page itself/],
  ['<a href="#b"></a>', /element <a>/],
  ['<use href="other.svg#a"/>', /href must be/],
  ['<title><rect/></title>', /text only/],
  ['<text>&nbsp;</text>', /five standard entities/],
  ['<rect width=1/>', /quoted/],
  ['<?xml-stylesheet href="a"?>', /processing instruction/],
  ['<rect>', /does not close|not closed/],
];

for (const [inside, cause] of REFUSED) {
  test(`refuses ${inside}`, () => assert.throws(() => readDrawing(drawing(PART + inside)), cause));
}

test('refuses a drawing with no part or no viewBox', () => {
  assert.throws(() => readDrawing(drawing('<rect/>')), /no part- group/);
  assert.throws(() => readDrawing(drawing(PART, 'width="1"')), /viewBox/);
});
