import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PARALLEL, TURNED } from '../src/kit.js';
import { stackPictures } from '../src/drawn-stack.js';
import { allMarks } from '../src/marks.js';
import { loadScene } from '../src/load.js';
import { TURNING } from '../src/look.js';
import { renderScene } from '../src/scene.js';
import { readDrawing } from '../src/svg.js';
import { findChrome } from '../src/browser.js';
import { SHOP_MARKS, opened } from './shop.js';
import { edit, run, sampleDesign } from './support.js';

const marks = allMarks(SHOP_MARKS);
const load = (change) => {
  const scene = opened();
  change?.(scene);
  return loadScene(scene, [], marks);
};
const draw = (change, asked) => renderScene(load(change), { look: TURNING, asked });
const groupOf = (svg, id) => svg.slice(svg.indexOf(`<g id="${id}"`), svg.indexOf('<g id=', svg.indexOf(`<g id="${id}"`) + 1) >>> 0);
const view = (svg, id) => groupOf(svg, `open-${id}`);
const sheets = (body) => [...body.matchAll(/<g class="item[^"]*" data-item="([^"]+)" data-key="([^"]+)"/g)].map((m) => m[2]);
const skeleton = (body) => body.replace(/="[^"]*"/g, (value) => (value.startsWith('="M') ? '="path"' : '=""'));
const BOX = { x0: 0, x1: 120, y0: 0, y1: 90, z0: 32, z1: 82, shape: 'box' };
const pictures = (id, lit, change, part = BOX) => stackPictures(load(change).views.find((v) => v.id === id), part, lit,
  { marks: load().marks, project: TURNED.project });

test('a stack shut and open holds the same elements, found by the same keys', () => {
  for (const lit of [[], ['today'], ['strip']]) {
    for (const id of ['jobs', 'repair']) {
      const { shut, open } = pictures(id, lit);
      assert.equal(skeleton(shut.svg), skeleton(open.svg), `${id} ${lit}`);
      assert.deepEqual(sheets(shut.svg), sheets(open.svg));
    }
  }
});

test('shut, the sheets are the strata of the part; open, they stand apart, painted from the lowest', () => {
  const heights = (svg) => [...svg.matchAll(/<polygon class="front[^"]*" points="([^"]+)"/g)]
    .map((m) => Math.max(...m[1].split(' ').map((p) => Number(p.split(',')[1]))));
  const { shut, open } = pictures('jobs', []);
  const [shutAt, openAt] = [heights(shut.svg), heights(open.svg)];
  assert.ok(shutAt.every((y, i) => !i || y < shutAt[i - 1]), 'each painted higher than the one before');
  assert.ok(openAt[0] - openAt[1] > shutAt[0] - shutAt[1] + 30, 'open, they are apart');
  assert.match(shut.svg, /<g class="label" opacity="0">/);
  assert.match(open.svg, /<g class="label" opacity="1">/);
});

test('a box comes apart where it stands and is hidden; a part that stays shut keeps it', () => {
  const svg = draw();
  assert.match(view(svg, 'jobs'), /^<g id="open-jobs"[^>]* data-apart=""/);
  assert.equal(readDrawing(svg).views.get('jobs').apart, true);
  const shut = draw((s) => { s.views[0].part = 'shut'; });
  assert.doesNotMatch(view(shut, 'jobs'), /data-apart/);
  assert.match(view(shut, 'jobs'), /data-key="jobs:part:tie"/);
});

test('a plate comes apart about its name, and a part that stays whole may be a process', () => {
  const svg = draw();
  assert.doesNotMatch(view(svg, 'visit'), /data-apart/);
  assert.match(view(svg, 'visit'), /data-key="visit:part:tie"/);
  const shut = draw((s) => { s.views.find((v) => v.id === 'visit').part = 'shut'; });
  assert.match(view(shut, 'visit'), /data-key="visit:part:tie"/);
});

test('keeps narrows both ways, in layers too, and two sheets beside each other take their own shares', () => {
  const widths = (svg) => [...svg.matchAll(/<polygon class="front[^"]*" points="([^"]+)"/g)].map((m) => {
    const x = m[1].split(' ').map((p) => Number(p.split(',')[0]));
    return Math.max(...x) - Math.min(...x);
  });
  const long = { ...BOX, x1: 260 };
  const layers = pictures('jobs', [], (s) => { s.views[0].items[1].keeps = 0.5; }, long);
  const [bottom, , top] = widths(layers.open.svg);
  assert.ok(top > bottom);
  const pair = pictures('jobs', [], (s) => {
    s.views[0].items.splice(1, 1);
    s.views[0].items[0].keeps = 0.66;
    s.views[0].items[1] = { id: 'held', name: '', keeps: 0.24, beside: true };
  });
  const [wide, narrow] = widths(pair.open.svg);
  assert.ok(Math.abs(wide / narrow - 2.75) < 0.05, `${wide} to ${narrow}`);
});

test('names stand right of the part, lit ones 14.5 with a leader and dot, unlit ones smaller and grey', () => {
  const svg = view(draw(null, { jobs: { lit: [['today']] } }), 'jobs');
  const lit = svg.split('<g class="set" data-lit="today">')[1];
  assert.match(lit, /class="leader"[^>]*\/><circle class="dot"[^>]* r="1.5"\/>/);
  assert.match(lit, /<text class="dim"/);
  assert.match(draw(), /g\.view text\{font-size:14\.5px;font-weight:500[^}]*stroke-width:5px/);
  assert.match(draw(), /g\.view text\.dim\{font-size:11\.5px/);
});

test('a gap typed in the layout holds between every two sheets', () => {
  const tall = (gap) => {
    const drawn = stackPictures(load().views[0], BOX, ['today'], { marks: load().marks, project: PARALLEL.project, gap });
    return drawn.box[3] - drawn.box[1];
  };
  assert.ok(tall(72) > tall(undefined) + 60);
  assert.throws(() => load((s) => { s.layout = { jobs: { gap: -1, why: 'x' } }; }), /gap is a number/);
});

test('the sheets of a lit set stand over hairlines, past their corners', () => {
  const { open } = pictures('jobs', ['today']);
  assert.match(open.svg, /<polygon class="outline"[^>]*\/><path class="over" d="M/);
});

test('the words of a stack: part is shut or left out, keeps in layers, a pair may be narrow', () => {
  assert.throws(() => load((s) => { s.views[0].part = 'open'; }), /part is shut/);
  assert.doesNotThrow(() => load((s) => { s.views[0].items[0].keeps = 0.8; }));
  assert.throws(() => load((s) => { s.views[0].items[1].keeps = 0.2; }), /from 0\.5 to 1/);
});

const TWO = (scene) => {
  scene.views[0].items[0].inside = ['a', 'b'].map((id) => ({ id, name: id, mark: 'tick' }));
};
const keys = (lit, change = TWO) => sheets(pictures('jobs', lit, change).open.svg).map((k) => k.slice('jobs.'.length));

test('an inside sheet lit by name rises alone; the item alone raises them all', () => {
  assert.deepEqual(keys(['today']), ['ordered', 'regular', 'today', 'today.b', 'today.a']);
  assert.deepEqual(keys(['today.b']), ['ordered', 'regular', 'today', 'today.b']);
  assert.deepEqual(keys(['today', 'today.a']), ['ordered', 'regular', 'today', 'today.a']);
});

test('a lit_mark shows only where the item itself is named, and then raises nothing', () => {
  const change = (mark) => (scene) => { TWO(scene); scene.views[0].items[0].lit_mark = mark; };
  assert.deepEqual(keys(['today'], change('tick')), ['ordered', 'regular', 'today']);
  const top = (svg) => svg.slice(svg.indexOf('data-key="jobs.today"')).split('</g></g>')[0];
  const own = top(pictures('jobs', ['today.a'], change('tick')).open.svg);
  const named = top(pictures('jobs', ['today'], change('tick')).open.svg);
  assert.notEqual(named, own);
  assert.doesNotMatch(top(pictures('jobs', ['today'], change([])).open.svg), /class="art"/);
});

test('an unnamed sheet that is not lit keeps its mark, pale', () => {
  const change = (scene) => { scene.views[0].items[1].name = ''; };
  assert.match(pictures('jobs', ['today'], change).open.svg, /<g class="shows" opacity="0\.45">/);
});

test('a text may name an inside sheet through its item', () => {
  assert.ok(readDrawing(draw(TWO)).views.get('jobs').items.includes('today.a'));
});

const LINKS = (links) => (scene) => { scene.views[0].links = links; };
const open = (lit, links) => pictures('jobs', lit, LINKS(links)).open.svg;
const linked = (svg) => [...svg.matchAll(/<g class="linked[^"]*" data-key="jobs\.([^"]+)"/g)].map((m) => m[1]);
const ALL = [
  { from: 'today', to: 'regular', fan: 3 }, { from: 'regular', to: 'ordered', gather: 3 },
  { from: 'today', to: 'ordered', tie: true }, { through: ['today', 'ordered'], name: 'one rider' },
  { from: 'regular', leaves: 'left', name: 'why', mark: 'tick' },
  { id: 'one', around: ['today', 'regular'], name: 'one list', thick: 12, mark: 'tick', row: { name: 'saves', count: 4 } },
];

test('each kind of link draws the same elements shut and open', () => {
  const links = [...ALL, { from: 'today', enlarge: [0.4, 0.5], by: 2.8, mark: 'tick' }, { around: ['regular'], case: 30, name: 'inside' }];
  const { shut, open: opened2 } = pictures('jobs', ['one'], LINKS(links));
  assert.equal(skeleton(shut.svg), skeleton(opened2.svg));
  assert.equal(linked(opened2.svg).length, 8);
});

test('a link with an id is drawn only where the id is lit, and lighting it hushes no sheet', () => {
  assert.equal(linked(open([], ALL)).includes('one'), false);
  assert.equal(linked(open(['one'], ALL)).includes('one'), true);
  assert.match(open(['one'], ALL), /class="item exists open"/);
});

test('a link to a sheet that is not drawn is left out, and a tie has no head', () => {
  const scene = (s) => { TWO(s); s.views[0].links = [{ from: 'a', to: 'b' }, { from: 'today', to: 'regular', tie: true }]; };
  assert.deepEqual(linked(pictures('jobs', [], scene).open.svg), ['link1']);
  assert.deepEqual(linked(pictures('jobs', ['today'], scene).open.svg), ['link0', 'link1']);
  assert.doesNotMatch(pictures('jobs', [], scene).open.svg, /class="head"/);
});

test('a text may light a link, and six is the most', () => {
  assert.ok(readDrawing(draw(LINKS(ALL))).views.get('jobs').items.includes('one'));
  assert.throws(() => load(LINKS([{ from: 'today', to: 'nothing' }])), /not a sheet of the view/);
  assert.throws(() => load(LINKS([{ id: 'today', from: 'today', to: 'regular' }])), /repeats the id/);
  assert.throws(() => load(LINKS([{ from: 'today', leaves: 'up' }])), /left or right/);
  assert.throws(() => load(LINKS([{ through: ['today'], fan: 2 }])), /unknown key 'fan'/);
});

test('a name stands level with the middle of its sheet, not above it', () => {
  const svg = pictures('jobs', []).open.svg;
  const top = svg.match(/<polygon class="top" points="([^"]+)"/)[1].split(' ').map((p) => Number(p.split(',')[1]));
  const front = svg.match(/<polygon class="front" points="([^"]+)"/)[1].split(' ').map((p) => Number(p.split(',')[1]));
  const name = Number(svg.match(/<text[^>]* y="([\d.-]+)"/)[1]);
  assert.ok(name > Math.min(...top) + 8 && name < Math.max(...front), `${name} in ${Math.min(...top)} to ${Math.max(...front)}`);
});

test('five steps fit the height of a view, over a box and over a process', () => {
  for (const of of ['workshop', 'fix']) {
    const scene = opened();
    scene.views = [{ id: 'five', of, form: 'steps', items: [0, 1, 2, 3, 4].map((i) => ({ id: `s${i}`, name: `Step ${i}` })) }];
    const faults = [];
    const svg = renderScene(loadScene(scene, [], marks), { look: TURNING, faults });
    assert.deepEqual(faults, []);
    assert.ok(Number(svg.match(/id="open-five"[^>]*data-box="[\d.-]+ [\d.-]+ \d+ (\d+)"/)[1]) <= 420);
  }
});

test('a turning design with a stack passes the browser checks', { skip: !findChrome() && 'no Chrome on this machine' }, () => {
  const folder = sampleDesign();
  edit(folder, 'design.json', (config) => ({ ...config, look: TURNING }));
  assert.equal(run(['build', folder]).status, 0);
  const result = run(['check', '--full', folder]);
  assert.equal(result.status, 0, result.stdout);
});
