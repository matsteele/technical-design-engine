import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILT_IN, NO_DASH, allMarks } from '../src/marks.js';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { readDrawing } from '../src/svg.js';
import { edit, read, run, sampleDesign, write } from './support.js';

const SPOKES = [['poly', [[0.2, 0.3], [0.8, 0.2], [0.86, 0.66]], 'soft'], ['dot', 0.5, 0.5],
  ['line', [[0.5, 0.14], [0.44, 0.84]], 'thin'], ['rect', 0.1, 0.2, 0.4, 0.8],
  ['box', 0.6, 0.3, 0.7, 0.5, 0.3], ['person', 0.9, 0.8], ['arrow', [[0.4, 0.5], [0.6, 0.5]], 'bold']];
const count = (svg) => svg.match(/<g class="art">/g)?.length ?? 0;

test('there are ten built-in marks, and none is dashed', () => {
  assert.deepEqual(Object.keys(BUILT_IN).sort(),
    ['card', 'cells', 'chart', 'list', 'seal', 'sliders', 'span', 'table', 'tick', 'timeline']);
  assert.ok(!JSON.stringify(BUILT_IN).includes('dashed'));
});

test('draw writes every mark on a tilted face, a project\'s own among them', () => {
  const folder = sampleDesign();
  write(folder, 'marks.json', JSON.stringify({ spokes: SPOKES }));
  assert.equal(run(['draw', folder]).status, 0);
  const sheet = read(folder, 'made/marks.svg');
  assert.equal(count(sheet), 11);
  assert.equal(readDrawing(sheet.replace('<g transform', '<g id="part-x" data-box="0 0 1 1" transform')).parts.size, 1);
});

test('a part carries its mark on its front, and only a drawing with a mark has the style', () => {
  const scene = { parts: [{ id: 'a', place: 'own', mark: 'tick' }] };
  const svg = renderScene(loadScene(scene));
  assert.equal(count(svg), 2, 'on the part, and in the key');
  assert.match(svg, /g\.art/);
  assert.doesNotMatch(renderScene(loadScene({ parts: [{ id: 'a', place: 'own' }] })), /g\.art/);
  assert.equal(count(renderScene(loadScene(scene), { flat: true })), 0);
});

const WRONG = [
  ['a typed colour', { a: [['rect', 0, 0, 1, 1, '#ff0000']] }, /'#ff0000' is not a tone/],
  ['a screen coordinate', { a: [['dot', 140, 0.5]] }, /numbers from 0 to 1/],
  ['text', { a: [['text', 0.5, 0.5, 'Hello']] }, /'text' is not a primitive/],
  ['a built-in name', { tick: SPOKES }, /'tick' is a built-in mark/],
  ['two tones', { a: [['dot', 0, 0, 'ink', 'soft']] }, /two tones/],
  ['a short line', { a: [['line', [[0, 0]]]] }, /2 or more points/],
];
for (const [what, marks, message] of WRONG) {
  test(`marks.json fails schema on ${what}`, () => {
    assert.throws(() => allMarks(marks), message);
  });
}

test('a dash is refused, and the message says why and what to use', () => {
  assert.throws(() => allMarks({ a: [['line', [[0, 0], [1, 1]], 'dashed']] }), (error) => error.message.endsWith(NO_DASH));
  assert.match(NO_DASH, /not started.*use thin/);
});

test('schema fails the design, and a part that names no mark there is', () => {
  const folder = sampleDesign();
  write(folder, 'marks.json', JSON.stringify({ tick: SPOKES }));
  assert.match(run(['check', folder]).stdout, /fail {4}schema[\s\S]*'tick' is a built-in mark/);
  write(folder, 'marks.json', '{}');
  edit(folder, 'scene.json', (scene) => { scene.parts[1].mark = 'nothing'; });
  assert.match(run(['check', folder]).stdout, /mark 'nothing', which is neither built in nor in marks\.json/);
});

const keyNames = (svg) => [...svg.matchAll(/<g class="key">.*?<text[^>]*>([^<]*)<\/text><\/g>/g)].map((found) => found[1]);

test('the key names each mark in use once, on the line that names the states', () => {
  const parts = [{ id: 'a', place: 'own', mark: 'tick', state: 'not-started' }, { id: 'b', place: 'own', mark: 'spokes' },
    { id: 'c', place: 'own', mark: 'tick' }];
  const svg = renderScene(loadScene({ parts }, [], allMarks({ spokes: SPOKES })));
  assert.deepEqual(keyNames(svg), ['tick', 'spokes']);
  const lines = [...svg.matchAll(/<text class="band"[^>]*y="(-?\d+)"/g)].map((found) => found[1]);
  assert.equal(new Set(lines).size, 1, 'one line');
  assert.deepEqual(keyNames(renderScene(loadScene({ parts }, [], allMarks({ spokes: SPOKES })), { flat: true })), []);
});

test('the key takes the marks and states of opened views, and a drawing with neither has no key', () => {
  const views = [{ id: 'v', of: 'a', form: 'layers', items: [{ id: 'one', mark: 'list', state: 'in-progress' }] }];
  const svg = renderScene(loadScene({ parts: [{ id: 'a', place: 'own' }], views }));
  assert.deepEqual(keyNames(svg), ['list']);
  assert.match(svg, />Solid: exists\.<[\s\S]*>In progress\.</);
  assert.match(svg, /<g class="sign" role="img" aria-label="in progress"><circle class="mark"[^>]*\/><path class="half"/);
  assert.doesNotMatch(renderScene(loadScene({ parts: [{ id: 'a', place: 'own' }] })), /Solid: exists|class="key"/);
});
