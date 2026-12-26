import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { edit, read, run, sampleDesign, write } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';
const REQUIREMENTS = [
  { id: 'R1', text: 'A user can export a report.', part: 'export-job' },
  { id: 'N2', text: 'A link lasts a week.' },
];

const mark = (folder, phrase) => edit(folder, 'text.json', (text) => { text.sections[0].body.push({ para: phrase }); });
const built = (folder) => {
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return read(folder, 'page.html');
};
const required = (phrase = 'It {{runs later|R1+N2}}.') => {
  const folder = sampleDesign();
  write(folder, 'requirements.json', JSON.stringify(REQUIREMENTS));
  mark(folder, phrase);
  return folder;
};

test('a marked phrase carries the ids and texts, and lights its part', () => {
  const page = built(required());
  assert.ok(page.includes('data-ref="R1: A user can export a report.\nN2: A link lasts a week." data-about="export-job">runs later<'));
});

test('without requirements.json a mark is an error', () => {
  const folder = sampleDesign();
  mark(folder, 'It {{runs later|R1}}.');
  const result = run(['build', folder]);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /\{\{\.\.\.\}\} needs requirements\.json/);
});

test('an unknown id fails and an id with no mark warns', () => {
  const unknown = required('It {{runs later|R9}}.');
  assert.match(run(['build', unknown]).stderr, /'R9' is not in requirements\.json/);
  assert.match(run(['check', unknown]).stdout, /fail {4}requirements[\s\S]*'R9' is not in requirements\.json/);
  const unused = required('It {{runs later|R1}}.');
  built(unused);
  const checked = run(['check', unused]);
  assert.equal(checked.status, 0, checked.stdout);
  assert.match(checked.stdout, /warn {4}requirements[\s\S]*'N2' has no mark/);
});

test('a requirement with a part the drawing lacks, a repeated id or an unknown key fails', () => {
  for (const [requirements, cause] of [
    [[{ id: 'R1', text: 'a', part: 'gone' }], /'gone' is not in the drawing/],
    [[{ id: 'R1', text: 'a' }, { id: 'R1', text: 'b' }], /the id 'R1' repeats/],
    [[{ id: 'R1', text: 'a', owner: 'b' }], /unknown key 'owner'/],
  ]) {
    const folder = required('It {{runs|R1}}.');
    write(folder, 'requirements.json', JSON.stringify(requirements));
    assert.match(run(['build', folder]).stderr, cause);
  }
});

test('the first whole word in each section is expanded, outside code and links', () => {
  const folder = sampleDesign();
  write(folder, 'glossary.json', '{"SOC": "soil organic carbon"}');
  write(folder, 'text.json', JSON.stringify({ sections: [
    { id: 'one', title: 'One', body: [
      { para: 'The `SOC` column, [SOC here](#two), SOCKS and then SOC and SOC again.' },
    ] },
    { id: 'two', title: 'Two', body: [{ para: 'SOC once more.' }, { para: 'And SOC.' }] },
  ] }));
  const page = built(folder);
  const expanded = [...page.matchAll(/data-ref="soil organic carbon">SOC<\/span>(.{0,10})/g)].map((found) => found[1]);
  assert.deepEqual(expanded, [' and SOC a', ' once more']);
  assert.ok(page.includes('<code>SOC</code>'));
  assert.ok(page.includes('>SOC here</a>'));
});

test('the tip shows on hover and on focus, inside the window, also in a drawer', { skip }, () => withChrome(async (newPage) => {
  const folder = required();
  write(folder, 'glossary.json', '{"export": "a copy of a report as a file, made on request"}');
  built(folder);
  const page = await newPage({ width: 390, height: 844 });
  await page.goto(join(folder, 'page.html'));
  const shown = (event, selector) => page.evaluate(`(() => {
    const phrase = [...document.querySelectorAll(${JSON.stringify(selector)})].pop();
    if ('${event}' === 'focus') phrase.focus();
    else phrase.dispatchEvent(new PointerEvent('pointerover', {bubbles: true}));
    const tip = document.getElementById('tip'), box = tip.getBoundingClientRect();
    return {text: tip.hidden ? '' : tip.textContent, inside: box.left >= 0 && box.right <= 390,
      sideways: document.documentElement.scrollWidth > 390, within: tip.parentElement.tagName}; })()`);
  const requirement = await shown('hover', '[data-about][data-ref]');
  assert.match(requirement.text, /^R1: A user can export a report\.\nN2/);
  assert.deepEqual([requirement.inside, requirement.sideways], [true, false]);
  assert.match((await shown('focus', '.term:not([data-about])')).text, /a copy of a report/);
  await page.evaluate(`document.querySelector('button[data-drawer]').click()`);
  await page.evaluate(`document.querySelector('#drawer-body').insertAdjacentHTML('beforeend', '<span data-ref="in here">x</span>')`);
  assert.equal((await shown('hover', '#drawer-body [data-ref]')).within, 'DIALOG');
  assert.deepEqual(page.errors, []);
}));

test('a term in both `affects` and `context` of a question is explained where it is read first', () => {
  const folder = sampleDesign();
  write(folder, 'glossary.json', '{"CSV": "comma-separated values"}');
  edit(folder, 'text.json', (text) => {
    text.sections[0].body = [{ question: 'Which form?', affects: 'The CSV file.', context: 'A CSV opens anywhere.',
      options: [{ label: 'One' }, { label: 'Two' }] }];
  });
  assert.match(built(folder), /<b>Affects<\/b> The <span class="term"[^>]*>CSV<\/span> file\.<\/p>\s*<p>A CSV opens/);
});
