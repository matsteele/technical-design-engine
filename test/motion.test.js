import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { MESSAGES, checkPage } from '../src/full.js';
import { loadScene } from '../src/load.js';
import { turnStyle } from '../src/motion.js';
import { edit, mutate, read, run, sampleDesign, write } from './support.js';

const skip = !findChrome() && 'no Chrome on this machine';

/** The sample with a tool on the part its one process uses, and a stop for the process and one for the part. */
function turningDesign(look) {
  const folder = sampleDesign();
  edit(folder, 'scene.json', (scene) => { Object.assign(scene.parts[1], { mark: 'tool', motion: 'turn' }); });
  if (look) edit(folder, 'design.json', (config) => ({ ...config, look }));
  write(folder, 'text.json', JSON.stringify({ sections: [
    { id: 'all', title: 'All', picture: { lit: ['export-job'] }, body: [{ para: 'One.' }] },
    { id: 'work', title: 'Work', picture: { lit: ['export', 'export-job'] }, body: [{ para: 'Two.' }] },
  ] }));
  return folder;
}

function built(folder) {
  const result = run(['build', folder]);
  assert.equal(result.status, 0, result.stderr);
  return read(folder, 'page.html');
}

const PLAYING = `[...document.querySelectorAll('[data-turn]')].map((mark) => [
  mark.closest('#stage') ? 'stage' : 'still', mark.getAnimations().length])`;

test('motion is turn, needs a mark, and warns where no process uses the part', () => {
  const part = { id: 'a', place: 'own', mark: 'tool', motion: 'turn' };
  const warnings = [];
  loadScene({ parts: [part] }, warnings);
  assert.match(warnings.join('\n'), /no process uses 'a', so its mark never turns/);
  assert.throws(() => loadScene({ parts: [{ ...part, motion: 'spin' }] }), /motion 'spin'/);
  assert.throws(() => loadScene({ parts: [{ id: 'a', place: 'own', motion: 'turn' }] }), /no mark to turn/);
});

test('a turning mark is named only at the stops whose subject is a process that uses its part', () => {
  const svg = ['run', 'other'].map((id) => `<g id="part-${id}" class="proc" data-place="process">`).join('')
    + '<g class="art" data-turn="a" data-turn-by="run" style="transform-origin:1px 2px">';
  const stops = [{ id: 'one', lit: ['a'] }, { id: 'two', lit: ['run', 'a'] }, { id: 'three', lit: ['run', 'other'] }];
  const style = turnStyle(svg, stops);
  assert.match(style, /data-stop="two"\] \.drawing \[data-turn="a"\]\{animation:design-turn 1\.8s/);
  assert.doesNotMatch(style, /data-stop="(one|three)"/);
  assert.match(style, /prefers-reduced-motion:no-preference/);
  assert.equal(turnStyle(svg, stops.slice(0, 1)), '');
});

for (const look of [undefined, 'perspective']) {
  test(`the tool turns at its process's stop only, and passes the browser checks (${look ?? 'plain'})`, { skip },
    async () => {
      const page = built(turningDesign(look));
      assert.match(page, /#stage\[data-stop="work"\] \.drawing \[data-turn="export-job"\]/);
      const found = await checkPage(page, { windows: [[1440, 900]] });
      const motion = found.find((entry) => entry.name === 'motion');
      assert.deepEqual(motion.failures, []);
      assert.ok(motion.looked);
    });
}

test('motion: a tool that plays at another stop, or does not play at its own, fails', { skip }, async () => {
  const page = built(turningDesign());
  for (const [to, what] of [['data-stop="all"', /turns at|stands still/], ['data-stop="nowhere"', /stands still/]]) {
    const changed = mutate(page, 'data-stop="work"]', `${to}]`);
    const motion = (await checkPage(changed, { windows: [[1440, 900]] })).find((entry) => entry.name === 'motion');
    assert.equal(motion.status, 'fail');
    assert.ok(motion.failures.every((line) => line.startsWith(MESSAGES.motion)));
    assert.match(motion.failures.join('\n'), what);
  }
});

test('the tool stands still in Scan, under reduced motion and in a drawing on its own', { skip }, async () => {
  const folder = turningDesign();
  built(folder);
  assert.doesNotMatch(read(folder, 'made/drawing.svg'), /design-turn/);
  await withChrome(async (newPage) => {
    for (const reducedMotion of [false, true]) {
      const page = await newPage({ width: 1440, height: 900, reducedMotion });
      await page.goto(join(folder, 'page.html'));
      await page.evaluate(`document.querySelector('[data-mode="scroll"]').click();
        document.getElementById('work').scrollIntoView({ behavior: 'instant' });
        new Promise((done) => setTimeout(done, 500))`);
      const playing = await page.evaluate(PLAYING);
      assert.ok(playing.some(([where]) => where === 'stage'));
      assert.deepEqual(playing.filter(([, count]) => count), reducedMotion ? [] : [['stage', 1]]);
      await page.close();
    }
  });
});
