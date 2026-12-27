// Phases: the words of a scene that say in which step each thing is built.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { edit, run, sampleDesign } from './support.js';

const sample = JSON.parse(readFileSync(new URL('../sample/scene.json', import.meta.url), 'utf8'));
const NAMES = [{ name: 'Export to a file' }, { name: 'Send the link' }];
/** The sample with its job built in phase 1 and grown in 2, and the analyst served from 2. */
function phased(change = () => {}) {
  const scene = structuredClone(sample);
  scene.phases = structuredClone(NAMES);
  scene.parts[1].phase = [1, 2];
  scene.parts[3].phase = 2;
  change(scene);
  return scene;
}
const faulted = (change, message) => assert.throws(() => loadScene(phased(change)), message);

test('a phase is read for every part, process and line', () => {
  const { phased: found } = loadScene(phased());
  assert.deepEqual(found.of.get('export-job'), [1, 2]);
  assert.deepEqual(found.of.get('export'), [1], 'a process takes the latest first phase of what it uses');
  assert.equal(found.line('export-job', 'files'), 1);
  assert.equal(found.line('analyst', 'export-job'), 2, 'the later of its ends');
  assert.equal(found.line('files', 'worker'), 0, 'here already');
});

test('a scene without phases carries none', () => {
  assert.equal(loadScene(structuredClone(sample)).phased, undefined);
});

test('what is wrong with the phases is said', () => {
  faulted((s) => { s.phases = [NAMES[0]]; }, /2 to 5/);
  faulted((s) => { s.phases = [NAMES[0], NAMES[0]]; }, /two phases are named/);
  faulted((s) => { s.phases[0].name = 'x'.repeat(29); }, /1 to 28/);
  faulted((s) => { delete s.parts[1].phase; }, /is not built and has no 'phase'/);
  faulted((s) => { s.parts[2].phase = 1; }, /does not build it/);
  faulted((s) => { s.parts[1].phase = [2, 1]; }, /rising list/);
  faulted((s) => { s.parts[1].phase = 3; }, /from 1 to 2/);
  faulted((s) => { s.flows[1].phase = 2; }, /not later than both its ends/);
  faulted((s) => { s.views[0].items[0].phase = 1; }, /not later than 'export-job'/);
  faulted((s) => { s.phases.push({ name: 'Empty' }); }, /has no part, process or line/);
  faulted((s) => { delete s.phases; }, /no 'phases'/);
});

test('a later flow and a later item of a view are taken', () => {
  const { phased: found } = loadScene(phased((s) => { s.flows[0].phase = 2; s.views[0].items[0].phase = 2; }));
  assert.equal(found.line('export-job', 'files'), 2);
});

test('without the perspective they are not drawn, and said so', () => {
  const warnings = [];
  const scene = loadScene(phased(), warnings);
  const svg = renderScene(scene, {}, warnings);
  assert.ok(!svg.includes('data-phase'));
  assert.ok(warnings.some((w) => /without "look": "perspective".*'phases'/.test(w)), warnings.join('\n'));
});

/** The sample as a built folder under the perspective, its stops as given. */
function folder(pictures, change) {
  const made = sampleDesign();
  edit(made, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  edit(made, 'scene.json', () => phased(change));
  edit(made, 'text.json', (text) => {
    text.sections.forEach((section, i) => { if (pictures[i]) section.picture = pictures[i]; });
  });
  return made;
}

test('a phase stop lights nothing else, and stays inside the phases', () => {
  const beside = run(['build', folder([{ phase: 1, lit: ['files'] }])]);
  assert.match(beside.stderr, /section 'overview': a picture with 'phase'.*take 'lit' out/);
  const beyond = run(['build', folder([{ phase: 3 }])]);
  assert.match(beyond.stderr, /section 'overview', picture: 'phase' is 3 and the design has 2/);
  const none = sampleDesign();
  edit(none, 'text.json', (text) => { text.sections[0].picture = { phase: 1 }; });
  assert.match(run(['build', none]).stderr, /section 'overview'.*no phases/);
});
