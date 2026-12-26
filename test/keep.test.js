// A closed stop with `keep` shows what it lights and keeps, and nothing else, framed round what is left.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadScene } from '../src/load.js';
import { allMarks } from '../src/marks.js';
import { renderScene } from '../src/scene.js';
import { writeShop } from './shop.js';
import { run, temporary } from './support.js';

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

test('a storey stays where a line that stays ends on the base under it', () => {
  const { away, svg } = scene();
  const storey = element('script', { part: 'script', place: 'base', storey: 'till' });
  const all = svg.querySelectorAll;
  svg.querySelectorAll = (selector) => (selector === 'g[data-storey]' ? [storey]
    : selector === 'g[data-part]:not([data-open])' ? [...all(selector), storey] : all(selector));
  away({ lit: ['desk>till'], keep: [] });
  assert.ok(!storey.classes.has('away'));
  away({ lit: ['desk'], keep: [] });
  assert.ok(storey.classes.has('away'));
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

test('the drawing says which base a storey stands on', () => {
  const part = (id, place, more = {}) => ({ id, name: id, place, order: 1, ...more });
  const svg = renderScene(loadScene({
    parts: [part('computer', 'base'), part('ledger', 'base', { order: 2, extends: ['computer'] }),
      part('desk', 'built', { extends: ['ledger'] }), part('screen', 'entry', { front_of: 'desk' })],
    flows: [{ from: 'screen', to: 'computer' }],
  }, [], allMarks({})), { look: 'perspective' }, []);
  assert.match(svg, /<g id="part-ledger"[^>]* data-storey="computer"/);
  assert.doesNotMatch(svg, /<g id="part-computer"[^>]* data-storey/);
});

test('view is unused at a closed stop with keep: named, and not counted as shown', () => {
  const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
    sections[0].picture = { lit: ['desk'], view: ['desk', 'job-sheet', 'workshop'], keep: ['workshop'] };
    sections[0].body = [{ text: 'The job sheet is kept.', about: ['job-sheet'] }];
    sections[0].opener = 'The ((job sheet|job-sheet)).';
  });
  run(['build', folder]);
  const { stdout } = run(['check', folder]);
  assert.match(stdout, /'overview': `view` is not used at a stop that opens nothing and has `keep`/);
  assert.match(stdout, /'overview' names job-sheet, neither lit nor open/);
  assert.match(run(['sheet', folder]).stdout, /warning, not shown: job-sheet/);
});

test('check fails a stop whose keep leaves nothing to show', () => {
  const said = (picture) => {
    const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => { sections[0].picture = picture; });
    run(['build', folder]);
    return run(['check', folder]).stdout;
  };
  assert.match(said({ keep: [] }), /fail +pictures[\s\S]*'overview': nothing is lit, lifted or kept/);
  assert.doesNotMatch(said({ keep: ['desk'] }), /nothing is lit/);
  assert.doesNotMatch(said({ lit: ['desk>job-sheet'], keep: [] }), /nothing is lit/);
});
