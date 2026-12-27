// Phases: the words of a scene that say in which step each thing is built.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { findChrome, withChrome } from '../src/browser.js';
import { loadScene } from '../src/load.js';
import { phaseColourFaults } from '../src/phase-check.js';
import { colourFaults, contrast, phaseColours } from '../src/phase-colours.js';
import { labDistance } from '../src/phase-distance.js';
import { renderScene } from '../src/scene.js';
import { beadOn } from '../src/turned-paint.js';
import { betweenRoutes } from '../src/turned-routes.js';
import { faults } from '../src/turned-words.js';
import { edit, gives, read, run, sampleDesign } from './support.js';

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

test('two stops of different phases are two pictures, and neither is empty', () => {
  const made = folder([{ phase: 1, keep: [] }, { phase: 2, keep: [] }]);
  assert.equal(run(['build', made]).status, 0);
  const result = run(['check', made]);
  assert.doesNotMatch(result.stdout, /same picture|is empty/);
});


const drawn = (change, strength = 1) => renderScene(loadScene(phased(change)), { look: 'perspective', strength }, []);
const group = (svg, id) => new RegExp(`<g id="part-${id}"[^>]*>`).exec(svg)[0];
const box = (svg, id) => /data-box="([^"]*)"/.exec(group(svg, id))[1].split(' ').map(Number);

test('a part with a phase stands on a numbered course for each, and is taller by them', () => {
  const svg = drawn();
  assert.match(svg, /<svg[^>]* data-phases="2"/);
  assert.match(group(svg, 'export-job'), /data-phase="1 2"/);
  assert.match(group(svg, 'analyst'), /data-phase="2"/);
  assert.doesNotMatch(group(svg, 'files'), /data-phase/);
  const part = svg.slice(svg.indexOf('<g id="part-export-job"'), svg.indexOf('<g id="part-analyst"'));
  for (const n of [1, 2]) assert.match(part, new RegExp(`<g class="course p${n}" data-phase="${n}">(<polygon[^>]*/>)+<path class="digit"`));
  const bare = renderScene(loadScene(structuredClone(sample)), { look: 'perspective', strength: 1 }, []);
  assert.ok(box(svg, 'export-job')[3] > box(bare, 'export-job')[3] + 15, 'two courses of 12');
});

test('a process has a tile, a later line a bead, a later item of a view a tile for its dot', () => {
  const svg = drawn((s) => { s.flows[0].phase = 2; s.views[0].items[0].phase = 2; });
  assert.match(svg, /<g id="part-export"[^>]*data-phase="1"/);
  assert.match(svg, /<g class="chip bead p2" data-phase="2"><circle/);
  assert.match(svg, /<g class="chip tile p2" data-phase="2">/);
  assert.match(svg, /<g class="line[^"]*" data-from="export-job" data-to="files" data-phase="2">/);
});

test('both drawings hold the same elements, so that one can move to the other', () => {
  const shape = (svg) => svg.match(/<[a-z]+/g).join('');
  assert.equal(shape(drawn(undefined, 0)), shape(drawn(undefined, 1)));
});

test('the key names each phase, and what no number means', () => {
  const svg = drawn();
  assert.match(svg, /class="key phase-key k1" data-n="1" role="img" aria-label="Phase 1: Export to a file"/);
  assert.match(svg, /No number: here already\./);
});

test('the sheet tells each thing how it stands at a phase stop, and lights nothing', () => {
  const made = folder([{ phase: 2 }, { phase: 1 }]);
  assert.equal(run(['sheet', made]).status, 0);
  const [second, first] = read(made, 'made/sheet.html').split('<article>').slice(1);
  assert.match(second, /<svg[^>]* data-phase-at="2"/);
  assert.match(second, /<g id="overview-part-export-job"[^>]*data-when="now"/);
  assert.match(second, /<g id="overview-part-export"[^>]*data-when="past"/);
  assert.match(first, /<g id="data-part-analyst"[^>]*data-when="later"/);
  assert.doesNotMatch(second, / class="(?:[^"]* )?lit(?: [^"]*)?"| class="way on"| data-rest="/);
});

test('the colours are #rrggbb from the theme, and a number reads on its colour', () => {
  const theme = ':root{--phase-2:#0a7a3a}@media (prefers-color-scheme:dark){:root{--phase-2:#58c98a}}';
  const [plain] = phaseColours(3);
  const [light] = phaseColours(3, theme);
  assert.equal(plain['--phase-2'], '#6c66cf', 'three phases use steps 1, 3 and 5');
  assert.equal(light['--phase-2'], '#0a7a3a');
  assert.notEqual(light['--phase-2-top'], plain['--phase-2-top']);
  for (const value of Object.values(light)) assert.match(value, /^#[0-9a-f]{6}$/);
  for (const scheme of phaseColours(3)) {
    for (const n of [1, 2, 3]) assert.ok(contrast(scheme[`--phase-${n}-later-ink`], scheme[`--phase-${n}-later`]) >= 4.5);
    assert.ok(contrast(scheme['--phase-later-ink'], scheme['--phase-later-front']) >= 4.5);
  }
  assert.match(colourFaults(theme.replaceAll('#0a7a3a', 'green'), 3)[0], /light: theme\.css writes --phase-2 as 'green'/);
});

test('check fails a phase colour that cannot be read or is taken, naming it and both numbers', () => {
  assert.equal(labDistance([50, 2.6772, -79.7751], [50, 0, -82.7485]).toFixed(4), '2.0425', 'a published pair of CIEDE2000');
  for (const count of [2, 3, 4, 5]) assert.deepEqual(phaseColourFaults('', count), [], `the defaults for ${count}`);
  const both = (css) => phaseColourFaults(`:root{${css}}@media (prefers-color-scheme:dark){:root{${css}}}`, 3);
  const says = (css, message) => assert.ok(both(css).some((fault) => message.test(fault)), `${css}: ${both(css).join('\n')}`);
  says('--phase-2:#777777;--phase-2-ink:#888888', /light: --phase-2-ink on --phase-2 is 1\.\d to 1; a number needs 4\.5/);
  says('--phase-2:#c25a00;--phase-2-ink:#ffffff', /light: --phase-2 is 0\.0 from --lit \(CIEDE2000\); it needs 10/);
  says('--phase-1:#30237f;--phase-2:#342a80', /light: --phase-1 is \d\.\d L\* from --phase-2; neighbours need 8/);
  says('--ink:#8a8a8a', /a name on the lit front of --phase-1 is \d\.\d to 1; it needs 4\.5/);
});

test('the check of a folder says it under contrast', () => {
  const made = folder([]);
  writeFileSync(join(made, 'theme.css'), ':root{--phase-2:#c25a00}@media (prefers-color-scheme:dark){:root{--phase-2:#c25a00}}');
  run(['build', made]);
  const checked = run(['check', made]);
  assert.equal(checked.status, 1);
  assert.match(checked.stdout, /contrast[\s\S]*--phase-2 is [\d.]+ from --lit/);
});

test('in the page a phase stop sets what stands how, and the key marks the phase', { skip: !findChrome() }, async () => {
  const made = folder([{ phase: 1 }, { phase: 2 }]);
  assert.equal(run(['build', made]).status, 0);
  await withChrome(async (open) => {
    const page = await open({ width: 1440, height: 900, reducedMotion: true });
    await page.goto(join(made, 'page.html'), '#scroll/data');
    const stage = `document.querySelector('#stage svg')`;
    await gives(page, `${stage}?.getAttribute('data-phase-at')`, '2');
    await gives(page, `[...${stage}.querySelectorAll('g[data-part]')].map((g) => [g.dataset.part, g.dataset.when ?? '']).filter(([, w]) => w)`,
      [['export-job', 'now'], ['analyst', 'now'], ['export', 'past']]);
    await gives(page, `document.querySelector('.phases [aria-current]').getAttribute('aria-label')`, 'Phase 2: Send the link');
    await gives(page, `${stage}.querySelectorAll('.lit').length`, 0);
    await page.evaluate(`document.querySelector('.phases [data-n="1"]').focus()`);
    await gives(page, `[...${stage}.querySelectorAll('g.lit-hover')].map((g) => g.dataset.part)`, ['export-job', 'export']);
    assert.deepEqual(page.errors, []);
  });
});

test('in a narrow window only the phase read or focused is named, and a tile hovered outlines its parts', { skip: !findChrome() }, async () => {
  const made = folder([{ phase: 1 }, { phase: 2 }]);
  run(['build', made]);
  await withChrome(async (open) => {
    const page = await open({ width: 390, height: 844, reducedMotion: true });
    await page.goto(join(made, 'page.html'), '#scroll/data');
    const names = `[...document.querySelectorAll('.legend .phases [data-n] .name')].map((e) => getComputedStyle(e).display !== 'none')`;
    await gives(page, names, [false, true]);
    await page.evaluate(`document.querySelector('.phases [data-n="1"]').focus()`);
    await gives(page, names, [true, true]);
    await page.evaluate('document.activeElement.blur()');
    const outlined = `document.querySelectorAll('#stage g.lit-hover').length`;
    const send = (type) => page.evaluate(`void document.querySelector('.phases [data-n="1"]').dispatchEvent(new MouseEvent('${type}'))`);
    await send('mouseenter');
    await gives(page, outlined, 2);
    await send('mouseleave');
    await gives(page, outlined, 0);
    assert.deepEqual(page.errors, []);
  });
});

test('the colours fade on the stage only, not in a still or with reduced motion, and print keeps them', { skip: !findChrome() }, async () => {
  const made = folder([{ phase: 1 }, { phase: 2 }]);
  run(['build', made]);
  const face = (under) => `getComputedStyle(document.querySelector('${under} .course.p1 polygon'))`;
  await withChrome(async (open) => {
    for (const [reducedMotion, seconds] of [[false, '0.8s'], [true, '0s']]) {
      const page = await open({ width: 1440, height: 900, reducedMotion });
      await page.goto(join(made, 'page.html'), '#scroll/data');
      await gives(page, `${face('#stage')}.transitionDuration.split(', ')[0]`, seconds);
      await gives(page, `${face('.still')}.transitionDuration.split(', ')[0]`, '0s');
      await page.call('Emulation.setEmulatedMedia', { media: 'print' });
      await gives(page, `${face('.still')}.fill`, 'rgb(48, 35, 127)');
      await gives(page, `document.querySelectorAll('.still svg[data-phase-at="2"] g.phase-key').length > 0`, true);
    }
  });
});

test('--phase-2 set alone recolours everything of phase 2 and nothing else', () => {
  const [plain] = phaseColours(3, '');
  const [own] = phaseColours(3, ':root{--phase-2:#0a7a3a}');
  const changed = Object.keys(plain).filter((name) => plain[name] !== own[name]);
  assert.deepEqual(changed, Object.keys(plain).filter((name) => /^--phase-2(-(?!ink$|mark)[a-z-]+)?$/.test(name)));
  assert.ok(changed.includes('--phase-2-front') && changed.includes('--phase-2-pipe') && changed.includes('--phase-2-later'), changed.join());
});

test('a design without phases has nothing of them in its drawing or page', () => {
  const made = sampleDesign();
  edit(made, 'design.json', (config) => ({ ...config, look: 'perspective' }));
  run(['build', made]);
  assert.doesNotMatch(read(made, 'made/drawing.svg'), /data-phase|data-ground|phase-key|class="course/);
  const page = read(made, 'page.html').replace(/<script[\s\S]*?<\/script>/g, '');
  assert.doesNotMatch(page, /data-phase|--phase-|--pool|\.phases\b/);
});

test('at a phase stop a word off the floor or on a slab has that halo', () => {
  const svg = drawn();
  const grounds = [...svg.matchAll(/<text class="small"[^>]*data-ground="([a-z]+)"/g)].map((found) => found[1]);
  assert.deepEqual([...new Set(grounds)].sort(), ['paper', 'slab'], 'the word past the floor and the one on a slab');
  assert.match(svg, /text\.small\[data-ground=paper\]\{stroke:var\(--paper/);
  assert.match(svg, /:has\(\.floor\.away\) text\.small:not\(\[data-ground=slab\]\)\{stroke:var\(--paper/, 'where `keep` takes the floor out');
  assert.match(svg, /text\.small\[data-ground=slab\]\{stroke:var\(--phase-dim-slab-top,/, 'no colour that a lit line sets');
});

test('a phase stop with keep holds the parts of its phase, in the page and in the sheet', { skip: !findChrome() }, async () => {
  const made = folder([{ phase: 2, keep: ['files'] }]);
  run(['build', made]);
  assert.equal(run(['sheet', made]).status, 0);
  const sheet = read(made, 'made/sheet.html').split('<article>')[1];
  for (const id of ['export-job', 'analyst']) assert.doesNotMatch(new RegExp(`<g id="overview-part-${id}"[^>]*>`).exec(sheet)[0], /away/);
  await withChrome(async (open) => {
    const page = await open({ width: 1440, height: 900, reducedMotion: true });
    await page.goto(join(made, 'page.html'), '#scroll/overview');
    await gives(page, `[...new Set([...document.querySelectorAll('#stage g[data-part]:not(.away)')].map((g) => g.dataset.part))].sort()`,
      ['analyst', 'export-job', 'files']);
  });
});

test('a double quote in the name of a phase builds', () => {
  const made = folder([], (scene) => { scene.phases[0].name = 'Fill the "bank"'; });
  const built = run(['build', made]);
  assert.equal(built.status, 0, built.stderr);
  assert.match(read(made, 'made/drawing.svg'), /aria-label="Phase 1: Fill the &quot;bank&quot;"/);
});

test('a mark on a lit top or tablet takes an ink that reads there, in both schemes', () => {
  for (const colours of phaseColours(3, '')) {
    for (const n of [1, 2, 3]) {
      for (const face of ['top', 'pipe']) assert.ok(contrast(colours[`--phase-${n}-mark`], colours[`--phase-${n}-${face}`]) >= 4.5, `${n} ${face}`);
    }
  }
  assert.match(drawn(), /\[data-phase-at="1"\] \[data-when=now\] g\.art\[data-on=top\] \*\{stroke:var\(--phase-1-mark,/);
});

test('check measures the names on what is here already, as a phase stop dims it', () => {
  for (const css of ['--slab-front:#9a958a', '--ground-drop:.5;--slab-front:#d5d0c4']) {
    const faults = phaseColourFaults(`:root{${css}}`, 2);
    assert.ok(faults.some((fault) => /^light: a name on --slab-front, dimmed at a phase stop, is \d\.\d to 1/.test(fault)), faults.join('\n'));
  }
  for (const colours of phaseColours(2, '')) {
    for (const face of ['floor', 'slab-front', 'context-front']) assert.ok(contrast(colours['--phase-dim-quiet'], colours[`--phase-dim-${face}`]) >= 4.5, face);
  }
});

test('a --ground-drop that is not a share from 0 to 0.5 is said, with what to write', () => {
  for (const value of ['dark', '15', '60%']) {
    const [first] = phaseColourFaults(`:root{--ground-drop:${value}}`, 2);
    assert.equal(first, `light: theme.css writes --ground-drop as '${value}': write a share from 0 to 0.5, such as .15 or 15%`);
  }
  for (const value of ['0', '.3', '15%']) assert.deepEqual(phaseColourFaults(`:root{--ground-drop:${value}}`, 2), [], value);
});

test('a process, base or person that is not built must say its phase too', () => {
  faulted((s) => { s.parts.find((p) => p.place === 'base').state = 'not-started'; }, /is not built and has no 'phase'/);
  faulted((s) => {
    const person = s.parts.find((p) => p.place === 'front');
    person.state = 'in-progress';
    delete person.phase;
  }, /is not built and has no 'phase'/);
  faulted((s) => {
    s.processes[0].state = 'not-started';
    s.processes[0].uses = ['worker'];
  }, /process 'export' is not built and has no 'phase'/);
});

test('on a phone a tap or Enter on the key does not open the larger drawing, and the key is no part of a button', { skip: !findChrome() }, async () => {
  const made = folder([{ phase: 1 }, { phase: 2 }]);
  run(['build', made]);
  await withChrome(async (open) => {
    const page = await open({ width: 390, height: 844, reducedMotion: true });
    await page.goto(join(made, 'page.html'), '#scroll/data');
    await gives(page, `document.querySelector('#stage').classList.contains('zoom')`, true, 'the drawing is small here');
    await gives(page, `document.querySelector('#stage').getAttribute('role')`, 'group');
    await page.evaluate(`document.querySelector('.phases [data-n="1"]').click()`);
    await page.evaluate(`void document.querySelector('.phases [data-n="1"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`);
    await gives(page, `document.querySelector('#drawer').open`, false);
    await page.evaluate(`document.querySelector('#stage > svg').dispatchEvent(new MouseEvent('click', { bubbles: true }))`);
    await gives(page, `document.querySelector('#drawer').open`, true, 'the drawing still opens');
  });
});

test('a phase of nothing but a line that is not drawn is empty', () => {
  assert.throws(() => drawn((s) => {
    s.phases.push({ name: 'Third' });
    s.flows.push({ from: 'export-job', to: 'worker', phase: 3 });
  }), /phase 3, 'Third', has no part, process or line/);
});

test('a line that a placed drawing draws between a person and a process fills its phase', () => {
  const svg = drawn((s) => {
    s.phases.push({ name: 'Third' });
    s.parts.push({ id: 'scr', name: 'Screen', place: 'entry', front_of: 'export-job' });
    s.flows.push({ from: 'analyst', to: 'export', phase: 3 });
  });
  assert.match(svg, / data-phase="3"/);
});

test('a bead leaves the middle of its line where a word is there', () => {
  const route = {};
  const sheet = { model: { hosts: new Map([[route, { path: [[0, 0], [100, 0]] }]]), shut: [] }, taken: [] };
  assert.match(beadOn(route, { ...sheet, words: new Map() }, 2), /<circle cx="50.0"/);
  const moved = beadOn(route, { ...sheet, words: new Map([['word', { rect: [40, -8, 60, 8] }]]) }, 2);
  assert.doesNotMatch(moved, /<circle cx="50.0"/);
});

test('in a design with phases a word pays more to touch a part than to lie on a slab', () => {
  const points = [[0, 0], [20, 0], [20, 20], [0, 20]];
  const cost = (place, grounds) => faults([5, 5, 15, 15], { model: { strokes: [], names: [], grounds, solids: [{ place, order: 5, points }] } }, 1, [], 1);
  assert.equal(cost('built', undefined), 2);
  assert.equal(cost('built', []), 6);
  assert.equal(cost('base', []), 2);
});

test('a line between neighbours runs above their courses', () => {
  const node = (id, course) => ({ id, place: 'built', z0: 0, z1: 30, course, x0: 0, x1: 10 });
  const routes = (course) => betweenRoutes({ between: [], scene: { roles: { joins: [['a', 'b', '', 1]] } } }, [node('a', course), node('b', 0)], {});
  assert.equal(routes(0).length, 1);
  assert.equal(routes(24).length, 0, 'what is left above the course is too low for a straight line');
});

test('check measures a name on a part of a later phase', () => {
  assert.ok(phaseColourFaults(':root{--ink:#777777}', 2).some((fault) => /a name on a part of a later phase is \d\.\d to 1/.test(fault)));
});

test('a mark says what it stands on, and only one on a top takes the ink of tops', () => {
  const ons = (shape) => {
    const svg = drawn((s) => Object.assign(s.parts[3], { shape, mark: 'list' }));
    return [...svg.slice(svg.indexOf('<g id="part-analyst"')).split('<g id="part-')[1].matchAll(/data-on="([a-z]+)"/g)].map((found) => found[1]);
  };
  for (const shape of ['person', 'team', 'connector']) assert.deepEqual([...new Set(ons(shape))], ['air'], shape);
  for (const shape of ['screen', 'cloud']) assert.deepEqual([...new Set(ons(shape))], ['front'], shape);
  assert.deepEqual([...new Set(ons('judge'))].sort(), ['air', 'front']);
  assert.deepEqual([...new Set(ons('cylinder'))], ['top']);
  const faults = phaseColourFaults(':root{}@media (prefers-color-scheme:dark){:root{--pool-edge:#aaaaaa}}', 2);
  assert.ok(faults.some((fault) => /^dark: a mark in the open, on --pool-edge, is \d\.\d to 1/.test(fault)), faults.join('\n'));
});

test('with `keep`, a word on a base that stays takes the halo of the base', { skip: !findChrome() }, async () => {
  const made = folder([{ phase: 1, keep: ['worker'] }], (scene) => {
    scene.parts.push({ id: 'log', name: 'Log', place: 'built', order: 2, extends: ['worker'], state: 'not-started', phase: 1 });
    scene.flows.push({ from: 'export-job', to: 'log', verb: 'notes' });
  });
  assert.equal(run(['build', made]).status, 0);
  await withChrome(async (open) => {
    const page = await open({ width: 1440, height: 900, reducedMotion: true });
    await page.goto(join(made, 'page.html'), '#scroll/overview');
    const word = `[...document.querySelectorAll('#stage text.small')].find((t) => t.textContent === 'notes')`;
    await gives(page, `Boolean(document.querySelector('#stage .floor.away') && ${word}?.getAttribute('data-ground') === 'slab')`, true);
    await gives(page, `getComputedStyle(${word}).stroke === 'rgb(255, 255, 255)'`, false);
  });
});

test('at a phase stop the two ends of a lit line count as shown', () => {
  const made = folder([{ phase: 2 }], (scene) => { scene.flows[0].phase = 2; });
  edit(made, 'text.json', (text) => { text.sections[0].body.push({ text: 'The ((store|files)) takes it.' }); });
  const built = run(['build', made]);
  assert.equal(built.status, 0, built.stderr);
  assert.doesNotMatch(run(['check', made]).stdout, /names [a-z, -]*files[a-z, -]*, neither lit nor open/);
});
