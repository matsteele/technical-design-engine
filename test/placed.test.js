// Ways in, a bench, places a decider approved, and the words a flow may carry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { elements, parse } from '../src/svg.js';
import { allMarks } from '../src/marks.js';

const part = (id, place, order, more = {}) => ({ id, name: id, place, order, ...more });
const SHOP = {
  parts: [
    part('computer', 'base', 1), part('program', 'base', 2, { extends: ['computer'] }),
    part('desk', 'built', 1, { extends: ['program'] }), part('sheet', 'built', 2, { extends: ['program'] }),
    part('supplier', 'behind', 1), part('screen', 'entry', 1, { front_of: 'sheet' }),
    part('mechanic', 'front', 1), part('owner', 'front', 2), part('stand', 'bench', 1),
  ],
  flows: [
    { from: 'desk', to: 'sheet' }, { from: 'supplier', to: 'computer', tie: true }, { from: 'mechanic', to: 'screen' },
    { from: 'screen', to: 'computer', both: true }, { from: 'mechanic', to: 'owner' },
    { from: 'mend', to: 'owner', verb: 'calls', quiet: true },
  ],
  processes: [
    { id: 'mend', name: 'Mend', uses: ['stand'], hands_on: { name: 'a tested bike' }, to: ['desk', 'bill'] },
    { id: 'bill', name: 'Bill', uses: [{ id: 'stand', name: 'jobs' }], to: 'sheet' },
  ],
};
const draw = (scene, strength = 1) => renderScene(loadScene(structuredClone(scene), [], allMarks({})), { look: 'perspective', strength }, []);
const nodes = (svg) => [...elements(parse(svg.trim()))];
const line = (svg, from, to) => nodes(svg).find((n) => n.attrs.get('data-from') === from && n.attrs.get('data-to') === to);
const box = (svg, id) => nodes(svg).find((n) => n.attrs.get('id') === `part-${id}`).attrs.get('data-box').split(' ').map(Number);

test('a design with ways in and a bench draws, the same elements at both strengths', () => {
  const [closed, settled] = [1, 0].map((s) => draw(SHOP, s));
  for (const svg of [closed, settled]) assert.doesNotMatch(svg, /NaN|undefined/);
  const tags = (svg) => nodes(svg).map((n) => `${n.name} ${n.attrs.get('class') ?? ''}`);
  assert.deepEqual(tags(closed), tags(settled));
  assert.match(closed, /class="deck"/);
  // A way in stands between the people and the row; a process over the row.
  const middle = (id) => box(closed, id)[1] + box(closed, id)[3] / 2;
  assert.ok(middle('mend') < middle('desk') && middle('screen') < middle('mechanic'));
});

test('a process\'s own lines are named like every flow, and it may hand on to two places', () => {
  const svg = draw(SHOP);
  for (const [from, to] of [['stand', 'mend'], ['stand', 'bill'], ['mend', 'desk'], ['mend', 'bill'], ['bill', 'sheet']]) {
    assert.ok(line(svg, from, to), `${from}>${to}`);
  }
  assert.match(svg, />a tested bike</);
  assert.match(svg, />jobs</);
});

test('a tie is a thin line with no head, both ways has two, a quiet line is marked', () => {
  const svg = draw(SHOP);
  const inside = (node) => [...elements(node)].map((n) => n.attrs.get('class'));
  assert.ok(!inside(line(svg, 'supplier', 'computer')).includes('way'));
  assert.ok(!inside(line(svg, 'supplier', 'computer')).includes('head'));
  assert.equal(inside(line(svg, 'screen', 'computer')).filter((c) => c === 'head').length, 2);
  assert.match(line(svg, 'mend', 'owner').attrs.get('class'), /quiet/);
});

test('a way in or a bench outside the turning view is a fault that says what to set', () => {
  const scene = loadScene(structuredClone(SHOP), [], allMarks({}));
  for (const look of ['layers', undefined]) assert.throws(() => renderScene(scene, { look }, []), /needs "look": "perspective"/);
});

test('the places given are used, all of a level or none, with a why', () => {
  const given = (at, why = 'approved') => ({ ...SHOP, layout: { level: { at, why } } });
  const [a, b] = [200, 600].map((x) => draw(given({ mechanic: [x, -400], owner: [x + 200, -400] })));
  assert.ok(box(b, 'mechanic')[0] > box(a, 'mechanic')[0]);
  assert.throws(() => draw(given({ mechanic: [0, -400] })), /not 'owner': give every one of a level, or none/);
  assert.throws(() => draw(given({ mechanic: [0, -400], owner: [200, -400] }, '')), /needs a why/);
  assert.throws(() => draw(given({ nobody: [0, 0] })), /unknown id 'nobody'/);
});

test('a word that only this layout draws is a fault anywhere else, naming the word, the item and what it needs', () => {
  const row = {
    focus: 'desk',
    parts: ['desk', 'till'].map((id, i) => ({ id, place: 'own', order: i })),
    flows: [{ from: 'desk', to: 'till' }],
    processes: [{ id: 'sell', name: 'Sell', uses: ['desk'], to: 'till' }],
  };
  const cases = [
    [(s) => { s.flows[0].tie = true; }, /'tie' on the flow 'desk>till'/],
    [(s) => { s.flows[0].both = true; }, /'both' on the flow 'desk>till'/],
    [(s) => { s.flows[0].quiet = true; }, /'quiet' on the flow 'desk>till'/],
    [(s) => { s.processes[0].to = ['till', 'desk']; }, /a list in 'to' on the process 'sell'/],
    [(s) => { s.processes[0].hands_on = { name: 'a receipt', mark: 'card' }; }, /'mark' in 'hands_on' on the process 'sell'/],
    [(s) => { s.processes[0].uses = [{ id: 'desk', name: 'Runs' }]; }, /'name' in 'uses' on the process 'sell'/],
    [(s) => { s.parts[1].front_of = 'desk'; }, /'front_of' on the part 'till'/],
  ];
  for (const [change, said] of cases) {
    const scene = structuredClone(row);
    change(scene);
    const loaded = loadScene(scene, [], allMarks({}));
    for (const options of [{ look: 'perspective' }, {}, { look: 'perspective', flat: true }]) {
      assert.throws(() => renderScene(loaded, options, []), (error) => said.test(error.message)
        && /needs "look": "perspective".*'entry' or 'bench', or 'layout\.level'/.test(error.message));
    }
    const level = { at: {}, why: 'approved' };
    assert.ok(renderScene({ ...loaded, layout: { level } }, { look: 'perspective' }, []));
  }
});
