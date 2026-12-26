// A closed stop with `keep` shows what it lights and keeps, and nothing else, framed round what is left.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../page/crop.js', import.meta.url), 'utf8');
const crop = new Function(`${source}\nreturn { clearAround, stopFrame };`)();

const element = (name, dataset = {}) => {
  const classes = new Set();
  return { name, dataset, classes, classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } };
};
const scene = () => {
  const found = {
    'g[data-part]:not([data-open])': [['desk', 'built'], ['till', 'built'], ['books', 'behind']]
      .map(([part, place]) => element(part, { part, place })),
    '[data-from]': [element('desk till', { from: 'desk', to: 'till' }), element('till books', { from: 'till', to: 'books' })],
    'g.token': [element('token', { item: 'till>books' })],
    'g.deck': [Object.assign(element('deck'), { previousElementSibling: element('tie') })],
    'polygon.floor, polygon.edge': [element('floor')],
    'g.ground': [],
  };
  const all = [...Object.values(found).flat(), found['g.deck'][0].previousElementSibling];
  const svg = { querySelector: () => null, querySelectorAll: (selector) => (selector === '.away' ? all.filter((e) => e.classes.has('away')) : found[selector] ?? []) };
  return { svg, away: (stop) => { crop.clearAround(svg, stop, null); return all.filter((e) => e.classes.has('away')).map((e) => e.name).sort(); } };
};

test('other parts, their lines and the floors are left out of a closed stop with keep', () => {
  const { away } = scene();
  assert.deepEqual(away({ lit: ['desk'], keep: ['till'] }), ['books', 'deck', 'floor', 'tie', 'till books', 'token']);
});

test('the ground\'s floor stays where an outside system does', () => {
  const { away } = scene();
  assert.deepEqual(away({ lit: ['till>books'], keep: [] }), ['deck', 'desk', 'desk till', 'tie']);
});

test('without keep, or where the stop opens something, nothing is left out', () => {
  const { away } = scene();
  assert.deepEqual(away({ lit: ['desk'] }), []);
  assert.deepEqual(away({ lit: ['desk'], keep: ['till'], open: ['x'] }), []);
});

test('the frame goes round what is left with its margin and no least size, on a phone too', () => {
  const drawing = { querySelector: (selector) => (selector.includes('part-desk') ? { dataset: { box: '100 100 40 20' } } : null) };
  const stop = { lit: ['desk'], keep: [] };
  for (const narrow of [false, true]) {
    assert.deepEqual(crop.stopFrame(drawing, stop, [stop], [0, 0, 2000, 1000], [800, 600], narrow).frame, [70, 70, 100, 80]);
  }
});
