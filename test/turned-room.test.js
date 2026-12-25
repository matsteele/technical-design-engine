// The turning view's room: names that read in the whole closed picture, a floor close round what stands on it,
// words by their lines, and outside systems standing back.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENES, anchorsOf, draw } from './turned.js';
import { width } from '../src/lines.js';

const STILL = [1200, 720]; // a still's column at 1440, and the most height it takes
const LEAST_NAME = 9; // px

test('a row of up to six parts keeps every name at 9 px or more in the whole closed picture', () => {
  for (const name of ['sample', 'row2', 'row6']) {
    const { svg } = draw(name, 1);
    const [, , w, h] = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number);
    const fit = Math.min(1, STILL[0] / w, STILL[1] / h);
    const sizes = [...svg.matchAll(/<g class="name" transform="matrix\([\d.-]+,[\d.-]+,0(?:\.0+)?,([\d.-]+),/g)]
      .map(([, scale]) => Number(scale) * 16 * fit);
    assert.ok(Math.min(...sizes) >= LEAST_NAME, `${name}: ${Math.min(...sizes).toFixed(1)} px`);
  }
});

test('a verb stands within 12 of the line it names, closed and settled', () => {
  for (const name of Object.keys(SCENES)) {
    const verbs = new Set(SCENES[name].flows.map((flow) => flow.verb).filter(Boolean));
    for (const s of [1, 0]) {
      for (const word of anchorsOf(draw(name, s).svg).filter((found) => verbs.has(found.text))) {
        const half = width(word.text, 13, false) / 2;
        const points = word.path.slice(1).flatMap((b, i) => Array.from({ length: 41 }, (_, n) => (
          [0, 1].map((k) => word.path[i][k] + ((b[k] - word.path[i][k]) * n) / 40))));
        const off = Math.min(...points.map(([x, y]) => Math.hypot(
          Math.max(word.x - half - x, 0, x - word.x - half), Math.max(word.y - 6 - y, 0, y - word.y - 6))));
        assert.ok(off <= 12, `${name} at ${s}: '${word.text}' is ${off.toFixed(1)} off its line`);
      }
    }
  }
});

test('outside systems are drawn fainter, lit or not', () => {
  const { svg } = draw('one', 1);
  assert.match(svg, /\[data-place=behind\][^{]*\{stroke:var\(--quiet/);
  assert.match(svg, /\[data-place=behind\] \.name text\{fill:var\(--quiet/);
});
