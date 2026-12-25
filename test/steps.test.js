import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateFile } from '../src/schema.js';
import { renderText } from '../src/text.js';
import { edit, read, run, sampleDesign, write } from './support.js';

const file = (steps) => ({ sections: [{ id: 's', title: 'S', body: [{ steps }] }] });
const render = (steps) => renderText([{ name: 'text.json', data: file(steps) }], new Map()).sections;

test('strings render as before', () => {
  assert.ok(render(['One.', 'Two.']).includes('<ol>\n<li>One.</li>\n<li>Two.</li>\n</ol>'));
});

test('a step may be a point with its own body and its written number', () => {
  const html = render([{ step: 4, id: 'write', text: 'Write the file. Then keep it.', sub: ['One for each.'] }, 'Send it.']);
  assert.ok(html.includes('<li value="4" id="s/write"><strong>Write the file.</strong> Then keep it.'), html);
  assert.ok(html.includes('<li>One for each.</li>'));
  assert.ok(html.includes('<li>Send it.</li>'));
});

test('a step takes no unknown key and a whole number', () => {
  for (const step of [{ step: 0, text: 'a' }, { step: 1.5, text: 'a' }, { step: '2', text: 'a' }, { text: 'a', question: 'b' }, {}]) {
    assert.ok(validateFile(file([step]), 'text.json').length, JSON.stringify(step));
  }
});

/** The steps check on the sample with two grouped files, each a list of steps for each of its stops. */
function numbered(...groups) {
  const folder = sampleDesign();
  groups.forEach((lists, g) => {
    const sections = lists.map((steps, i) => ({ id: `n${g}-${i}`, title: 'N', body: [{ steps }] }));
    write(folder, `n${g}.json`, JSON.stringify({ group: `Group ${g}`, sections }));
    edit(folder, 'design.json', (config) => ({ ...config, text: [...config.text, `n${g}.json`] }));
  });
  run(['build', folder]);
  run(['check', folder]);
  return JSON.parse(read(folder, 'made/checks.json')).results.find((entry) => entry.name === 'steps');
}
const at = (step) => ({ step, text: `Step ${step}.` });

test('a sequence goes on across the stops of a group, and each group counts for itself', () => {
  assert.equal(numbered([[at(1), 'b'], [at(3), 'd'], ['an unnumbered list'], [at(5)]], [[at(1)]]).status, 'pass');
});

test('a gap and a repeat inside a group fail', () => {
  const gap = numbered([[at(1)], [at(3)]]);
  assert.equal(gap.status, 'fail');
  assert.match(gap.failures[0], /section 'n0-1': step 3 follows step 1 in group 'Group 0': write 2/);
  assert.match(numbered([[at(1), 'b'], [at(2)]]).failures[0], /step 2 follows step 2/);
  assert.match(numbered([[at(1), at(3)]]).failures[0], /step 3 follows step 1/);
});

test('a written number needs the list before it, plain or numbered', () => {
  const plain = ['a', 'b', 'c'];
  assert.match(numbered([plain, [at(5)]]).failures[0], /section 'n0-1': step 5 follows step 3 .*: write 4/);
  assert.match(numbered([plain, [at(2)]]).failures[0], /step 2 follows step 3 .*number it once/);
  assert.match(numbered([[at(5)]]).failures[0], /step 5 has no step before it in group 'Group 0': write 1/);
  assert.equal(numbered([plain, [at(4)]]).status, 'pass');
  assert.equal(numbered([[at(1), 'b'], plain, [at(3)]]).status, 'pass');
  assert.equal(numbered([plain, [at(4)]], [[at(4)]]).status, 'fail');
});

test('a list that starts again at 1 is a new sequence', () => {
  assert.equal(numbered([[at(1), 'b'], [at(1)], [at(2)]]).status, 'pass');
});
