import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edit, run, sampleDesign, write } from './support.js';

const question = (more = {}) => ({
  question: 'How long is a report kept?', id: 'q-retention', affects: 'storage',
  options: [{ label: 'Seven days', suggested: true, source: 'the plan', leads_to: 'A sweep.' }, { label: 'For ever', leads_to: 'Cost.' }],
  ...more,
});
const sections = (body = [question()]) => ({ sections: [{ id: 'data', title: 'Data', opener: 'What is kept.', body }] });

function designed(settings, text = sections()) {
  const folder = sampleDesign();
  write(folder, 'text.json', JSON.stringify(text));
  edit(folder, 'design.json', (config) => ({ ...config, ...settings }));
  run(['build', folder]);
  return folder;
}
const check = (folder) => run(['check', folder]).stdout;

const KEPT = { must_keep: { sections: ['data'], questions: ['data/q-retention'] } };

test('what must_keep names and is there passes, and without the setting nothing is added', () => {
  assert.match(check(designed(KEPT)), /pass {4}kept {9}2 addresses/);
  assert.doesNotMatch(check(designed({})), /kept|required/);
});

test('a section or question that is gone fails unless moved names it', () => {
  const gone = check(designed({ must_keep: { sections: ['old'], questions: ['data/q-old'] } }));
  assert.match(gone, /the section 'old' is gone/);
  assert.match(gone, /the question 'data\/q-old' is gone/);
  const moved = { moved: { old: 'data', 'data/q-old': 'data/q-retention' } };
  assert.match(check(designed({ must_keep: { sections: ['old'], questions: ['data/q-old'] }, ...moved })), /pass {4}kept/);
});

test('a question that became a point fails, at its own address or where it moved', () => {
  const point = { text: 'A report is kept for seven days.', id: 'q-retention' };
  assert.match(check(designed(KEPT, sections([point]))), /'data\/q-retention' is now a point/);
  const renamed = { ...point, id: 'kept' };
  const moved = designed({ ...KEPT, moved: { 'data/q-retention': 'data/kept' } }, sections([renamed]));
  assert.match(check(moved), /'data\/q-retention' is now a point/);
});

const REQUIRE = {
  section: ['opener'], question: ['question', 'affects'], option: ['leads_to'], suggested: ['source'],
};

test('require passes a full design and names each empty field', () => {
  assert.match(check(designed({ require: REQUIRE })), /pass {4}required {5}6 fields/);
  const bare = sections([question({ question: 'Retention', affects: ' ', options: [{ label: 'A', suggested: true }, { label: 'B' }] })]);
  delete bare.sections[0].opener;
  const out = check(designed({ require: REQUIRE }, bare));
  for (const message of [/the section has no 'opener'/, /has no question mark at its end/, /has no 'affects'/,
    /the option "B" has no 'leads_to'/, /the option "A" has no 'source'/]) assert.match(out, message);
});

test('an exception needs its reason and one that excuses nothing fails', () => {
  const bare = sections();
  delete bare.sections[0].opener;
  const excused = { ...REQUIRE, except: { data: 'opens on its question' } };
  assert.match(check(designed({ require: excused }, bare)), /pass {4}required/);
  assert.match(check(designed({ require: excused })), /the exception at 'data' excuses nothing/);
});

test('a wrong setting is said', () => {
  const wrong = [
    [{ require: { section: ['openr'] } }, /a section has no field 'openr'/],
    [{ require: { point: ['lead'] } }, /unknown 'point'/],
    [{ require: { section: ['opener'], except: { data: '' } } }, /each with its reason/],
    [{ must_keep: { questions: ['q-retention'] } }, /named as section\/id/],
    [{ must_keep: ['data'] }, /'must_keep' is/],
  ];
  for (const [settings, message] of wrong) assert.match(run(['check', designed(settings)]).stderr, message);
});
