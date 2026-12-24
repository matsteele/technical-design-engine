import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layBackRow } from '../src/floor.js';
import { GROUND, groundFaults } from '../src/ground.js';
import { loadScene } from '../src/load.js';
import { renderScene } from '../src/scene.js';
import { BOOKS, PROCESSES, SCENES, SUPPLIER, shopScene } from './shop.js';
import { edit, read, run, sampleDesign, write } from './support.js';

function draw(scene, options) {
  const warnings = [];
  const svg = renderScene(loadScene(structuredClone(scene), warnings), options, warnings);
  return { svg, warnings };
}
const faults = (svg) => groundFaults(svg).failures;
const lineTo = (svg, from, to) => new RegExp(`<g class="line on-floor" data-from="${from}" data-to="${to}">.*?</g>`).exec(svg)[0];
const pathOf = (group) => /<path class="flow" d="M([^"]+)"/.exec(group)[1].split(' L');
const cardsWord = (verb) => draw(shopScene([{ ...SUPPLIER, verb }])).svg;

for (const [name, scene] of Object.entries(SCENES)) {
  test(`outside systems stand on the floor and every word has a place: ${name}`, () => {
    const { svg, warnings } = draw(scene);
    assert.deepEqual(warnings.filter((warning) => warning.includes('no clear place')), []);
    assert.deepEqual(faults(svg), []);
    assert.ok(groundFaults(svg).looked >= 2);
  });
}

test('ground fails when the floor is removed, the lines staying', () => {
  const svg = draw(SCENES.four).svg.replace(/<polygon class="floor"[^>]*>/, '');
  assert.deepEqual(faults(svg), [GROUND.noFloor]);
});

test('ground fails when no line lies on the floor, the floor staying', () => {
  const svg = draw(SCENES.four).svg.replaceAll('line on-floor', 'line');
  assert.deepEqual(faults(svg), [GROUND.noLine]);
});

test('ground fails on a line turned upright and on a box past the edge', () => {
  const { svg } = draw(SCENES.one);
  const group = lineTo(svg, 'supplier', 'workshop');
  const upright = group.replace(/d="M([\d.-]+),([\d.-]+) L([\d.-]+),/, 'd="M$1,$2 L$1,');
  assert.deepEqual(faults(svg.replace(group, upright)), [`the line supplier to workshop ${GROUND.leaves}`]);
  const narrow = svg.replace(/<polygon class="floor" points="[^"]*"/, '<polygon class="floor" points="0,0 100,0 100,-50 0,-50"');
  assert.deepEqual(faults(narrow), [`'supplier' ${GROUND.past}`, `'mechanic' ${GROUND.off}`]);
});

test('a word on the floor may come close to the limit, and fails past it', () => {
  assert.deepEqual(faults(cardsWord('a'.repeat(20))), []); // 146 wide
  assert.deepEqual(faults(cardsWord('a'.repeat(21))), [`the word '${'a'.repeat(21)}' on the line supplier to workshop ${GROUND.wide}`]);
});

test('a process may hand on to an outside system by an upright line', () => {
  const { svg } = draw(SCENES.handsOn);
  assert.match(svg, /<g class="line" data-from="close" data-to="accounts">/);
  assert.deepEqual(faults(svg), []);
});

/** The shop with nobody in it, and no outside system. */
const unpeopled = () => {
  const scene = shopScene([], { processes: PROCESSES.map(({ by, ...process }) => process) });
  return { ...scene, parts: scene.parts.filter((part) => part.place !== 'front') };
};

test('a flat drawing is not looked at, and with no person and no outside system there is no floor', () => {
  assert.equal(groundFaults(draw(SCENES.four, { flat: true }).svg).looked, 0);
  assert.doesNotMatch(draw(unpeopled()).svg, /class="floor"/);
});

test('a person stands on a floor where there is no outside system', () => {
  const { svg } = draw(shopScene([]));
  assert.match(svg, /<polygon class="floor"/);
  assert.deepEqual(faults(svg), []);
});

test('a sole feeder stands where its line is one straight stroke', () => {
  assert.equal(pathOf(lineTo(draw(SCENES.six).svg, 'supplier', 'workshop')).length, 2);
  assert.equal(pathOf(lineTo(draw(SCENES.six).svg, 'texts', 'reminders')).length, 2 + 2);
});

test('a line into an outside system lies on the floor, its head at the box', () => {
  const group = lineTo(draw(shopScene([{ id: 'accounts', name: 'Accounts', place: 'behind' }], { flows: [BOOKS] })).svg,
    'till', 'accounts');
  assert.equal(pathOf(group).length, 2);
  assert.match(group, /files sales/);
});

test('the back row stands further back by one lane for each step its lines need', () => {
  const box = (x0, z1, y1) => ({ x0, x1: x0 + 100, y0: 0, y1, z0: 0, z1 });
  const depth = (jobsFor) => {
    const [row, back] = [[box(0, 76, 90), box(150, 76, 90)], [box(0, 0, 70), box(0, 0, 70)]];
    layBackRow(back, jobsFor(row, back).map(([b, f]) => ({ back: back[b], fore: row[f] })), row,
      { right: 250, fallback: () => 0 });
    return back[0].y0;
  };
  const straight = depth(() => [[0, 0], [1, 1]]);
  assert.equal(straight, Math.round(90 + 76 / 0.7 + 40 + 40));
  assert.equal(depth(() => [[0, 1], [1, 1]]), straight + 16);
});

test('check runs ground on the engine\'s drawing and on a hand drawing that keeps its line groups', () => {
  const folder = sampleDesign();
  const ground = () => {
    run(['build', folder]);
    run(['check', folder]);
    return JSON.parse(read(folder, 'made/checks.json')).results.find((entry) => entry.name === 'ground');
  };
  assert.equal(ground().status, 'pass');
  write(folder, 'drawing.svg', read(folder, 'made/drawing.svg').replace(/<polygon class="floor"[^>]*>/, ''));
  edit(folder, 'design.json', (config) => ({ ...config, drawing: 'drawing.svg' }));
  assert.deepEqual(ground().failures, [GROUND.noFloor]);
  write(folder, 'drawing.svg', read(folder, 'drawing.svg').replace(/ data-from="[^"]*"/g, ''));
  assert.equal(ground().status, 'pass'); // a drawing from before lines were marked is left alone
});

// The process over the row. Each assertion is shown failing on a drawing broken on purpose.
const lid = () => draw(SCENES.six).svg;
const legTo = (svg, used) => new RegExp(`<g class="leg" data-from="fix" data-to="${used}">.*?</g>`).exec(svg)[0];
const nearOf = (leg) => /<line class="near"[^>]*>/.exec(leg)[0];
const moved = (stroke, name, by) => stroke.replace(new RegExp(`${name}="([\\d.-]+)"`), (_, v) => `${name}="${Number(v) + by}"`);
const broken = (svg, used, change) => {
  const leg = legTo(svg, used);
  return svg.replace(leg, leg.replace(nearOf(leg), change(nearOf(leg))));
};

test('ground passes the process over the row, and counts its plates and people', () => {
  assert.deepEqual(faults(lid()), []);
  assert.ok(groundFaults(lid()).looked > groundFaults(draw(SCENES.six).svg.replace(' data-composition="lid"', '')).looked);
});

test('ground fails on a line that joins a person and a process', () => {
  const svg = lid().replace('</svg>', '<g class="line" data-from="mechanic" data-to="fix"><path class="flow" d="M0,0 L9,0"/></g></svg>');
  assert.deepEqual(faults(svg), [`the line mechanic to fix ${GROUND.joined}`]);
});

test('ground fails on a leg taken away, leaning, off its part or short of its plate', () => {
  const svg = lid();
  const named = "the leg from 'fix' to 'workshop'";
  assert.deepEqual(faults(svg.replace(legTo(svg, 'workshop'), '')), [`'fix' ${GROUND.noLeg} 'workshop'`]);
  assert.deepEqual(faults(broken(svg, 'workshop', (line) => moved(line, 'x2', 5))), [`${named} ${GROUND.lean}`]);
  assert.deepEqual(faults(broken(svg, 'workshop', (line) => moved(line, 'y1', 40))), [`${named} ${GROUND.foot}`]);
  assert.deepEqual(faults(broken(svg, 'workshop', (line) => moved(line, 'y2', 20))), [`${named} ${GROUND.head}`]);
});

test('ground fails on a person off the floor', () => {
  const svg = lid().replace(/(<g id="part-mechanic"[^>]*>(?:(?!<\/g>).)*?<polygon class="front" points=")([\d.-]+),/, '$1-9000,');
  assert.deepEqual(faults(svg), [`'mechanic' ${GROUND.off}`]);
});

test('ground fails on a person\'s line that leaves the floor or climbs by no base\'s height', () => {
  const svg = lid();
  const group = lineTo(svg, 'mechanic', 'job-sheet');
  const path = /<path class="flow" d="M([^"]+)"/.exec(group)[1];
  const points = path.split(' L').map((pair) => pair.split(',').map(Number));
  const redrawn = (change) => {
    const next = points.map((p) => [...p]);
    change(next);
    return svg.replace(path, next.map((p) => p.join(',')).join(' L'));
  };
  const up = points.findIndex(([x, y], i) => i && x === points[i - 1][0] && y !== points[i - 1][1]);
  assert.ok(up > 0, path);
  const named = 'the line mechanic to job-sheet';
  assert.deepEqual(faults(redrawn((next) => { next.at(-1)[1] += 7; })), [`${named} ${GROUND.leaves}`]);
  const taller = redrawn((next) => next.slice(up).forEach((p) => { p[1] -= 9; }));
  assert.deepEqual(faults(taller), [`${named} ${GROUND.climb}`]);
});

/** Three parts, the first fed from behind by `count` systems and handed on to by a process that runs elsewhere. */
function crowded(count) {
  const parts = ['Sorting', 'Franking', 'Dispatch'].map((name, i) => ({ id: name.toLowerCase(), name, place: 'own', order: i }));
  const behind = Array.from({ length: count }, (_, i) => ({ id: `source${i}`, place: 'behind', feeds: 'sorting', verb: 'sends' }));
  const processes = [{ id: 'post', name: 'Sort the post', uses: ['dispatch'], to: 'sorting', hands_on: 'a list' }];
  return { focus: 'sorting', parts: [...parts, ...behind], processes };
}

test('the heads of lines from behind and from above, on one edge, are at least 14 apart', () => {
  for (const count of [1, 2, 3]) {
    const { svg, warnings } = draw(crowded(count));
    const heads = [...svg.matchAll(/data-to="sorting"><polygon class="head"[^>]*points="([\d.-]+),([\d.-]+)/g)]
      .map((match) => [Number(match[1]), Number(match[2])]);
    assert.equal(heads.length, count + 1, warnings.join(' | '));
    heads.forEach(([x, y], i) => heads.slice(i + 1).forEach(([a, b]) => assert.ok(Math.hypot(x - a, y - b) >= 14,
      `${count} behind: ${Math.hypot(x - a, y - b)}`)));
  }
});
