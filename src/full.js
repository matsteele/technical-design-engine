// `check --full`: the checks that need a browser, run on a build of the current sources.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { findChrome, withChrome } from './browser.js';
import { installProbe } from './probe.js';

/** Every window the page is looked at in, each in both readings. */
const WINDOWS = [[1440, 900], [1280, 800], [1024, 768], [390, 844]];
const LOADED_WAIT = 200;

/** What each browser check says when it fails. The tests look for the same words. */
export const MESSAGES = {
  cut: 'name cut by the frame (widen it with picture.box, or add the part to view, or to keep where the stop has '
    + '`keep` and opens nothing, which ignores view)',
  overlap: 'name on name',
  sideways: 'the page scrolls sideways',
  stops: 'not shown at its stop',
  left: 'a lit part is left out of the opened view\'s frame, where the view\'s names would be too small with it '
    + '(light fewer parts far from the view at this stop)',
  hover: 'hover stresses a part the picture does not show',
  console: 'console error',
  names: 'name of an opened view under 11 px at 1440 or 9 px at 390',
  tiny: 'a name of the drawing under 9 px cannot be read (fewer parts in the row, or a stop that frames fewer)',
  motion: 'a mark turns only in Scroll, at a stop whose subject is a process that uses its part',
  wider: 'name wider than its part in the design\'s font (shorten the name, or use a narrower font)',
  unfinished: 'the page script did not finish',
};
export const BROWSER_CHECKS = ['cut', 'overlap', 'sideways', 'stops', 'hover', 'console', 'names', 'motion'];
const NAMES_AT = [1440, 390];
// Scroll walks every stop and waits for the stage to rest, so a long page is given longer to answer.
const PROBE_LEAST = 30_000;
const PROBE_PER_STOP = 6_000; // the windows the names of opened views are measured in
const NOUNS = {
  cut: 'names', overlap: 'names', sideways: 'readings', stops: 'pictures', hover: 'hovers', console: 'loads', names: 'names', motion: 'marks',
};

/** Failures found, each with the windows it was found in. */
function collector() {
  const checks = Object.fromEntries(BROWSER_CHECKS.map((name) => [name, { looked: 0, found: new Map() }]));
  const least = new Map(); // by window: the smallest name of all the pictures that cannot be read
  const tiny = (name, px, at, size, width) => {
    if (!least.has(width) || px < least.get(width).px) least.set(width, { px, text: `${name} is ${px.toFixed(1)} px at ${at}, ${size}` });
  };
  const warned = new Map(); // by message: the windows it was seen in, under the `stops` check
  const warn = (detail, where) => {
    const key = `${MESSAGES.left}: ${detail}`;
    warned.set(key, (warned.get(key) ?? new Set()).add(where));
  };
  const fail = (name, detail, where, message = name) => {
    const key = `${MESSAGES[message]}: ${detail}`;
    checks[name].found.set(key, (checks[name].found.get(key) ?? new Set()).add(where));
  };
  const results = () => BROWSER_CHECKS.map((name) => {
    const { looked, found } = checks[name];
    const failures = [...found].map(([message, places]) => `${message} [${[...places].join(', ')}]`);
    const warnings = name === 'names' ? [...least.values()].map(({ text }) => `${MESSAGES.tiny}: ${text}`)
      : name === 'stops' ? [...warned].map(([message, places]) => `${message} [${[...places].join(', ')}]`) : [];
    const passed = warnings.length ? 'warn' : 'pass';
    return { name, status: failures.length ? 'fail' : passed, looked, noun: NOUNS[name], failures, warnings };
  });
  return { checks, fail, warn, tiny, results };
}

function takeReading(into, reading, size, width) {
  const { checks, fail } = into;
  for (const { where, looked, cut, overlap, stops, left, names, tiny, motion, wider } of reading.pictures) {
    if (NAMES_AT.includes(width)) {
      if (tiny) into.tiny(tiny.name, tiny.px, where, size, width);
      checks.names.looked += names.looked;
      names.small.forEach((name) => fail('names', `${name} at ${where}`, size));
    }
    checks.cut.looked += looked;
    checks.overlap.looked += looked;
    checks.stops.looked += 1;
    checks.motion.looked += motion.looked;
    motion.wrong.forEach((what) => fail('motion', `${what} at ${where}`, size));
    cut.forEach((name) => fail('cut', `${name} at ${where}`, size));
    wider.forEach((name) => fail('names', `${name} at ${where}`, size, 'wider'));
    overlap.forEach((pair) => fail('overlap', `${pair} at ${where}`, size));
    stops.forEach((id) => fail('stops', `${id} at ${where}`, size));
    left.forEach((id) => into.warn(`${id} at ${where}`, size));
  }
  reading.missing.forEach((message) => fail('stops', message, size));
  for (const { where, looked, found } of reading.hovers) {
    checks.hover.looked += looked;
    found.forEach((detail) => fail('hover', `${detail} at ${where}`, size));
  }
  checks.sideways.looked += 1;
  if (reading.sideways) fail('sideways', 'wider than the window', size);
}

async function lookAt(newPage, path, [width, height], reducedMotion, into) {
  const size = `${width}x${height}${reducedMotion ? ' reduced motion' : ''}`;
  const page = await newPage({ width, height, reducedMotion });
  await page.goto(path);
  await page.evaluate('document.fonts.ready.then(() => true)');
  await page.evaluate(`new Promise((done) => setTimeout(done, ${LOADED_WAIT}))`);
  await page.evaluate(`(${installProbe})(${JSON.stringify(MESSAGES)})`);
  let found;
  try {
    found = await page.evaluate(`probe.run(${width})`, PROBE_PER_STOP * into.stops + PROBE_LEAST);
  } catch (error) {
    found = { unfinished: `${MESSAGES.unfinished} (${error.message})` };
  }
  into.checks.console.looked += 1;
  page.errors.forEach((error) => into.fail('console', error, size));
  if (found.unfinished) {
    for (const name of BROWSER_CHECKS) into.fail(name, found.unfinished, size);
  } else {
    takeReading(into, found.scan, size, width);
    takeReading(into, found.scroll, size, width);
  }
  await page.close();
}

/** The browser checks of a built page: one result for each. Exits 2 where there is no Chrome. */
export async function checkPage(html, { windows = WINDOWS, chrome = findChrome() } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'technical-design-engine-page-'));
  const path = join(folder, 'page.html');
  writeFileSync(path, html);
  const into = collector();
  into.stops = html.split(' data-picture="').length - 1;
  try {
    await withChrome(async (newPage) => {
      for (const reducedMotion of [false, true]) {
        await Promise.all(windows.map((size) => lookAt(newPage, path, size, reducedMotion, into)));
      }
    }, chrome);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
  return into.results();
}
