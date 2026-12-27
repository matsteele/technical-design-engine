// Loads a design folder's sources. Errors are collected, so `check` can report them all.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadLive } from './addons.js';
import { askedOfViews, liftedParts } from './asked.js';
import { DesignError, loadConfig, parseJson, readSource } from './config.js';
import { printCoordinates } from './coordinates.js';
import { loadFont } from './fonts.js';
import { readFrames } from './frames.js';
import { houseDecimals } from './house.js';
import { allMarks } from './marks.js';
import { loadScene } from './load.js';
import { TURNING } from './look.js';
import { renderScene } from './scene.js';
import { validateFile, validateGlossary, validateRequirements } from './schema.js';
import { checkScheme } from './scheme.js';
import { readDrawing } from './svg.js';

/** {config, files, drawing, drawingSource, states, requirements, glossary, live, frames, theme,
 *   errors: {schema, svg}, warnings, sources} */
export function loadDesign(folder) {
  const design = {
    folder, config: loadConfig(folder), files: [], theme: '', views: [], viewFaults: [], blocked: [],
    states: new Map(), requirements: null, glossary: null, live: null, frames: new Map(), font: [],
    errors: { schema: [], svg: [] }, warnings: [], sources: 1,
  };
  const attempt = (kind, work) => {
    try {
      work();
    } catch (error) {
      if (!(error instanceof DesignError)) throw error;
      design.errors[kind].push(error.message);
    }
  };
  attempt('schema', () => loadRequirements(design));
  attempt('schema', () => loadGlossary(design));
  for (const name of design.config.text) attempt('schema', () => loadText(design, name));
  attempt('schema', () => loadStates(design));
  attempt('schema', () => loadTheme(design));
  attempt('schema', () => { design.live = loadLive(folder, design.config); });
  attempt('schema', () => { design.frames = readFrames(folder); });
  attempt('schema', () => { design.font = loadFont(folder, design.config); });
  loadDrawing(design, attempt);
  return design;
}

const has = (design, name) => existsSync(join(design.folder, name));

function read(design, name) {
  design.sources += 1;
  return readSource(design.folder, name);
}

function loadText(design, name) {
  const data = parseJson(read(design, name), name);
  const errors = validateFile(data, name, { requirements: has(design, 'requirements.json') });
  design.errors.schema.push(...errors);
  if (!errors.length) design.files.push({ name, data });
}

/** The marks a design can name: the built-in ones, and those of its marks.json. */
export function readMarks(design) {
  return allMarks(has(design, 'marks.json') ? parseJson(read(design, 'marks.json'), 'marks.json') : undefined);
}

export function drawScene(design, name, options) {
  const scene = loadScene(parseJson(read(design, name), name), design.warnings, readMarks(design));
  design.views = scene.views;
  design.viewFaults = [];
  design.blocked = [];
  const asked = askedOfViews(design.files);
  const lifts = liftedParts(design.files);
  const { look } = design.config;
  const given = { flat: design.config.flat, look, levels: design.config.levels, asked, lifts, theme: design.theme, ...options };
  // The turning view is checked settled: the same drawing at strength 0, made only if a check asks.
  const places = houseDecimals(design.folder);
  const print = (svg) => (places ? printCoordinates(svg, places) : svg);
  design.settled = look === TURNING && !given.flat ? () => print(renderScene(scene, { ...given, strength: 0 }, [])) : null;
  return print(renderScene(scene, { ...given, faults: design.viewFaults, blocked: design.blocked }, design.warnings));
}

/** For `draw`: the sections of the text files that read, so that the drawing holds the lit sets they ask for. */
export function textsOf(design) {
  for (const name of design.config.text) {
    if (has(design, name)) loadText(design, name);
  }
}

function loadDrawing(design, attempt) {
  const name = design.config.drawing;
  attempt('schema', () => {
    design.drawingSource = name.endsWith('.json') ? drawScene(design, name) : read(design, name);
  });
  if (design.drawingSource === undefined) return;
  attempt('svg', () => {
    design.drawing = readDrawing(design.drawingSource);
    checkScheme(design.drawingSource, name);
  });
  if (!name.endsWith('.json') && /<svg[^>]*\sclass="[^"]*\blayers\b/.test(design.drawingSource)) {
    design.errors.svg.push(`${name}: drawn with the "layers" look, which was removed and cannot be read in dark mode. `
      + 'Draw it again: run `draw`, which draws scene.json to made/drawing.svg, copy that over this file and redo '
      + 'your edits');
  }
}

function loadStates(design) {
  if (!has(design, 'states.json')) return;
  const data = parseJson(read(design, 'states.json'), 'states.json');
  const fail = (message) => { throw new DesignError(`states.json: ${message}`); };
  for (const [key, entry] of Object.entries(data)) {
    for (const name of Object.keys(entry)) {
      if (!['state', 'url', 'title', 'read'].includes(name)) fail(`unknown key '${name}' in '${key}'`);
    }
    for (const name of ['title', 'read']) {
      if (entry[name] !== undefined && typeof entry[name] !== 'string') fail(`'${key}' has a ${name} that is not a string`);
    }
    if (typeof entry.state !== 'string') fail(`'${key}' needs a state`);
    if (entry.url !== undefined && !/^https:\/\/[^\s"<>]+$/.test(entry.url)) fail(`'${key}' has a url that is not https`);
    design.states.set(key, entry);
  }
}

function loadRequirements(design) {
  if (!has(design, 'requirements.json')) return;
  const data = parseJson(read(design, 'requirements.json'), 'requirements.json');
  const errors = validateRequirements(data);
  design.errors.schema.push(...errors);
  if (!errors.length) design.requirements = new Map(data.map((entry) => [entry.id, entry]));
}

function loadGlossary(design) {
  if (!has(design, 'glossary.json')) return;
  const data = parseJson(read(design, 'glossary.json'), 'glossary.json');
  const errors = validateGlossary(data);
  design.errors.schema.push(...errors);
  if (!errors.length) design.glossary = new Map(Object.entries(data));
}

const THEME = /^\s*:root\s*\{([^{}]*)\}\s*@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{([^{}]*)\}\s*\}\s*$/;

/** theme.css: the two :root rules, custom properties only, the same names in both. */
function loadTheme(design) {
  if (!has(design, 'theme.css')) return;
  const source = read(design, 'theme.css');
  const fail = (message) => { throw new DesignError(`theme.css: ${message}`); };
  if (/<|url\(|@import|\\/i.test(source)) fail("'<', url(, @import and backslashes are not allowed");
  const rules = THEME.exec(source.replace(/\/\*[\s\S]*?\*\//g, ''));
  if (!rules) fail('expected :root{...} and @media (prefers-color-scheme:dark){:root{...}} and nothing else');
  const [light, dark] = [rules[1], rules[2]].map((body) => body.split(';').map((d) => d.trim()).filter(Boolean)
    .map((declaration) => {
      const match = /^(--[\w-]+)\s*:\s*[^:]+$/.exec(declaration);
      if (!match) fail(`only custom properties are allowed: '${declaration}'`);
      return match[1];
    }));
  const oneOnly = [...light.filter((n) => !dark.includes(n)), ...dark.filter((n) => !light.includes(n))];
  if (oneOnly.length) fail(`set in one rule only: ${oneOnly.join(', ')}`);
  design.theme = source.trim();
}
