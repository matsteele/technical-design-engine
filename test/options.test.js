import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { edit, read, run, sampleDesign } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

function built(change = () => {}) {
  const folder = sampleDesign();
  edit(folder, 'text.json', change);
  assert.equal(run(['build', folder]).status, 0);
  return folder;
}
const sourced = (option) => (data) => { data.sections[1].body[0].options[option].source = 'the planning note'; };

test('the suggested option says its source in place of the bare mark', () => {
  const page = read(built(sourced(0)), 'page.html');
  assert.match(page, /<li class="suggested-by">.*\(suggested by the planning note\)<\/span><\/li>/);
  assert.match(read(built(), 'page.html'), /<li class="suggested">/);
});

test('a source on another option fails the check', () => {
  const folder = built(sourced(1));
  assert.match(run(['check', folder]).stdout, /fail {4}questions[\s\S]*not suggested has a source/);
});

test('options start closed, open on click and in print, and a filter leaves them closed', { skip }, async () => {
  const folder = built();
  await withChrome(async (newPage) => {
    const page = await newPage({ width: 1440, height: 900 });
    await page.goto(join(folder, 'page.html'));
    await page.evaluate('new Promise((done) => setTimeout(done, 200))');
    const look = () => page.evaluate(`(() => { const q = document.querySelector('#text .question');
      const list = q.querySelector('ol'), button = q.querySelector('button');
      return [list.getClientRects().length > 0, button.textContent, button.getAttribute('aria-expanded'), button.hidden]; })()`);
    const click = (selector) => page.evaluate(`document.querySelector('${selector}').click()`);
    const fire = (name) => page.evaluate(`dispatchEvent(new Event('${name}'))`);
    const closed = [false, '\u25B8 2 options', 'false', false];
    assert.deepEqual(await look(), closed);
    await click('[data-filter="input"]');
    assert.deepEqual(await look(), closed);
    await click('#text .question button');
    assert.deepEqual(await look(), [true, '\u25BE 2 options', 'true', false]);
    await click('#text .question button');
    await fire('beforeprint');
    assert.deepEqual((await look()).filter((_, i) => i !== 1), [true, 'true', true]);
    await fire('afterprint');
    assert.deepEqual(await look(), closed);
    await page.call('Emulation.setScriptExecutionDisabled', { value: true });
    await page.goto(join(folder, 'page.html'));
    const shown = await page.call('Runtime.evaluate', { returnByValue: true,
      expression: "[document.querySelector('#text .question ol').getClientRects().length > 0, !document.querySelector('#text .question button')]" });
    assert.deepEqual(shown.result.value, [true, true]);
  });
});

test('a question shows its source as a point does, and the words check reads it', () => {
  const folder = built((data) => { data.sections[1].body[0].source = 'A very old note'; });
  assert.match(read(folder, 'page.html'), /<strong><span data-ref="A very old note">How long is a file kept\?<\/span><\/strong>/);
  assert.match(run(['check', folder]).stdout, /fail {4}words[\s\S]*data, a question, source: 'very'/);
});
