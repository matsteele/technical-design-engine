import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BUILT_IN, NO_DASH, allMarks, joinMarks } from '../src/marks.js';
import { camera, drawBlockMark, drawMark, topFace } from '../src/kit.js';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { readDrawing } from '../src/svg.js';
import { edit, read, run, sampleDesign, write } from './support.js';

const SPOKES = [['poly', [[0.2, 0.3], [0.8, 0.2], [0.86, 0.66]], 'soft'], ['dot', 0.5, 0.5],
  ['line', [[0.5, 0.14], [0.44, 0.84]], 'thin'], ['rect', 0.1, 0.2, 0.4, 0.8],
  ['box', 0.6, 0.3, 0.7, 0.5, 0.3], ['person', 0.9, 0.8], ['arrow', [[0.4, 0.5], [0.6, 0.5]], 'bold']];
const count = (svg) => svg.match(/<g class="art">/g)?.length ?? 0;

test('a project keeps its own mark where a later built-in has the same name', () => {
  assert.deepEqual([...allMarks({ tool: SPOKES }).tool], SPOKES);
  assert.equal(allMarks({ grid: SPOKES }).wave, BUILT_IN.wave);
});

test('every built-in mark is one a project could write, and none is dashed', () => {
  const later = ['grid', 'events', 'settle', 'fork', 'wave', 'bands', 'scatter', 'plug', 'tool', 'slots', 'forecast'];
  for (const name of later) assert.deepEqual([...allMarks({ [name]: BUILT_IN[name] })[name]], BUILT_IN[name]);
});

test('there are twenty-one built-in marks', () => {
  assert.deepEqual(Object.keys(BUILT_IN).sort(), ['bands', 'card', 'cells', 'chart', 'events', 'forecast', 'fork', 'grid',
    'list', 'plug', 'scatter', 'seal', 'settle', 'slots', 'sliders', 'span', 'table', 'tick', 'timeline', 'tool', 'wave'].sort());
  assert.ok(!JSON.stringify(BUILT_IN).includes('dashed'));
});

test('draw writes every mark on a tilted face, a project\'s own among them', () => {
  const folder = sampleDesign();
  write(folder, 'marks.json', JSON.stringify({ spokes: SPOKES }));
  assert.equal(run(['draw', folder]).status, 0);
  const sheet = read(folder, 'made/marks.svg');
  assert.equal(count(sheet), 22);
  assert.equal(readDrawing(sheet.replace('<g transform', '<g id="part-x" data-box="0 0 1 1" transform')).parts.size, 1);
});

test('a part carries its mark on its front, and only a drawing with a mark has the style', () => {
  const scene = { parts: [{ id: 'a', place: 'own', mark: 'tick' }] };
  const svg = renderScene(loadScene(scene));
  assert.equal(count(svg), 1, 'on the part');
  assert.equal(count(renderScene(loadScene({ ...scene, key: 'marks' }))), 2, 'on the part, and in the key');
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
  assert.match(NO_DASH, /not started.*write expected/);
});

test('expected is a short dash on a line, polygon or rectangle, and nowhere else', () => {
  const scene = { parts: [{ id: 'a', place: 'own', mark: 'own' }] };
  const draw = (entries) => renderScene(loadScene(scene, [], allMarks({ own: entries })));
  const svg = draw([['line', [[0, 0], [1, 1]], 'expected'], ['rect', 0, 0, 1, 1, 'wash'], ['dot', 0.5, 0.5, 'small']]);
  assert.match(svg, /<polyline class="expected"/);
  assert.match(svg, /\.expected\{stroke-dasharray:3 2\.5/);
  assert.match(svg, /\.wash\{[^}]*fill-opacity/);
  assert.match(svg, /<circle [^>]*r="1\.5"/);
  assert.doesNotMatch(draw([['line', [[0, 0], [1, 1]], 'thin']]), /expected|wash|\.shade|\.hair/);
  assert.match(draw([['poly', [[0, 0], [1, 0], [1, 1]], 'shade'], ['line', [[0, 0], [1, 1]], 'hair']]), /\.shade\{[\s\S]*\.hair\{/);
  for (const bad of [['dot', 0, 0, 'expected'], ['arrow', [[0, 0], [1, 1]], 'expected'], ['box', 0, 0, 1, 1, 1, 'expected']]) {
    assert.throws(() => allMarks({ a: [bad] }), /'expected' is for a line, poly, rect/);
  }
  assert.throws(() => loadScene({ parts: [{ id: 'a', place: 'own', state: 'expected' }] }), /word of a mark, not a state/);
});

test('schema fails the design, and a part that names no mark there is', () => {
  const folder = sampleDesign();
  write(folder, 'marks.json', JSON.stringify({ tick: SPOKES }));
  assert.match(run(['check', folder]).stdout, /fail {4}schema[\s\S]*'tick' is a built-in mark/);
  write(folder, 'marks.json', '{}');
  edit(folder, 'scene.json', (scene) => { scene.parts[1].mark = 'nothing'; });
  assert.match(run(['check', folder]).stdout, /mark 'nothing', which is neither built in nor in marks\.json/);
});

test('a list of marks is drawn one over the other, on a part and on an item', () => {
  const part = { id: 'a', place: 'own', mark: ['list', 'tick'] };
  const scene = { parts: [part], views: [{ id: 'v', of: 'a', form: 'layers', items: [{ id: 'one', mark: ['tick', 'card'] }] }] };
  const loaded = loadScene(scene);
  assert.equal(loaded.marks[loaded.parts[0].mark].length, BUILT_IN.list.length + BUILT_IN.tick.length);
  assert.equal(loaded.marks[loaded.views[0].items[0].mark].length, BUILT_IN.tick.length + BUILT_IN.card.length);
  assert.ok(count(renderScene(loaded)) >= 1);
  assert.throws(() => loadScene({ parts: [{ ...part, mark: ['list', 'gone'] }] }), /the mark 'gone'/);
  assert.equal(BUILT_IN['list+tick'], undefined);
});

const BLOCK = { x0: 0, x1: 100, y0: 0, y1: 50, z0: 0, z1: 20 };

test('a mark with faces goes round a block, each face with its own list', () => {
  const line = ['line', [[0.5, 0], [0.5, 1]], 'thin'];
  const { cut } = allMarks({ cut: { top: [line], front: [line], side: [line, line] } });
  assert.equal(drawBlockMark(BLOCK, cut).match(/<polyline/g).length, 4);
  assert.equal(drawBlockMark(BLOCK, [line]).match(/<polyline/g).length, 1);
  const loaded = { cut, tick: BUILT_IN.tick };
  assert.equal(loaded[joinMarks(loaded, ['cut', 'tick'])].side.length, 2);
  assert.throws(() => allMarks({ a: { top: [line], back: [line] } }), /faces top, front and side/);
  assert.throws(() => allMarks({ a: { front: [line] } }), /'a' must be a list/);
});

test('round is a wall, two rings and a lid, the same at every strength of the turning view', () => {
  const eye = camera([[0, 0], [600, 0], [600, 300], [0, 300]]);
  const face = (s) => topFace({ x0: 40, x1: 172, y0: 20, y1: 64, z: 40 }, (x, y, z = 0) => eye.at(x, y, z, s));
  const shape = (s) => [...drawMark(face(s), [['round', 0.5, 0.5, 0.05, 0.4]]).matchAll(/<(\w+)[^>]*?points="([^"]*)"/g)]
    .map(([, tag, points]) => `${tag} ${points.split(' ').length}`);
  assert.deepEqual(shape(1), ['polygon 26', 'polyline 13', 'polyline 13', 'polygon 12']);
  assert.deepEqual(shape(0), shape(1));
  assert.deepEqual(shape(0.5), shape(1));
});

const keyNames = (svg) => [...svg.matchAll(/<g class="key">.*?<text[^>]*>([^<]*)<\/text><\/g>/g)].map((found) => found[1]);

test('with "key": "marks" the key names each mark in use once, on the line that names the states', () => {
  const parts = [{ id: 'a', place: 'own', mark: 'tick', state: 'not-started' }, { id: 'b', place: 'own', mark: 'spokes' },
    { id: 'c', place: 'own', mark: 'tick' }];
  const svg = renderScene(loadScene({ key: 'marks', parts }, [], allMarks({ spokes: SPOKES })));
  assert.deepEqual(keyNames(svg), ['tick', 'spokes']);
  const lines = [...svg.matchAll(/<text class="band"[^>]*y="(-?\d+)"/g)].map((found) => found[1]);
  assert.equal(new Set(lines).size, 1, 'one line');
  assert.deepEqual(keyNames(renderScene(loadScene({ key: 'marks', parts }, [], allMarks({ spokes: SPOKES })), { flat: true })), []);
});

test('the key takes the marks and states of opened views, and a drawing with neither has no key', () => {
  const views = [{ id: 'v', of: 'a', form: 'layers', items: [{ id: 'one', mark: 'list', state: 'in-progress' }] }];
  const svg = renderScene(loadScene({ key: 'marks', parts: [{ id: 'a', place: 'own' }], views }));
  assert.deepEqual(keyNames(svg), ['list']);
  assert.match(svg, />Solid: exists\.<[\s\S]*>In progress\.</);
  assert.match(svg, /<g class="sign" role="img" aria-label="in progress"><circle class="mark"[^>]*\/><path class="half"/);
  assert.doesNotMatch(renderScene(loadScene({ parts: [{ id: 'a', place: 'own' }] })), /Solid: exists|class="key"/);
});

test('the key names each mark of a list on its own', () => {
  const svg = renderScene(loadScene({ key: 'marks', parts: [{ id: 'a', place: 'own', mark: ['list', 'tick'] }, { id: 'b', place: 'own', mark: 'tick' }] }));
  assert.deepEqual(keyNames(svg), ['list', 'tick']);
});

test('by default the key holds only the states, the marks take no room, on any look', () => {
  const parts = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, place: 'own', mark: Object.keys(BUILT_IN)[i], state: i ? undefined : 'not-started' }));
  const width = (svg) => Number(svg.match(/viewBox="\S+ \S+ (\d+)/)[1]);
  for (const options of [{}, { flat: true }, { look: 'perspective' }]) {
    const plain = renderScene(loadScene({ parts }), options);
    assert.deepEqual(keyNames(plain), []);
    assert.match(plain, />Dashed: not started\.</);
    const marked = renderScene(loadScene({ key: 'marks', parts }), options);
    assert.ok(width(plain) <= width(marked), `${JSON.stringify(options)}: ${width(plain)} over ${width(marked)}`);
    const without = renderScene(loadScene({ parts: parts.map(({ state, ...part }) => part) }), options);
    assert.ok(!without.includes('class="key'), 'no states and no marks in the key: no key line');
  }
});

test('any other value of key stops the load and names the one allowed', () => {
  for (const key of ['states', true, ['marks']]) {
    assert.throws(() => loadScene({ key, parts: [{ id: 'a', place: 'own' }] }), /'key' .*"marks"/);
  }
});

test('the text checks read a mark\'s name only where the key shows it', () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, ban: ['tick'] }));
  edit(folder, 'scene.json', (scene) => { scene.parts[0].mark = 'tick'; });
  const checked = () => { run(['build', folder]); return run(['check', folder]); };
  assert.equal(checked().status, 0, checked().stdout);
  edit(folder, 'scene.json', (scene) => ({ ...scene, key: 'marks' }));
  assert.match(checked().stdout, /fail +words[\s\S]*tick/);
});
