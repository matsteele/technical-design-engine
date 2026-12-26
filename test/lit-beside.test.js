// People, ways in and outside systems a stop lights take the subject's colour on every face, not only their tops.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { turnedStyle } from '../src/look.js';
import { SHAPE_STYLE } from '../src/shapes.js';

const rules = `${turnedStyle()}\n${SHAPE_STYLE}`;
const rule = (selector) => [...rules.matchAll(/([^{}\n]+)\{([^{}]*)\}/g)]
  .filter(([, list]) => list.split(',').some((each) => each.trim() === selector)).map(([, , body]) => body).join(';');

test('lit, they have the rest tints on their faces and figures, the mark colour round them and ink names', () => {
  for (const place of ['front', 'entry', 'behind']) {
    const part = `.drawing.perspective [data-place=${place}].lit`;
    for (const face of ['top', 'front']) assert.match(rule(`${part} .${face}`), /fill:var\(--rest-top,/);
    assert.match(rule(`${part} .side`), /fill:var\(--rest-side,/);
    assert.match(rule(`${part} .figure`), /fill:var\(--rest-side,/);
    assert.match(rule(`${part}>polygon`), /stroke:var\(--mark,/);
    assert.match(rule(`${part}>.figure`), /stroke:var\(--mark,/);
    assert.match(rule(`${part} .name text`), /fill:var\(--ink,/);
    assert.match(rule(`${part} .round polygon.rim`), /stroke:var\(--mark,/);
  }
});

test('not lit, they are as before', () => {
  assert.doesNotMatch(rule('.drawing.perspective [data-place=behind]>polygon'), /--mark/);
  assert.match(rule('.drawing.perspective [data-place] .figure'), /--context-side/);
});
