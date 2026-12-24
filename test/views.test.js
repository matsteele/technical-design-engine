import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allMarks } from '../src/marks.js';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { readDrawing } from '../src/svg.js';
import { JOBS, REPAIR, SHOP_MARKS, opened } from './shop.js';

const load = (scene) => loadScene(scene, [], allMarks(SHOP_MARKS));
const draw = (scene, options) => renderScene(load(scene), options);
const groupOf = (svg, id) => svg.slice(svg.indexOf(`<g id="${id}"`), svg.indexOf('<g id=', svg.indexOf(`<g id="${id}"`) + 1) >>> 0);
const count = (text, pattern) => text.match(pattern)?.length ?? 0;
const sheetsOpen = (svg, view) => count(groupOf(svg, `open-${view}`), /<g class="item[^"]*" data-item=/g);

for (const flat of [false, true]) {
  test(`a part shows closed the items it shows open, as many and in the same order (flat ${flat})`, () => {
    const svg = draw(opened(), { flat });
    const layers = groupOf(svg, 'part-job-sheet');
    assert.equal(count(layers, /class="seam"/g) + 1, sheetsOpen(svg, 'jobs'));
    const steps = groupOf(svg, 'part-workshop');
    assert.equal(count(steps, /class="node"/g), sheetsOpen(svg, 'repair'));
    assert.equal(count(steps, /class="return"/g), 1);
    assert.equal(count(steps, /class="join"/g), 5); // one into the fork's two, two out of them
    const nodes = [...steps.matchAll(/class="node" cx="([\d.-]+)"/g)].map((match) => Number(match[1]));
    assert.deepEqual(nodes, [...nodes].sort((a, b) => a - b), 'left to right in the order of the items');
  });
}

test('the scene of a view holds no number but keeps', () => {
  const numbers = [];
  const walk = (value, key) => {
    if (typeof value === 'number') numbers.push(key);
    else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => walk(v, k));
  };
  walk([JOBS, REPAIR], '');
  assert.deepEqual([...new Set(numbers)], ['keeps']);
});

test('a made view says what it is, and the page can read it', () => {
  const svg = draw(opened());
  assert.ok(svg.includes('<g id="open-repair" class="view" style="display:none" data-part="workshop" data-made="steps" '
    + 'data-items="strip sort fit order test"'));
  assert.match(svg, /data-made="layers" data-items="today slots notes regular ordered"/);
  const read = readDrawing(svg);
  assert.equal(read.views.get('jobs').part, 'job-sheet');
  assert.match(groupOf(svg, 'open-jobs'), /<g class="set" data-lit="">/);
});

test('a lit set closes up the sheets that are not lit and dims their names', () => {
  const svg = draw(opened(), { asked: { jobs: { lit: [['today']] } } });
  const [none, lit] = groupOf(svg, 'open-jobs').split('<g class="set" data-lit="today">');
  assert.equal(count(none, /class="dim"/g), 0);
  assert.equal(count(lit, /class="dim"/g), 2);
  assert.equal(count(lit, /data-item="jobs\.slots"/g), 1); // inside sheets show for a lit item only
  assert.equal(count(none, /data-item="jobs\.slots"/g), 0);
});

test('a not-started item is dashed, lit or not', () => {
  const svg = draw(opened(), { asked: { jobs: { lit: [['ordered']] } } });
  assert.match(svg, /class="item not-started lit-item" data-item="jobs\.ordered"/);
});

const WRONG = [
  ['an unknown key', (v) => { v[0].colour = 'red'; }, /unknown key 'colour' in a view/],
  ['a form there is not', (v) => { v[0].form = 'gates'; }, /the form is steps or layers/],
  ['an unknown part', (v) => { v[0].of = 'nothing'; }, /unknown id 'nothing'/],
  ['a view of a person', (v) => { v[0].of = 'mechanic'; }, /a person is not opened/],
  ['a dot in an id', (v) => { v[0].items[0].id = 'a.b'; }, /needs an id of letters/],
  ['a repeated item', (v) => { v[0].items[1].id = 'today'; }, /repeats/],
  ['keeps below a half', (v) => { v[1].items[1].keeps = 0.2; }, /from 0\.5 to 1/],
  ['keeps on layers', (v) => { v[0].items[1].keeps = 0.8; }, /are for steps/],
  ['a back to nothing', (v) => { v[1].back = ['test', 'nothing']; }, /back names two of its items/],
  ['beside first', (v) => { v[1].items[0].beside = true; }, /none before it/],
  ['a mark there is not', (v) => { v[1].items[0].mark = 'nothing'; }, /which there is not/],
];
for (const [what, change, message] of WRONG) {
  test(`schema fails a view with ${what}`, () => {
    const scene = opened();
    change(scene.views);
    assert.throws(() => load(scene), message);
  });
}

test('a part whose id is also an item of a view fails schema', () => {
  const scene = opened();
  scene.parts.push({ id: 'jobs.today', place: 'own' });
  assert.throws(() => load(scene), /both a part and an item of a view/);
});

test('the lowest sheet stands higher over a part whose name takes two lines', () => {
  const lowest = (name) => {
    const scene = opened();
    scene.parts.find((part) => part.id === 'workshop').name = name;
    const svg = draw(scene);
    const view = groupOf(svg, 'open-repair').match(/<polygon class="front" points="([^"]+)"/g);
    return Math.max(...view.at(-1).match(/,-?[\d.]+/g).map((y) => Number(y.slice(1))));
  };
  assert.ok(lowest('Workshop') - lowest('Workshop and paint room') >= 9);
});

test('an inside sheet with neither a name nor a mark is refused', () => {
  const scene = opened();
  delete scene.views[0].items[0].inside[1].mark;
  assert.throws(() => load(scene), /needs a name or a mark/);
});

test('a lit sheet is a pale tint with the accent on its outline and its mark', () => {
  const svg = draw(opened(), { asked: { jobs: { lit: [['today']] } } });
  assert.match(svg, /lit-item>polygon\{fill:color-mix\(in srgb,var\(--lit,#c25a00\) 14%.*stroke:var\(--lit/);
  assert.match(svg, /lit-item g\.art \*\{stroke:var\(--lit/);
  assert.match(svg, /g\.view text\{[^}]*paint-order:stroke/);
});

const lines = (body, name) => [...body.matchAll(new RegExp(`<${name} class="${name === 'line' ? 'tie' : 'step'}"[^>]*>`, 'g'))];

test('the sheets that rose are tied by two unbroken lines, and arrows go only beside a lit step', () => {
  const setOf = (view, key, scene) => {
    const svg = draw(scene, { asked: { [view]: { lit: [key.split(' ')] } } });
    return groupOf(svg, `open-${view}`).split(`data-lit="${key}"`)[1].split('<g class="set"')[0];
  };
  const jobs = setOf('jobs', 'today', opened());
  const fromSheets = lines(jobs, 'line').slice(3);
  assert.equal(fromSheets.length, 2, 'one tie a side for the two sheets inside');
  const repair = setOf('repair', 'strip', opened());
  assert.equal(lines(repair, 'polyline').length, 2, 'the arrow under the lit step, and the return');
});
