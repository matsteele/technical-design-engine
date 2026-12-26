import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateFile } from '../src/schema.js';
import { renderText } from '../src/text.js';

const sample = () => JSON.parse(readFileSync(new URL('../sample/text.json', import.meta.url), 'utf8'));
const render = (data, states = new Map()) => renderText([{ name: 'text.json', data }], states);
const section = (body) => ({ sections: [{ id: 's', title: 'S', body }] });

test('the sample is valid and every item type renders', () => {
  assert.deepEqual(validateFile(sample(), 'text.json'), []);
  const { sections, templates } = render(sample());
  for (const markup of ['<ul class="points">', 'data-mark="input sme"', '<div class="question">', 'class="suggested"',
    '<h3>', '<ol>', '<caption>', '<p>', 'data-drawer="1"', 'data-part="worker"', 'data-ref="Planning note, section 2"',
    'id="overview/p-new"', 'data-about="export-job worker"', '<code>download_url</code>']) {
    assert.ok(sections.includes(markup), markup);
  }
  assert.match(templates, /<template id="drawer-2"><h2>Why<\/h2>/);
});

test('the question labels print as written', () => {
  const { sections } = render(sample());
  for (const label of ['<b>Affects</b> ', 'Read: ', 'Until decided: ', 'Settled by: ']) assert.ok(sections.includes(label), label);
});

test('the first sentence is the bold lead', () => {
  const { sections } = render(section([{ text: 'Version 1.2 is out. It is new.' }]));
  assert.ok(sections.includes('<strong>Version 1.2 is out.</strong> It is new.'));
});

test('an unknown key names the file and the section', () => {
  const [error] = validateFile(section([{ text: 'a', colour: 'red' }]), 'text.json');
  assert.equal(error, "text.json, section 's': unknown key 'colour' in a point");
});

test('markup that does not parse and unsafe links are errors', () => {
  for (const text of ['{{export|R1}}', '[x](javascript:alert)', '[[phrase]]']) {
    assert.ok(validateFile(section([{ text }]), 'text.json').length, text);
  }
});

test('a string cannot add markup', () => {
  const { sections } = render(section([{ text: '<script>x</script> "q" [a](https://tracker.example/"onclick=1)' }]));
  assert.ok(!sections.includes('<script>'));
  assert.ok(sections.includes('&#60;script&#62;'));
  assert.ok(!sections.includes('"onclick'));
});

test('a state phrase takes its state and address from states.json', () => {
  const states = new Map([['DEMO-1', { state: 'exists', url: 'https://tracker.example/DEMO-1' }]]);
  const { sections } = render(section([{ text: '[[The job|DEMO-1]] is built.' }]), states);
  assert.ok(sections.includes('data-state="exists" data-issue="DEMO-1" href="https://tracker.example/DEMO-1">The job</a>'));
});
