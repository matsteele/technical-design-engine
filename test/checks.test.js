import { test } from 'node:test';
import assert from 'node:assert/strict';
import { drawnDesign, edit, read, run, sampleDesign, wideDrawing, write } from './support.js';

function checked(change = () => {}, { build = true } = {}) {
  const folder = sampleDesign();
  change(folder);
  if (build) run(['build', folder]);
  const result = run(['check', folder]);
  const report = JSON.parse(read(folder, 'made/checks.json'));
  const status = Object.fromEntries(report.results.map((entry) => [entry.name, entry.status]));
  return { ...result, status, report };
}

const text = (change) => (folder) => edit(folder, 'text.json', change);
const paragraph = (para) => text((data) => { data.sections[2].body.push({ para }); });

test('every check passes on the sample', () => {
  const result = checked();
  assert.equal(result.status.schema, 'pass');
  assert.deepEqual(Object.values(result.status).filter((status) => status !== 'pass'), []);
  assert.match(result.stdout, /NOT RUN: 8 browser checks\n$/);
});

const FAILURES = [
  ['schema', text((data) => { data.sections[0].colour = 'red'; })],
  ['parts', paragraph('The ((export job|nothing)) runs.')],
  ['parts', text((data) => { data.sections[1].picture.open = ['export-job']; })],
  ['svg', (folder) => {
    write(folder, 'drawing.svg', '<svg viewBox="0 0 1 1"><script/></svg>');
    edit(folder, 'design.json', (config) => ({ ...config, drawing: 'drawing.svg' }));
  }],
  ['words', paragraph('This is very fast.')],
  ['words', paragraph('Fast \u2014 and small.')],
  ['words', (folder) => edit(folder, 'design.json', (config) => ({ ...config, ban: ['analyst'] }))],
  ['ids', text((data) => { data.sections[2].id = 'data'; })],
  ['links', paragraph('See [this](#data/p-gone).')],
  ['keys', (folder) => {
    write(folder, 'states.json', '{"DEMO-1": {"state": "exists"}}');
    paragraph('DEMO-1 is built.')(folder);
  }],
  ['states', paragraph('[[It|DEMO-9]] is built.')],
  ['states', (folder) => write(folder, 'states.json', '{"DEMO-1": {"state": "done"}}')],
  ['questions', text((data) => { data.sections[1].body[0].options.reverse(); })],
  ['questions', text((data) => { data.sections[1].body[0].options.length = 1; })],
];

FAILURES.forEach(([name, change], i) => {
  test(`${name} fails on its changed fixture (${i + 1})`, () => {
    const result = checked(change);
    assert.equal(result.status[name], 'fail', result.stdout);
    assert.equal(result.code ?? result.signal, null);
  });
});

test('fresh fails on a page that is behind its sources', () => {
  const folder = sampleDesign();
  run(['build', folder]);
  paragraph('One more line.')(folder);
  const result = run(['check', folder]);
  assert.equal(result.status, 1);
  assert.match(result.stdout, /fail {4}fresh/);
});

test('words leaves code alone', () => {
  assert.equal(checked(paragraph('The `very_fast` flag.')).status.words, 'pass');
});

test('pictures warns and never fails', () => {
  const result = checked(text((data) => { data.sections[1].picture = data.sections[0].picture; }));
  assert.equal(result.status.pictures, 'warn');
  assert.match(result.stdout, /same picture as 'overview'/);
});

test('a text with no question says so and exits 0', () => {
  const folder = sampleDesign();
  edit(folder, 'text.json', (data) => { data.sections[1].body.shift(); data.sections[1].picture = {}; });
  run(['build', folder]);
  const result = run(['check', folder]);
  assert.equal(result.status, 0, result.stdout);
  assert.match(result.stdout, /questions +0, none in the text/);
});

test('the keys under x are listed with a count', () => {
  const result = checked(text((data) => { data.x = { owner: 1 }; data.sections[0].x = { owner: 2, tag: 3 }; }));
  assert.match(result.stdout, /keys under x: owner 2, tag 1/);
});

test('words reads a whole string, so no inline form splits a banned phrase', () => {
  const split = ['a silver [bullet](#data)', 'a ((silver|worker)) bullet', 'a [[silver|DEMO-1]] bullet', 'a silver {{bullet|R1}}',
    'Not silver. bullet'];
  for (const kind of ['para', 'text']) {
    for (const phrase of split) {
      const result = checked((folder) => {
        write(folder, 'states.json', '{"DEMO-1": {"state": "exists"}}');
        write(folder, 'requirements.json', '[{"id": "R1", "text": "A user can export."}]');
        edit(folder, 'design.json', (config) => ({ ...config, ban: ['silver bullet', 'silver. bullet'] }));
        text((data) => { data.sections[2].body.push({ [kind]: `It is ${phrase} here.` }); })(folder);
      });
      assert.equal(result.status.words, 'fail', `${kind}: ${phrase}`);
    }
  }
});

test('words does not read across code', () => {
  const result = checked((folder) => {
    edit(folder, 'design.json', (config) => ({ ...config, ban: ['silver bullet'] }));
    paragraph('A silver `x` bullet.')(folder);
  });
  assert.equal(result.status.words, 'pass');
});

test('pictures warns of a part only where an opener or a lead sentence names it and the picture leaves it out', () => {
  const shown = (picture) => (data) => {
    data.sections[1].picture = picture;
    data.sections[1].body = [
      { text: 'The ((export job|export-job)) writes. It reads the ((job worker|worker)) too.' },
      { steps: [{ text: 'A step.', lead: 'The ((file store|files)) keeps it.' }] },
    ];
  };
  const bare = checked(text(shown({ lit: [] }))).stdout;
  assert.match(bare, /'data' names export-job, files, neither lit nor open/);
  assert.doesNotMatch(checked(text(shown({ view: ['export-job', 'files'] }))).stdout, /'data' names/);
  assert.doesNotMatch(checked(text(shown({ keep: ['export-job', 'files'] }))).stdout, /'data' names/);
});

test('pictures says in one line a stop which named parts an opened view may hide', () => {
  const opening = (picture) => text((data) => {
    data.sections[3].picture = { open: ['job'], ...picture };
    data.sections[3].body = [{ text: 'The job keeps the rows.', sub: ['((The analyst|analyst)) asks ((the store|files)).'] }];
  });
  const stdout = checked(opening({})).stdout;
  assert.match(stdout, /'job': 'analyst', 'files' may be hidden while 'job' is open: add them to `keep`/);
  assert.doesNotMatch(checked(opening({ keep: ['analyst'], lit: ['files'] })).stdout, /may be hidden/);
});

test('pictures names the word of a line that a stop framed closer may cut', () => {
  const line = '<g data-from="export-job" data-to="files"><line x1="400" y1="200" x2="1200" y2="200"/>'
    + '<text x="AT" y="180">writes</text></g>';
  const said = (picture, at = 730) => {
    const other = '<g id="part-other" data-box="100 400 50 50"></g>';
    const folder = drawnDesign(wideDrawing().replace('</svg>', () => `${line.replace('AT', at)}${other}</svg>`));
    edit(folder, 'text.json', (data) => { data.sections[0].picture = picture; });
    run(['build', folder]);
    return run(['check', folder]).stdout;
  };
  const cut = /'first': the word 'writes' of export-job>files may be cut: add 'files' to `view`/;
  assert.match(said({ view: ['export-job'], lit: ['export-job'] }), cut);
  assert.doesNotMatch(said({ view: ['export-job', 'files'] }), /may be cut/);
  assert.doesNotMatch(said({ lit: ['export-job>files'] }), /may be cut/);
  assert.match(said({ view: ['other'], lit: ['export-job>files'] }), /add 'export-job', 'files' to `view`/);
  // Wholly off the frame: said of a lit line only, which the case above with both ends out is.
  assert.doesNotMatch(said({ view: ['export-job'], lit: ['export-job'] }, 800), /may be cut/);
  assert.match(said({ view: ['export-job'], lit: ['export-job>files'] }, 800), cut);
});
