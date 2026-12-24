// The process layer in the page: a stop opens a part or shows the process over it, not both.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { writeShop } from './shop.js';
import { run, temporary } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';
const VIEW = { id: 'list', of: 'workshop', form: 'layers', items: [{ id: 'one', name: 'One sheet' }] };
const stop = (id, picture) => ({ id, title: id, picture, body: [{ text: `The ${id} stop.`, about: ['workshop'] }] });

/** What of the process 'fix' the stage shows: its plate, its legs, the line it hands on by and its note. */
const SHOWN = `Object.fromEntries(Object.entries({
  plate: 'g[data-part="fix"]', legs: 'g.leg[data-from="fix"]', note: 'text[data-from="fix"]',
  word: 'g.leg[data-from="fix"] text',
}).map(([name, selector]) => [name, [...document.querySelectorAll('#stage svg ' + selector)]
  .filter((e) => !e.closest('.away')).length]))`;

test('a part\'s view under an unlit plate takes the plate, its legs, its word and its note away', { skip }, () => withChrome(
  async (newPage) => {
    const folder = writeShop(join(temporary(), 'shop'), (scene, sections) => {
      scene.views = [structuredClone(VIEW)];
      delete scene.layout;
      scene.processes[0].to = 'workshop';
      sections.splice(0, sections.length, stop('whole', {}), stop('opened', { open: ['list'] }),
        stop('both', { open: ['list'], lit: ['fix'] }));
    });
    assert.equal(run(['build', folder]).status, 0);
    const page = await newPage({ width: 1440, height: 900, reducedMotion: true });
    await page.goto(join(folder, 'page.html'));
    await page.evaluate(`document.querySelector('[data-mode="scroll"]').click()`);
    const at = async (id) => {
      await page.evaluate(`document.getElementById('${id}').scrollIntoView({ behavior: 'instant', block: 'start' })`);
      await page.evaluate('new Promise((done) => setTimeout(done, 500))');
      return page.evaluate(SHOWN);
    };
    const whole = { plate: 1, legs: 2, note: 1, word: 1 };
    assert.deepEqual(await at('whole'), whole);
    assert.deepEqual(await at('opened'), { plate: 0, legs: 0, note: 0, word: 0 });
    assert.deepEqual(await at('both'), whole); // lit: the plate stays, and the view stands beside it
    assert.deepEqual(page.errors, []);
  }));
