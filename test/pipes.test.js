// Flows as pipes: joined to a part at both ends, one element structure at both strengths, lit and not started.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { elements, parse } from '../src/svg.js';
import { SCENES, draw, pairs } from './turned.js';

const classes = (node) => (node.attrs.get('class') ?? '').split(' ');

/** Each part's faces, without a person's figure, and each pipe's collars, names and group classes. */
function read(svg) {
  const parts = new Map();
  const pipes = [];
  for (const node of elements(parse(svg.trim()))) {
    const id = node.attrs.get('id');
    const inner = [...elements(node)];
    if (id?.startsWith('part-')) {
      parts.set(id.slice(5), inner.filter((child) => child.name === 'polygon').map((child) => pairs(child.attrs.get('points'))));
    } else if (node.name === 'g' && node.attrs.has('data-from') && inner.some((child) => classes(child).includes('way'))) {
      const collars = inner.filter((child) => classes(child).includes('collar')).map((child) => pairs(child.attrs.get('points')));
      pipes.push({ from: node.attrs.get('data-from'), to: node.attrs.get('data-to'), classes: classes(node), collars });
    }
  }
  return { parts, pipes };
}

function off([x, y], [ax, ay], [bx, by]) {
  const long = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = long ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
  return Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y);
}

/** How far the middle of a collar's flush side is from the nearest edge of a part's faces. */
function gapOf(collar, faces) {
  const middle = [0, 1].map((k) => (collar[0][k] + collar[3][k]) / 2);
  return Math.min(...faces.flatMap((face) => face.map((p, i) => off(middle, p, face[(i + 1) % face.length]))));
}

for (const name of Object.keys(SCENES)) {
  test(`every pipe's collars lie on its two parts, closed and settled: ${name}`, () => {
    for (const s of [1, 0]) {
      const { parts, pipes } = read(draw(name, s).svg);
      assert.ok(pipes.length);
      // One collar on each of the two parts: a leg's path may run either way.
      const loose = pipes.flatMap(({ from, to, collars }) => {
        const far = (order) => Math.max(...[from, to].map((id, i) => gapOf(collars[order[i]], parts.get(id))));
        const best = Math.min(far([0, 1]), far([1, 0]));
        return best > 1.5 ? [`${from} to ${to}: ${best.toFixed(1)}`] : [];
      });
      assert.deepEqual(loose, [], `strength ${s}`);
    }
  });
}

test('a pipe that ends on a part not started yet is dashed', () => {
  const { pipes } = read(draw('one').svg);
  const scene = SCENES.one;
  const unbuilt = new Set(scene.parts.filter((part) => part.state === 'not-started').map((part) => part.id));
  for (const { from, to, classes: found } of pipes) {
    if (found.includes('leg')) continue;
    assert.equal(found.includes('unbuilt'), unbuilt.has(from) || unbuilt.has(to), `${from} to ${to}`);
  }
});

test('pipes into one part keep a gap between them', () => {
  for (const name of Object.keys(SCENES)) {
    for (const s of [1, 0]) {
      const ends = read(draw(name, s).svg).pipes.filter((pipe) => !pipe.classes.includes('leg')).flatMap(({ from, to, collars }) => (
        [from, to].map((part, i) => ({ part, line: `${from} to ${to}`, at: [0, 1].map((k) => (collars[i][0][k] + collars[i][3][k]) / 2) }))));
      const close = ends.flatMap((a, i) => ends.slice(i + 1)
        .filter((b) => a.part === b.part && a.line !== b.line && Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1]) < 12)
        .map((b) => `${a.part}: ${a.line} and ${b.line}`));
      assert.deepEqual(close, [], `${name} at ${s}`);
    }
  }
});
