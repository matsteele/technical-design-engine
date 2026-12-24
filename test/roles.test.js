// What `to`, `by` and `uses` become: legs, heads and floor lines, and the warnings where a result has no home.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groundFaults } from '../src/ground.js';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';

const PARTS = [
  { id: 'base', place: 'base' },
  { id: 'intake', place: 'built', order: 1, extends: ['base'] },
  { id: 'record', place: 'built', order: 2, extends: ['base'] },
  { id: 'analyst', place: 'front', order: 1 },
  { id: 'reviewer', place: 'front', order: 2 },
];
const RUN = { id: 'run', uses: ['intake', 'record'], to: 'record', hands_on: 'a result' };
const scene = (processes, flows = []) => ({ parts: structuredClone(PARTS), flows, processes: structuredClone(processes) });

function draw(value) {
  const warnings = [];
  const loaded = loadScene(value, warnings);
  const svg = renderScene(loaded, {}, warnings);
  return { svg, warnings, roles: loaded.roles };
}
const lines = (svg) => [...svg.matchAll(/<g class="line[^"]*" data-from="([^"]+)" data-to="([^"]+)">/g)]
  .map(([, from, to]) => `${from} ${to}`);
const READS = { from: 'record', to: 'reviewer', verb: 'read by' };

test('a process that hands on to a person rests in its last part, which the person takes it from', () => {
  const { svg, warnings, roles } = draw(scene([{ ...RUN, to: 'reviewer' }]));
  assert.equal(roles.processes.get('run').down, 'record');
  assert.ok(lines(svg).includes('record reviewer'), lines(svg).join(', '));
  assert.ok(!lines(svg).some((line) => line.startsWith('run ')));
  assert.match(svg, />a result</);
  assert.match(warnings.join('\n'), /'run' hands on to a person, so its result has no home named/);
  assert.deepEqual(groundFaults(svg).failures, []);
});

test('where the person already has a flow from that part, the word stays on the leg', () => {
  const { svg, roles } = draw(scene([{ ...RUN, to: 'reviewer' }], [READS]));
  assert.equal(lines(svg).filter((line) => line === 'record reviewer').length, 1);
  assert.equal(roles.processes.get('run').word, 'a result');
  assert.match(svg, /<g class="leg" data-from="run" data-to="record">(?:(?!<\/g>).)*>a result</);
});

test('by takes a list: each starts through the first part they already use, or else the first of uses', () => {
  const { svg, roles } = draw(scene([{ ...RUN, by: ['analyst', 'reviewer'] }],
    [{ from: 'reviewer', to: 'record', verb: 'checks' }]));
  assert.deepEqual(roles.processes.get('run').up, ['intake', 'record']);
  assert.deepEqual(lines(svg).sort(), ['analyst intake', 'reviewer record']);
  assert.equal(svg.match(/>starts</g).length, 1);
  assert.deepEqual(groundFaults(svg).failures, []);
});

test('a flow written between a person and a process is drawn through a part', () => {
  const { svg } = draw(scene([RUN], [{ from: 'analyst', to: 'run', verb: 'asks' }, READS]));
  assert.ok(lines(svg).includes('analyst intake'), lines(svg).join(', '));
  assert.ok(!lines(svg).includes('analyst run'));
});

test('two lines on one part\'s foot stand at least 14 apart', () => {
  const flows = ['analyst', 'reviewer'].map((who) => ({ from: who, to: 'intake', verb: 'adds' }));
  const { svg } = draw(scene([RUN], [...flows, READS]));
  const ends = [...svg.matchAll(/data-to="intake"><polygon class="head"[^>]*points="([\d.-]+),([\d.-]+)/g)]
    .filter((found) => Number(found[2]) > -60).map((found) => Number(found[1])).sort((a, b) => a - b);
  assert.equal(ends.length, 2);
  assert.ok(ends[1] - ends[0] >= 14, String(ends));
});

test('a result needs a home and a taker: warnings, never failures', () => {
  const nowhere = draw(scene([{ id: 'run', uses: ['intake'] }])).warnings.join('\n');
  assert.match(nowhere, /the chain that ends at 'run' puts its result in no part/);
  assert.match(draw(scene([RUN])).warnings.join('\n'), /no person, flow or later process takes from 'record'/);
  assert.doesNotMatch(draw(scene([RUN], [READS])).warnings.join('\n'), /takes from/);
  const later = { id: 'next', uses: ['record'], to: 'intake' };
  const chain = draw(scene([{ ...RUN, to: 'record' }, later], [READS])).warnings.join('\n');
  assert.doesNotMatch(chain, /takes from 'record'/);
});

test('a base gets no leg, and three processes over one stretch are drawn with a warning', () => {
  assert.match(draw(scene([{ ...RUN, uses: ['base', 'intake'] }], [READS])).warnings.join('\n'),
    /uses 'base', which is not in the row: it gets no leg/);
  const three = ['a', 'b', 'c'].map((id) => ({ id, uses: ['intake', 'record'], to: 'record' }));
  const { svg, warnings } = draw(scene(three, [READS]));
  assert.match(warnings.join('\n'), /three processes overlap/);
  assert.deepEqual(groundFaults(svg).failures, []);
});

test('a person joined to a base ends at the foot of its front; joined to an outside system, is warned', () => {
  const value = scene([RUN], [READS, { from: 'analyst', to: 'base', verb: 'runs' }]);
  const { svg } = draw(value);
  assert.deepEqual(groundFaults(svg).failures, []);
  value.parts.push({ id: 'mail', place: 'behind' });
  value.flows.push({ from: 'analyst', to: 'mail', verb: 'sends' });
  assert.match(draw(value).warnings.join('\n'), /'analyst' is joined to the outside system 'mail'/);
});
