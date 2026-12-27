// The checks, and the `check` command. A check cannot be switched off.
import { existsSync, readFileSync } from 'node:fs';
import { findChrome } from './browser.js';
import { CallError, DesignError, VERSION, inside, versionNotice } from './config.js';
import { loadDesign } from './design.js';
import { BROWSER_CHECKS, checkPage } from './full.js';
import { contrastFaults, themeGaps } from './contrast.js';
import { groundFaults } from './ground.js';
import { publish as certify, withdraw } from './guards.js';
import { longPoints, unknownShortForms, unnamedParts } from './history.js';
import { houseGuards } from './house.js';
import { keptFaults, requiredFaults } from './kept.js';
import { firstSentence, tokenize } from './inline.js';
import { width } from './lines.js';
import { renderPage, writeInside } from './page.js';
import {
  badFrames, badMoves, badStates, brokenLinks, itemOf, liftFaults, liftWarnings, missingParts, unknownRequirements,
} from './refs.js';
import { frameOf, leftEmpty, phasedAt, viewed } from './sheet.js';
import { phaseColourFaults } from './phase-check.js';
import { patternFailures, strictly } from './strict.js';
import { elements, parse } from './svg.js';
import { renderText } from './text.js';
import { viewFaults } from './viewcheck.js';

const BANNED = ['very', 'really', 'extremely', 'incredibly', 'truly', 'absolutely', 'totally', 'hugely'];
const EM_DASH = '\u2014';

const wordPattern = (word) => new RegExp(`(?<![\\w-])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`, 'i');
const repeated = (ids) => [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
const result = (looked, noun, failures = [], warnings = []) => ({ looked, noun, failures, warnings });

const drawnStrings = ({ design }) => (design.drawing?.texts ?? [])
  .map((text) => ({ text, where: 'the drawing', at: 'drawing' }));
const visibleStrings = (context) => [...context.refs.visible, ...drawnStrings(context)];

function checkParts({ design, refs }) {
  const views = refs.stops.flatMap((stop) => stop.open);
  const empty = views.filter((view) => design.drawing.views.get(view)?.empty)
    .map((view) => `the opened view '${view}' is empty`);
  const looked = refs.parts.length + views.length
    + refs.stops.reduce((n, stop) => n + stop.lit.length + (stop.view === 'all' ? 0 : stop.view.length), 0);
  const about = refs.parts.filter((ref) => ref.via === 'about').map((ref) => ref.part);
  return result(looked, 'names', [...missingParts(design, refs), ...empty, ...design.blocked], unnamedParts(design.drawing, about));
}

/** What states.json holds of each state in use and the page shows on hover. A title that `live` fetches is not here. */
const stateStrings = ({ design, refs }) => [...new Set(refs.states.map((phrase) => phrase.key))].flatMap((key) => {
  const { title, read } = design.states.get(key) ?? {};
  return [title, read].filter(Boolean).map((text) => ({ text, where: `states.json, '${key}'`, at: 'states.json' }));
});

function checkWords(context) {
  const ban = context.design.config.ban ?? [];
  const patterns = [...BANNED, ...ban.filter((entry) => typeof entry === 'string')].map((word) => [word, wordPattern(word)]);
  const strings = [...context.refs.read, ...stateStrings(context), ...drawnStrings(context)];   // whole strings, so that markup hides nothing
  const failures = strings.flatMap(({ text, where }) => [
    ...(text.includes(EM_DASH) ? [`${where}: an em-dash in "${text}"`] : []),
    ...patterns.filter(([, pattern]) => pattern.test(text)).map(([word]) => `${where}: '${word}' in "${text}"`),
  ]);
  return result(strings.length, 'strings', [...failures, ...patternFailures(ban, strings)]);
}

function checkKeys(context) {
  const keys = [...context.design.states.keys()];
  const outside = visibleStrings(context).filter((entry) => !entry.state);
  const failures = keys.flatMap((key) => outside.filter(({ text }) => wordPattern(key).test(text))
    .map(({ where }) => `${where}: the key ${key} shows outside [[...]]`));
  return result(keys.length, 'keys', failures);
}

function checkIds({ refs }) {
  const sections = refs.sections.map((section) => section.id);
  const points = refs.points.map((point) => point.id);
  const failures = [
    ...repeated(sections).map((id) => `section id '${id}' repeats`),
    ...repeated(points).map((id) => `point id '${id}' repeats`),
  ];
  return result(sections.length + points.length, 'ids', failures);
}

function checkQuestions({ refs }) {
  const failures = refs.questions.flatMap(({ options, where }) => {
    const suggested = options.filter((option) => option.suggested).length;
    const found = [];
    if (options.length < 2) found.push('fewer than two options');
    if (suggested > 1) found.push('more than one option is suggested');
    else if (suggested === 1 && !options[0].suggested) found.push('the suggested option is not first');
    if (options.some((option) => option.source && !option.suggested)) found.push('an option that is not suggested has a source');
    return found.map((message) => `${where}: ${message}`);
  });
  return result(refs.questions.length, 'questions', failures);
}

const samePicture = (a, b) => ['view', 'lit', 'open', 'lift', 'box', 'phase']
  .every((key) => JSON.stringify(a[key]) === JSON.stringify(b[key]));

/** A section of two stops or more opens no view at its first: the part is seen shut before it is opened. */
function checkShut({ refs }) {
  const groups = [...new Set(refs.stops.map((stop) => stop.group).filter(Boolean))]
    .map((group) => ({ group, stops: refs.stops.filter((stop) => stop.group === group) }))
    .filter(({ stops }) => stops.length > 1);
  const failures = groups.filter(({ stops: [first] }) => first.open.length)
    .map(({ group, stops: [first] }) => `group '${group.name}', stop '${first.id}': opens '${first.open.join("', '")}' `
      + 'at the first stop; show the part shut first, and open it at the next stop');
  return result(groups.length, 'groups', failures);
}

/**
 * The numbers written on steps go on by one through a group, across its stops. A list from 1 starts a sequence, and
 * a later list may go on from any sequence of the group, so that a plain list can stand between two halves of one.
 */
function checkSteps({ refs }) {
  const groups = new Map();                                     // each group's sequences, by the number they end on
  const failures = [];
  for (const { numbers, group, where } of refs.steps) {
    const ends = groups.get(group) ?? [];
    groups.set(group, ends);
    const goesOn = ends.lastIndexOf(numbers[0] - 1);
    const wrong = (number, before) => {
      const inGroup = group ? ` in group '${group.name}'` : '';
      if (before === undefined) return `${where}: step ${number} has no step before it${inGroup}: write 1, or add what is missing`;
      return `${where}: step ${number} follows step ${before}${inGroup}: `
        + `write ${before + 1}, or ${number > before ? 'add what is missing' : 'number it once'}`;
    };
    if (numbers[0] !== 1 && goesOn < 0) failures.push(wrong(numbers[0], ends.at(-1)));
    failures.push(...numbers.slice(1).flatMap((number, i) => (number === numbers[i] + 1 ? [] : [wrong(number, numbers[i])])));
    if (goesOn < 0) ends.push(numbers.at(-1));
    else ends.splice(goesOn, 1, numbers.at(-1));
  }
  return result(refs.steps.filter((list) => list.written).length, 'numbered lists', failures);
}

function checkLift({ design, refs }) {
  const lifts = refs.stops.reduce((n, stop) => n + stop.lift.length, 0);
  return result(lifts, 'lifts', liftFaults(design, refs), liftWarnings(design, refs));
}

/** The strings a section says it is about: its opener, and the bold lead of each point, step and question. */
function headlines(section) {
  const points = section.body.flatMap((item) => (item.steps ?? [item]).filter((entry) => entry.text || entry.question));
  return [
    tokenize(section.opener ?? ''),
    ...points.map(({ text, lead, question }) => {
      if (question !== undefined) return tokenize(question);
      return lead === undefined ? firstSentence(tokenize(text))[0] : tokenize(lead);
    }),
  ];
}

/** By section id, the parts its headlines name, directly or through a requirement. */
function subjectsOf({ files, requirements }) {
  const named = ({ type, target }) => {
    if (type === 'part') return [target];
    if (type !== 'requirement') return [];
    return target.split('+').map((id) => requirements?.get(id.trim())?.part);
  };
  return new Map(files.flatMap(({ data }) => data.sections)
    .map((section) => [section.id, new Set(headlines(section).flat().flatMap(named))]));
}

/** The two ends of each line a phase lights: a stop of the phase shows them with it. */
const litEnds = (stop, { svg }) => (stop.phase ? [...elements(parse(svg))]
  .filter((node) => node.attrs.has('data-to') && node.attrs.get('data-phase')?.split(' ').includes(String(stop.phase)))
  .flatMap((node) => [node.attrs.get('data-from'), ...node.attrs.get('data-to').split(' ')]) : []);

/** What a stop shows: what it lights, lists in `view` or `keep`, and the parts of the views it opens. */
const shownAt = (stop, drawing) => new Set([
  ...litEnds(stop, drawing),
  ...stop.lit, ...viewed(stop), ...(stop.keep ?? []), ...phasedAt(stop, drawing),
  ...stop.open.map((view) => drawing.views.get(view)?.part),
]);

const quoted = (ids) => ids.map((id) => `'${id}'`).join(', ');
const lineEnds = (id) => (id.includes('>') ? id.split('>') : [id.replace(/\.file$/, '')]);

/** `view` frames nothing where `keep` already says what is left. */
const unusedView = (stop) => (stop.view !== 'all' && stop.view.length && !viewed(stop).length
  ? [`'${stop.id}': \`view\` is not used at a stop that opens nothing and has \`keep\`: list in \`keep\` what must stay`] : []);

/** At a stop that opens a made view, the parts its phrases name and the view would hide, in one line. */
function hiddenByView(stop, drawing) {
  const views = stop.open.filter((id) => drawing.views.get(id)?.made);
  if (!views.length) return [];
  const kept = new Set([...stop.lit.flatMap(lineEnds), ...(stop.keep ?? []),
    ...views.flatMap((id) => [drawing.views.get(id).part, drawing.views.get(id).with])]);
  // A base keeps its slab; only its name goes.
  const hidden = stop.names.filter((id) => drawing.parts.has(id) && !kept.has(id) && drawing.places.get(id) !== 'base');
  if (!hidden.length) return [];
  return [`'${stop.id}': ${quoted(hidden)} may be hidden while ${quoted(views)} is open: add `
    + `${hidden.length > 1 ? 'them' : 'it'} to \`keep\``];
}

const WORD_SIZE = 13;
const WORD_HIGH = 10;                                           // its letters

/** The lines of the drawing that carry a word: {from, to, word, box}, one for each end of a fork. */
function wordedLines(svg) {
  return [...elements(parse(svg))].filter((node) => node.name === 'g' && node.attrs.has('data-to')).flatMap((node) => {
    const text = [...elements(node)].find((child) => child.name === 'text');
    const word = text?.children.filter((child) => typeof child === 'string').join('').trim();
    if (!word) return [];
    const [x, y, half] = [Number(text.attrs.get('x')), Number(text.attrs.get('y')), width(word, WORD_SIZE, false) / 2];
    const box = [x - half, y - WORD_HIGH / 2, x + half, y + WORD_HIGH / 2];
    const from = node.attrs.get('data-from');
    return node.attrs.get('data-to').split(' ').map((to) => ({ from, to, word, box }));
  });
}

/** At a stop framed by `view`, the words of lit lines, and of lines with one end in it, that run over the frame. */
function cutWords(stop, drawing, lines) {
  if (!viewed(stop).length || stop.box || stop.open.some((id) => drawing.views.get(id)?.made)) return [];
  const view = new Set(stop.view);
  const [x, y, w, h] = frameOf(stop, drawing).frame;
  return lines.flatMap(({ from, to, word, box: [left, top, right, bottom] }) => {
    if (!drawing.parts.has(from) || !drawing.parts.has(to)) return [];
    const out = [from, to].filter((id) => !view.has(id));
    const whole = left >= x && right <= x + w && top >= y && bottom <= y + h;
    const gone = right <= x || left >= x + w || bottom <= y || top >= y + h;
    const lit = stop.lit.includes(`${from}>${to}`) || [from, to].every((id) => stop.lit.includes(id));
    // A word wholly off the picture is missed only on a line the stop lights.
    if (whole || (gone && !lit) || !out.length || (out.length === 2 && !stop.lit.includes(`${from}>${to}`))) return [];
    return [`'${stop.id}': the word '${word}' of ${from}>${to} may be cut: add ${quoted(out)} to \`view\``];
  });
}

function checkPictures({ design, refs }) {
  const subjects = subjectsOf(design);
  const lines = wordedLines(design.drawing.svg);
  const framing = { ...design.drawing, whole: parse(design.drawing.svg).attrs.get('viewBox').split(/[\s,]+/).map(Number), stops: refs.stops };
  const warnings = refs.stops.flatMap((stop, i) => {
    const found = [];
    if (i && samePicture(stop, refs.stops[i - 1])) {
      found.push(`'${stop.id}' has the same picture as '${refs.stops[i - 1].id}'`);
    }
    const shown = shownAt(stop, design.drawing);
    const hidden = stop.names.filter((part) => subjects.get(stop.id)?.has(part) && !shown.has(part)
      && !stop.open.includes(itemOf(design.drawing, part)?.view));
    if (hidden.length) found.push(`'${stop.id}' names ${hidden.join(', ')}, neither lit nor open`);
    return [...found, ...unusedView(stop), ...hiddenByView(stop, design.drawing), ...cutWords(stop, framing, lines)];
  });
  const empty = refs.stops.filter((stop) => leftEmpty(stop, design.drawing))
    .map((stop) => `'${stop.id}': nothing is lit, lifted or kept, so the picture is empty: light or keep a part, or take \`keep\` out`);
  return result(refs.stops.length, 'stops', empty, warnings);
}

function checkLinks({ design, refs }) {
  const moved = Object.keys(design.config.moved ?? {}).length;
  return result(refs.links.length + moved, 'links', [...brokenLinks(refs), ...badMoves(design, refs)]);
}

function checkFresh({ design, page }) {
  const path = inside(design.folder, 'page.html');
  const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
  const fresh = current === page.html;
  return result(1, 'page', fresh ? [] : [`page.html ${current === null ? 'is missing' : 'differs from a build'}: run build`]);
}

function checkRequirements({ design, refs }) {
  const marked = new Set(refs.marks.flatMap((mark) => mark.ids));
  const ids = [...(design.requirements?.keys() ?? [])];
  const unused = ids.filter((id) => !marked.has(id)).map((id) => `requirements.json: '${id}' has no mark`);
  return result(ids.length + refs.marks.length, 'ids and marks', unknownRequirements(design, refs), unused);
}

function checkFrames({ design, refs }) {
  const used = new Set(refs.frames.map((frame) => frame.name));
  const unused = [...design.frames.keys()].filter((name) => !used.has(name)).map((name) => `frames/${name}.html is not used`);
  return result(new Set([...used, ...design.frames.keys()]).size, 'mock-ups', badFrames(design, refs), unused);
}

/** A hand drawing that marks no line as one was not drawn for a floor, so there is nothing to hold it to. */
function checkGround({ design }) {
  const made = design.config.drawing.endsWith('.json');
  // A turned drawing kept by hand holds only its closed numbers, which this check cannot read.
  const svg = (made && design.settled?.()) || design.drawing.svg;
  const turnedByHand = !made && /<svg[^>]* class="[^"]*perspective/.test(svg);
  const engineDrawn = !turnedByHand && (made || svg.includes('data-from='));
  const { looked, failures } = engineDrawn ? groundFaults(svg) : { looked: 0, failures: [] };
  return result(looked, 'boxes and lines on the floor and over the row', failures);
}

function checkViews({ design, refs }) {
  return result(design.views.length, 'views', viewFaults(design.views, refs.stops, design.viewFaults, design.drawing));
}

function checkPoints({ refs }) {
  return result(refs.written.length, 'points', [], longPoints(refs.written));
}

function checkAcronyms(context) {
  const strings = visibleStrings(context).filter((entry) => !entry.code).map((entry) => entry.text);
  const terms = [...(context.design.glossary?.keys() ?? [])];
  const names = context.design.config.names ?? [];
  const twice = names.filter((name) => terms.includes(name))
    .map((name) => `'${name}' is in 'names' and in glossary.json: it is a name or a term to explain, not both`);
  return result(strings.length, 'strings', twice, unknownShortForms(strings, [...terms, ...names]));
}

// name, what it needs, whether looking at nothing fails, the check
/** Under the turning view, what a stop lights must stand out from what it does not. */
function checkContrast({ design }) {
  const phases = design.drawing.phases ? phaseColourFaults(design.theme, design.drawing.phases) : [];
  return result(2, 'colour schemes', [...contrastFaults(design.theme), ...phases], themeGaps(design.theme));
}

const CHECKS = [
  ['schema', [], true, ({ design }) => result(
    design.sources, 'files', design.errors.schema, [versionNotice(design.config)].filter(Boolean))],
  ['parts', ['text', 'drawing'], true, checkParts],
  ['ground', ['drawing'], false, checkGround],
  ['svg', ['source'], true, ({ design }) => result(design.drawing?.count ?? 1, 'elements', design.errors.svg)],
  ['words', ['text'], true, checkWords],
  ['fresh', ['text', 'drawing'], true, checkFresh],
  ['ids', ['text'], false, checkIds],
  ['links', ['text'], false, checkLinks],
  ['keys', ['text'], false, checkKeys],
  ['requirements', ['text'], false, checkRequirements],
  ['states', ['text'], false, ({ design, refs }) => result(refs.states.length, 'phrases', badStates(design, refs))],
  ['frames', ['text'], false, checkFrames],
  ['questions', ['text'], false, checkQuestions],
  ['pictures', ['text', 'drawing'], false, checkPictures],
  ['shut', ['text', 'drawing'], false, checkShut],
  ['steps', ['text'], false, checkSteps],
  ['lift', ['text', 'drawing'], false, checkLift],
  ['points', ['text'], false, checkPoints],
  ['acronyms', ['text'], false, checkAcronyms],
  ['views', ['text', 'drawing'], false, checkViews],
];

// Only a turned drawing has a contrast to hold.
const TURNED_CHECKS = [['contrast', ['drawing'], false, checkContrast]];

// Asked for in design.json, so run only where it is.
const ASKED_CHECKS = {
  must_keep: ['kept', ['text'], true, ({ design, refs }) => {
    const { looked, failures } = keptFaults(design, refs);
    return result(looked, 'addresses', failures);
  }],
  require: ['required', ['text'], false, ({ design }) => {
    const { looked, failures } = requiredFaults(design);
    return result(looked, 'fields', failures);
  }],
};

function statusOf({ looked, failures, warnings }, mustLook) {
  if (failures.length || (mustLook && !looked)) return 'fail';
  return warnings.length ? 'warn' : 'pass';
}

/** Run every check on a design folder: {results, x, html}. The page is rendered once; `html` is null where none is. */
function checkDesign(folder) {
  const design = loadDesign(folder);
  const textReads = !design.errors.schema.length;
  const page = textReads && design.drawing ? renderPage(design) : null;
  const unpictured = textReads && !page ? renderText(design.files, design.states, design).refs : null;
  const context = { design, page, refs: page?.refs ?? unpictured };
  const ready = { source: design.drawingSource !== undefined, text: textReads, drawing: Boolean(design.drawing) };
  const asked = Object.entries(ASKED_CHECKS).filter(([key]) => design.config[key]).map(([, check]) => check);
  const checks = [...CHECKS, ...(design.drawing?.turned ? TURNED_CHECKS : []), ...asked];
  const results = checks.map(([name, needs, mustLook, check]) => {
    if (!needs.every((need) => ready[need])) return { name, status: 'not run', failures: [], warnings: [] };
    const found = check(context);
    return { name, status: statusOf(found, mustLook), ...found };
  });
  const x = {};
  for (const { key } of context.refs?.x ?? []) x[key] = (x[key] ?? 0) + 1;
  return { results: strictly(results, design.config.fail), x, html: page && !design.errors.svg.length ? page.html : null };
}

function format({ name, status, looked, noun, failures, warnings }) {
  const count = status === 'not run' ? '' : looked ? `${looked} ${noun}` : '0, none in the text';
  return [
    `${status.padEnd(8)}${name.padEnd(12)} ${count}`.trimEnd(),
    ...[...failures, ...warnings].map((message) => `          ${message}`),
  ];
}

/** The line that says which guards a plain `check` did not run, if the house has any. */
function guardsNotRun(folder) {
  try {
    const { guards, house, passed } = houseGuards(folder);
    const read = [...(house ? [`house.md: ${house}`] : []), ...(passed ? [passed] : [])];
    return guards
      ? [...read, `NOT RUN: guards ${guards.map((guard) => guard.name).join(', ')} ('check --publish' runs them)`] : read;
  } catch (error) {
    if (!(error instanceof DesignError)) throw error;
    return [`NOT RUN: guards (${error.message})`];
  }
}

export async function runCheck(folder, { full: asked, publish } = {}, find = findChrome) {
  if (publish) withdraw(folder);
  const full = asked || publish;
  const chrome = full ? find() : null;
  if (full && !chrome) throw new CallError(`${publish ? '--publish' : '--full'} needs Chrome: set CHROME_PATH to its program`);
  const { results, x, html } = checkDesign(folder);
  // Nothing to build: the browser checks are not run.
  const inBrowser = full && html ? await checkPage(html, { chrome }) : null;
  const notRun = inBrowser ? [] : BROWSER_CHECKS;
  const all = [...results, ...(inBrowser ?? [])];
  const found = Object.entries(x).map(([key, count]) => `${key} ${count}`).join(', ');
  const lines = [...all.flatMap(format), `keys under x: ${found || 'none'}`, `NOT RUN: ${notRun.length} browser checks`,
    ...(publish ? [] : guardsNotRun(folder))];
  process.stdout.write(`${lines.join('\n')}\n`);
  const saved = { engine: VERSION, results: all, x, notRun };
  writeInside(folder, 'made/checks.json', `${JSON.stringify(saved, null, 2)}\n`);
  const failed = all.some((entry) => entry.status === 'fail');
  if (!publish) return failed ? 1 : 0;
  const print = (line) => process.stdout.write(`${line}\n`);
  if (failed || !html) {
    print('not certified: the checks failed, so no guard was run');
    return 1;
  }
  return certify(folder, html, print) ? 0 : 1;
}
