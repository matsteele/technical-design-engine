// The words a stop's picture may use beyond view and lit, a flow lit by its own name, and a mark on a process.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GATE, gatesPicture } from '../src/gates.js';
import { loadScene } from '../src/load.js';
import { allMarks } from '../src/marks.js';
import { renderScene } from '../src/scene.js';
import { TURNED_LIMITS, viewFaults } from '../src/viewcheck.js';
import { edit, read, run, sampleDesign } from './support.js';

const crop = new Function(`${readFileSync(new URL('../page/crop.js', import.meta.url), 'utf8')}\nreturn { litParts, restFrame, stopFrame };`)();

test('a mark on a process is drawn on its plate', () => {
  const part = (id, place) => ({ id, name: id, place, order: 1 });
  const scene = (mark) => ({
    parts: [part('desk', 'built'), part('stand', 'bench')],
    processes: [{ id: 'mend', name: 'Mend', uses: ['stand'], to: 'desk', ...mark }],
  });
  const draw = (mark) => renderScene(loadScene(scene(mark), [], allMarks({})), { look: 'perspective' }, []);
  const marked = (svg) => svg.split('id="part-mend"')[1].split('</g></g>')[0];
  assert.ok(marked(draw({ mark: 'tool' })).includes('class="art'));
  assert.ok(!marked(draw({})).includes('class="art'));
  assert.throws(() => loadScene(scene({ mark: 'nothing-such' }), [], allMarks({})), /neither built in/);
});

test('a stop may name what stays, what a phone holds, a flow and a flow among its view', () => {
  const folder = sampleDesign();
  const [{ from, to }] = JSON.parse(read(folder, 'scene.json')).flows;
  edit(folder, 'design.json', (config) => { config.look = 'perspective'; });
  edit(folder, 'text.json', (data) => {
    data.sections[0].picture = {
      view: ['export-job', `${from}>${to}`], lit: [`${from}>${to}`], keep: ['worker'], narrow: ['export-job'],
    };
  });
  const built = run(['build', folder]);
  assert.equal(built.status, 0, built.stderr);
  const page = read(folder, 'page.html');
  assert.match(page, /&#34;keep&#34;:\[&#34;worker&#34;\]/);
  assert.equal(run(['sheet', folder]).status, 0);
  assert.match(read(folder, 'made/sheet.html'), /class="way on"/);

  edit(folder, 'text.json', (data) => { data.sections[0].picture.narrow = ['no-such']; });
  assert.match(run(['build', folder]).stderr, /'narrow': 'no-such' is no part or view/);
});

test('a stop with a box of its own and narrow takes narrow on a phone, the box elsewhere', () => {
  const drawing = { querySelector: (selector) => (selector.includes('part-a') ? { dataset: { box: '0 0 100 50' } } : null) };
  const stop = { view: 'all', box: [5, 6, 70, 80], narrow: ['a'] };
  const frame = (of, narrow) => crop.stopFrame(drawing, of, [of], [0, 0, 900, 900], [390, 400], narrow, 0).frame;
  assert.deepEqual(frame(stop, true), [-16, -16, 132, 82]);
  assert.deepEqual(frame(stop, false), [5, 6, 70, 80]);
  assert.deepEqual(frame({ view: 'all', box: [5, 6, 70, 80] }, true), [5, 6, 70, 80]);
});

test('on a phone the frame holds what narrow lists, the opened view over its part', () => {
  const boxes = { 'open-a': '0 0 100 50', 'part-a': '500 500 10 10', 'part-b': '200 0 40 40' };
  const drawing = {
    querySelector: (selector) => {
      const box = boxes[/id="([^"]+)"/.exec(selector)[1]];
      return box ? { dataset: { box } } : null;
    },
  };
  const stop = { view: 'all', narrow: ['a', 'b'] };
  assert.deepEqual(crop.restFrame(drawing, stop, [stop], [0, 0, 900, 900], [390, 400], true).frame, [-16, -16, 272, 82]);
  assert.deepEqual(crop.restFrame(drawing, stop, [stop], [0, 0, 900, 900], [1400, 900], false).frame, [0, 0, 900, 900]);
});

test('one item holds six sheets and not seven, and a stack may be 500 units wide', () => {
  const view = (count) => [{ id: 'v', of: 'p', form: 'layers', items: [{ id: 'a', name: 'A', inside: Array.from(
    { length: count }, (_, i) => ({ id: `s${i}`, name: `S${i}` })) }] }];
  assert.deepEqual(viewFaults(view(6), [], []), []);
  assert.match(viewFaults(view(7), [], [])[0], /more than 6 sheets/);
  assert.equal(TURNED_LIMITS.wide, 500);
});

test('gates lift less where they would stand on a part', () => {
  const view = { id: 'g', items: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] };
  const context = { project: (x, y, z) => [x, y - z], marks: {}, lit: [] };
  const top = (lift) => Math.min(...gatesPicture(view, [[0, 0, 0], [200, 0, 0]], 'open', { ...context, lift }).points.map((p) => p[1]));
  assert.equal(top(GATE.lower.at(-1)) - top(), GATE.open.lift - GATE.lower.at(-1));
});

test('the ends of a lit line and the part of a lit file are lit for what stays', () => {
  assert.deepEqual(crop.litParts({ lit: ['a>b', 'c.file', 'd'] }), ['a', 'b', 'c', 'd']);
});

test('a part that came apart is shown again where the next view of it stands over it', () => {
  const move = readFileSync(new URL('../page/move.js', import.meta.url), 'utf8');
  const source = /function dropLeaving[\s\S]*?\n}\n/.exec(move)[0];
  const part = { style: { visibility: 'hidden' } };
  const shut = { dataset: { part: 'p' }, hasAttribute: () => false, style: {} };
  const apart = { dataset: { part: 'p' }, hasAttribute: () => true, style: {} };
  const dropLeaving = new Function('views', 'partOf', `${source}return dropLeaving;`)(() => [shut], () => part);
  dropLeaving({ svg: {}, leaving: [apart] });
  assert.equal(part.style.visibility, '');
});

test('the stop dots start under wherever the bar ends', () => {
  const shipped = (name) => readFileSync(new URL(`../page/${name}`, import.meta.url), 'utf8');
  assert.match(shipped('reading.css'), /#dots\{[^}]*top:calc\(var\(--under,/);
  assert.match(shipped('reading.js'), /addEventListener\("scroll", measureEnd/);
});

test('a key of many marks goes on to further lines and does not widen the drawing', () => {
  const parts = Array.from({ length: 2 }, (_, i) => ({ id: `p${i}`, name: `p${i}`, place: 'built', order: i + 1 }));
  const many = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`a-mark-with-a-long-name-${i}`, [['line', [[0, 0], [1, 1]]]]]));
  const list = Object.keys(many);
  const marks = allMarks(many);
  const svg = renderScene(loadScene({ parts: [{ ...parts[0], mark: list }, parts[1]] }, [], marks), { look: 'perspective' }, []);
  const [, , wide] = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number);
  assert.ok(wide < 1100, `${wide}`);
});

test('a view too wide says by how many units and how much of its longest name to cut', () => {
  const view = { id: 'v', of: 'p', form: 'steps', items: [{ id: 'a', name: 'Short' }, { id: 'b', name: 'A much longer name here' }] };
  const drawing = { views: new Map([['v', { box: [0, 0, 430, 100] }]]) };
  const fault = "view 'v' is more than 390 units wide with its part and names";
  const [said] = viewFaults([view], [], [fault], drawing);
  assert.equal(said, `${fault}: 40 over; cut 6 characters from the longest name, 'A much longer name here', and any as long`);
  const huge = { views: new Map([['v', { box: [0, 0, 900, 100] }]]) };
  assert.match(viewFaults([view], [], [fault], huge)[0], /510 over, more than shorter names alone can save$/);
  assert.deepEqual(viewFaults([], [], ["view 'x' has no clear place"], drawing), ["view 'x' has no clear place"]);
});
