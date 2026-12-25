// The turning view's lines: every end on its box, closed and settled, at one share of the edge where it is hidden.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meets } from '../src/lines.js';
import { SCENES, draw, lineEnds, readBack, struckNames } from './turned.js';

const CLEAR = 4.5; // a line stops 3 units behind what hides it

for (const name of Object.keys(SCENES)) {
  test(`every line's ends lie on their boxes, and no line runs through a name: ${name}`, () => {
    for (const s of [1, 0]) {
      const found = readBack(draw(name, s).svg);
      const ends = lineEnds(found);
      assert.ok(ends.length);
      assert.deepEqual(ends.filter((end) => end.off > CLEAR).map((end) => `${end.line} at ${end.part}: ${end.off.toFixed(1)}`), [], `strength ${s}`);
      assert.deepEqual(struckNames(found), [], `strength ${s}`);
      assert.deepEqual(draw(name, s).warnings.filter((warning) => warning.includes('no room for a line')), []);
    }
  });
}

test('both views draw the same elements in the same order, so that one can become the other', () => {
  for (const name of Object.keys(SCENES)) {
    const tags = (s) => [...draw(name, s).svg.matchAll(/<(\w+)[^>]*?(?: class="([^"]*)")?/g)].map(([, tag, kind]) => `${tag} ${kind}`);
    assert.deepEqual(tags(0), tags(1), name);
  }
});

test('a line along the row starts clear of the side of the box it leaves', () => {
  for (const name of ['row6', 'row8', 'skip', 'opened']) {
    for (const s of [1, 0]) {
      const { paths, solids } = readBack(draw(name, s).svg);
      const rows = paths.filter((path) => path.points.length === 2 && solids.some((solid) => path.id.startsWith(`${solid.id} `)
        && ['built', 'own'].includes(solid.place)));
      for (const line of rows) {
        const [from] = line.id.split(' ');
        const [a, b] = line.points;
        const sampled = Array.from({ length: 19 }, (_, i) => [0, 1].map((k) => a[k] + ((b[k] - a[k]) * (i + 1)) / 20));
        const inside = sampled.filter(([x, y]) => solids.filter((solid) => solid.id === from)
          .some((solid) => meets([[x - 0.5, y - 0.5], [x + 0.5, y - 0.5], [x, y + 0.5]], solid.points)));
        assert.deepEqual(inside, [], `${name}: ${line.id} at ${s}`);
      }
    }
  }
});

test('a hidden end keeps its share of the edge as the view settles, however far out its part stands', () => {
  for (const name of Object.keys(SCENES)) {
    const [closed, settled] = [1, 0].map((s) => {
      const found = readBack(draw(name, s).svg);
      // Of a line on the floor one end is cut behind a box: the row part's for an outside system, else the person's.
      const lying = new Set([...draw(name, s).svg.matchAll(/class="line on-floor" data-from="([^"]*)" data-to="([^"]*)"/g)]
        .map(([, from, to]) => `${from} ${to}`));
      const place = new Map(found.solids.map((solid) => [solid.id, solid.place]));
      return lineEnds(found).filter((end) => {
        if (!lying.has(end.line)) return false;
        const outside = end.line.split(' ').some((id) => place.get(id) === 'behind');
        return outside ? ['built', 'own'].includes(place.get(end.part)) : place.get(end.part) === 'front';
      });
    });
    closed.forEach((end, i) => assert.ok(Math.abs(end.share - settled[i].share) < 0.08,
      `${name}: ${end.line} at ${end.part}: ${end.share.toFixed(2)} closed, ${settled[i].share.toFixed(2)} settled`));
  }
});
