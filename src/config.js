// Reads design.json and keeps every path inside the design folder.
import { existsSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mustKeepProblem, requireProblem } from './kept.js';
import { LOOKS } from './look.js';
import { banProblems, failProblems } from './strict.js';

export const ENGINE_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
export const VERSION = JSON.parse(readFileSync(join(ENGINE_ROOT, 'package.json'), 'utf8')).version;
// The shape of a design's files. It changes only when a design has to change.
export const FORMAT = 1;

const REQUIRED_KEYS = ['engine', 'format', 'title', 'lede', 'text', 'drawing'];
const OPTIONAL_KEYS = [
  'flat', 'ban', 'names', 'opens', 'live', 'look', 'levels', 'moved', 'font', 'fail', 'must_keep', 'require', 'x',
];
const READINGS = ['scan', 'scroll'];

// The design is wrong: exit 1. The call is wrong: exit 2.
export class DesignError extends Error { exitCode = 1; }
export class CallError extends Error { exitCode = 2; }

/** The absolute path of a file named by a design. A path that leaves the folder stops the run. */
export function inside(folder, name) {
  const root = realpathSync(folder);
  const path = resolve(root, name);
  let existing = path;
  while (!present(existing)) existing = dirname(existing);
  let real;
  try {
    real = realpathSync(existing);
  } catch {
    throw new CallError(`'${name}' is a link to a missing file`);
  }
  for (const candidate of [path, real]) {
    if (candidate !== root && !candidate.startsWith(root + sep)) {
      throw new CallError(`'${name}' leaves the design folder`);
    }
  }
  return path;
}

const present = (path) => lstatSync(path, { throwIfNoEntry: false }) !== undefined;

export function readSource(folder, name) {
  const path = inside(folder, name);
  if (!existsSync(path)) throw new DesignError(`no ${name} in the design folder`);
  return readFileSync(path, 'utf8');
}

export function parseJson(source, name) {
  try {
    return JSON.parse(source);
  } catch (error) {
    throw new DesignError(`${name} does not parse: ${error.message}`);
  }
}

export function loadConfig(folder) {
  if (!existsSync(join(folder, 'design.json'))) throw new CallError(`no design.json in ${folder}`);
  const config = parseJson(readSource(folder, 'design.json'), 'design.json');
  if (config?.format !== FORMAT) throw formatMismatch(config);
  checkKeys(config);
  const own = typeof config.live === 'string' ? config.live : config.live?.file;
  const live = own === undefined ? [] : [own];
  const faces = facesOf(config).map((face) => face.file);
  for (const name of [...config.text, config.drawing, ...live, ...faces]) inside(folder, name);
  return config;
}

function formatMismatch(config) {
  return new CallError(`the design has format ${config?.format ?? 'none'}, this engine reads format ${FORMAT}: `
    + `use engine ${config?.engine ?? '(not named)'} or upgrade the design`);
}

/** The line to print when another version last built the design, or null. */
export function versionNotice({ engine }) {
  return engine === VERSION ? null : `design.json names engine ${engine}; this is ${VERSION}, the same format`;
}

// One https origin and a path, with nothing that would end the source or start another in the policy.
const HOST = /^https:\/\/(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?\/[\w.~%/-]*$/i;

const keysOf = (value) => Object.keys(value ?? {}).sort().join();
const isAddon = (live) => keysOf(live) === 'addon,server' && /^[a-z][\w-]*$/.test(live.addon)
  && typeof live.server === 'string' && live.server !== '';
const isOwnWithHost = (live) => keysOf(live) === 'file,host' && typeof live.file === 'string'
  && typeof live.host === 'string' && HOST.test(live.host);
const isLive = (live) => typeof live === 'string' || isAddon(live) || isOwnWithHost(live);

const isAddress = (value) => typeof value === 'string' && value !== '' && !value.startsWith('#');
const isMoves = (moved) => typeof moved === 'object' && moved !== null && !Array.isArray(moved)
  && Object.entries(moved).every(([from, to]) => isAddress(from) && isAddress(to));

const FONT_NAME = /^[\p{L}\p{N}][\p{L}\p{N} _-]*$/u;
const FONT_WEIGHT = /^(normal|bold|[1-9]\d{0,2}|1000)( (normal|bold|[1-9]\d{0,2}|1000))?$/;
const isFace = (face) => typeof face === 'object' && face !== null && !Array.isArray(face)
  && Object.keys(face).every((key) => ['file', 'name', 'weight'].includes(key))
  && typeof face.file === 'string' && face.file.endsWith('.woff2')
  && typeof face.name === 'string' && FONT_NAME.test(face.name)
  && (face.weight === undefined || (typeof face.weight === 'string' && FONT_WEIGHT.test(face.weight)));

/** The faces `font` of design.json names: one, a list, or none. */
export const facesOf = ({ font }) => (font === undefined ? [] : [font].flat());
const isFont = (font) => [font].flat().length > 0 && [font].flat().every(isFace);

function checkKeys(config) {
  const fail = (message) => { throw new DesignError(`design.json: ${message}`); };
  for (const key of Object.keys(config)) {
    if (![...REQUIRED_KEYS, ...OPTIONAL_KEYS].includes(key)) fail(`unknown key '${key}'`);
  }
  for (const key of REQUIRED_KEYS) if (config[key] === undefined) fail(`'${key}' is missing`);
  for (const key of ['engine', 'title', 'lede', 'drawing']) if (typeof config[key] !== 'string') fail(`'${key}' must be a string`);
  const strings = (list) => Array.isArray(list) && list.every((item) => typeof item === 'string');
  if (!strings(config.text) || !config.text.length) fail("'text' must be a list of file names");
  const [strict] = [
    ...(config.ban === undefined ? [] : banProblems(config.ban)),
    ...(config.fail === undefined ? [] : failProblems(config.fail)),
    ...(config.must_keep === undefined ? [] : [mustKeepProblem(config.must_keep)].filter(Boolean)),
    ...(config.require === undefined ? [] : [requireProblem(config.require)].filter(Boolean)),
  ];
  if (strict) fail(strict);
  if (config.names !== undefined && !strings(config.names)) fail("'names' must be a list of words");
  if (config.x !== undefined && (typeof config.x !== 'object' || config.x === null)) fail("'x' must be an object");
  if (config.moved !== undefined && !isMoves(config.moved)) {
    fail(`'moved' must be {"old-address": "stop"} or {"old-address": "stop/point"}, with no '#'`);
  }
  if (config.font !== undefined && !isFont(config.font)) {
    fail(`'font' must be {"file": "fonts/x.woff2", "name": "...", "weight": "400 700"} or a list of these; `
      + `'weight' may be left out, and the name holds letters, digits, spaces, _ and -`);
  }
  if (config.flat !== undefined && typeof config.flat !== 'boolean') fail("'flat' must be true or false");
  if (config.levels !== undefined && typeof config.levels !== 'boolean') fail("'levels' must be true or false");
  if (config.live !== undefined && !isLive(config.live)) fail(`'live' must be a file name, {"addon": "...", "server": "..."} or `
    + `{"file": "...", "host": "https://tracker.example/path"}`);
  if (config.look !== undefined && !LOOKS.includes(config.look)) {
    const gone = config.look === 'layers'
      ? ': the "layers" look was removed, so use "perspective" or take the key out (a design with a `lift` needs perspective)' : '';
    fail(`'look' must be ${LOOKS.map((look) => `"${look}"`).join(' or ')}${gone}`);
  }
  if (config.opens !== undefined && !READINGS.includes(config.opens)) fail("'opens' must be \"scan\" or \"scroll\"");
}
