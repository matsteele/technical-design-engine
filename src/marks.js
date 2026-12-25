// The small pictures a face can carry, as data. A project adds its own in marks.json, in the same words.
// Numbers are shares of the face: 0 to 1 along it, 0 to 1 towards its far edge, and, where given, 0 to 1 up.
import { DesignError } from './config.js';

const AXES = ['line', [[0.1, 0.9], [0.1, 0.12], [0.92, 0.12]], 'thin'];
const WAVE = Array.from({ length: 25 }, (_, i) => (
  [Number((0.1 + (0.8 * i) / 24).toFixed(3)), Number((0.5 + 0.26 * Math.sin((i / 24) * 4 * Math.PI)).toFixed(3))]
));

const FIRST_TEN = {
  sliders: [
    ['line', [[0.12, 0.8], [0.88, 0.8]]], ['line', [[0.12, 0.5], [0.88, 0.5]]], ['line', [[0.12, 0.2], [0.88, 0.2]]],
    ['dot', 0.3, 0.8, 'ink'], ['dot', 0.68, 0.5, 'ink'], ['dot', 0.46, 0.2, 'ink'],
  ],
  list: [
    ['rect', 0.18, 0.72, 0.24, 0.86, 'ink'], ['line', [[0.32, 0.79], [0.82, 0.79]]],
    ['rect', 0.18, 0.43, 0.24, 0.57, 'ink'], ['line', [[0.32, 0.5], [0.72, 0.5]]],
    ['rect', 0.18, 0.14, 0.24, 0.28, 'ink'], ['line', [[0.32, 0.21], [0.82, 0.21]]],
  ],
  card: [
    ['rect', 0.26, 0.08, 0.74, 0.92, 'paper'], ['rect', 0.26, 0.64, 0.74, 0.92, 'soft'],
    ['line', [[0.33, 0.44], [0.66, 0.44]]], ['line', [[0.33, 0.24], [0.56, 0.24]]],
  ],
  seal: [
    ['line', [[0.45, 0.36], [0.4, 0.04]], 'bold'], ['line', [[0.55, 0.36], [0.6, 0.04]], 'bold'],
    ['poly', [[0.5, 0.96], [0.59, 0.84], [0.62, 0.62], [0.59, 0.4], [0.5, 0.28], [0.41, 0.4], [0.38, 0.62], [0.41, 0.84]], 'paper'],
    ['line', [[0.45, 0.62], [0.49, 0.5], [0.56, 0.74]], 'bold'],
  ],
  cells: [
    ['rect', 0.18, 0.52, 0.34, 0.86, 'soft'], ['rect', 0.34, 0.52, 0.5, 0.86, 'paper'],
    ['rect', 0.5, 0.52, 0.66, 0.86, 'ink'], ['rect', 0.66, 0.52, 0.82, 0.86, 'paper'],
    ['rect', 0.18, 0.18, 0.34, 0.52, 'paper'], ['rect', 0.34, 0.18, 0.5, 0.52, 'ink'],
    ['rect', 0.5, 0.18, 0.66, 0.52, 'paper'], ['rect', 0.66, 0.18, 0.82, 0.52, 'soft'],
  ],
  timeline: [
    ['line', [[0.1, 0.5], [0.9, 0.5]]], ['dot', 0.14, 0.5, 'ink'], ['dot', 0.38, 0.5, 'ink'],
    ['dot', 0.62, 0.5, 'ink'], ['dot', 0.86, 0.5, 'paper'],
  ],
  span: [
    ['line', [[0.14, 0.2], [0.14, 0.8]], 'bold'], ['line', [[0.86, 0.2], [0.86, 0.8]], 'bold'],
    ['arrow', [[0.5, 0.5], [0.16, 0.5]]], ['arrow', [[0.5, 0.5], [0.84, 0.5]]],
  ],
  tick: [['line', [[0.34, 0.52], [0.45, 0.2], [0.68, 0.82]], 'bold']],
  table: [
    ['rect', 0.18, 0.1, 0.82, 0.9, 'paper'], ['rect', 0.18, 0.64, 0.82, 0.9, 'soft'],
    ['line', [[0.18, 0.37], [0.82, 0.37]], 'thin'], ['line', [[0.4, 0.1], [0.4, 0.9]], 'thin'],
    ['line', [[0.61, 0.1], [0.61, 0.9]], 'thin'],
  ],
  chart: [
    ['rect', 0.24, 0.12, 0.34, 0.44, 'soft'], ['rect', 0.42, 0.12, 0.52, 0.7, 'soft'],
    ['rect', 0.6, 0.12, 0.7, 0.9, 'ink'], ['line', [[0.16, 0.92], [0.16, 0.12], [0.84, 0.12]]],
  ],
};

// Added later: a project that already has a mark of one of these names keeps its own.
const LATER = {
  grid: [
    ['rect', 0.1, 0.1, 0.9, 0.9], ...[0.3, 0.5, 0.7].map((u) => ['line', [[u, 0.1], [u, 0.9]], 'thin']),
    ...[0.37, 0.63].map((v) => ['line', [[0.1, v], [0.9, v]], 'thin']),
  ],
  events: [
    ['line', [[0.12, 0.3], [0.88, 0.3]]],
    ...[0.22, 0.34, 0.62, 0.74].map((u) => ['line', [[u, 0.3], [u, 0.7]], 'bold']),
  ],
  settle: [
    AXES, ['line', [[0.1, 0.14], [0.18, 0.44], [0.27, 0.6], [0.38, 0.7], [0.5, 0.75], [0.64, 0.78], [0.9, 0.79]], 'bold'],
    ['line', [[0.1, 0.8], [0.9, 0.8]], 'expected'],
  ],
  fork: [
    ['line', [[0.1, 0.12], [0.92, 0.12]], 'thin'], ['line', [[0.12, 0.42], [0.4, 0.44], [0.64, 0.56], [0.86, 0.8]], 'bold'],
    ['line', [[0.12, 0.42], [0.4, 0.4], [0.64, 0.35], [0.86, 0.3]]], ['dot', 0.12, 0.42, 'paper'],
    ['line', [[0.92, 0.3], [0.92, 0.8]], 'thin'],
  ],
  wave: [['line', WAVE, 'bold'], ['line', [[0.1, 0.5], [0.9, 0.5]], 'thin']],
  bands: [
    ['rect', 0.14, 0.66, 0.86, 0.9, 'soft'], ['rect', 0.14, 0.38, 0.86, 0.66, 'wash'],
    ['rect', 0.14, 0.1, 0.86, 0.38, 'paper'], ['line', [[0.14, 0.66], [0.86, 0.66]], 'thin'],
    ['line', [[0.14, 0.38], [0.86, 0.38]], 'thin'], ['rect', 0.14, 0.1, 0.86, 0.9],
  ],
  scatter: [
    AXES, ['line', [[0.14, 0.2], [0.86, 0.8]]],
    ...[[0.22, 0.36], [0.34, 0.3], [0.44, 0.56], [0.56, 0.44], [0.66, 0.74], [0.78, 0.62]]
      .map(([u, v]) => ['dot', u, v, 'paper']),
  ],
  plug: [
    ['rect', 0.14, 0.34, 0.46, 0.66, 'soft'], ['line', [[0.46, 0.42], [0.6, 0.42]], 'bold'],
    ['line', [[0.46, 0.58], [0.6, 0.58]], 'bold'],
    ['poly', [[0.66, 0.3], [0.86, 0.3], [0.86, 0.7], [0.66, 0.7], [0.66, 0.62], [0.74, 0.62], [0.74, 0.38], [0.66, 0.38]], 'paper'],
  ],
  tool: [
    ['poly', [[0.16, 0.3], [0.24, 0.2], [0.6, 0.46], [0.7, 0.4], [0.84, 0.5], [0.74, 0.56], [0.78, 0.66], [0.9, 0.62],
      [0.88, 0.78], [0.72, 0.86], [0.58, 0.78], [0.54, 0.6]], 'soft'],
    ['dot', 0.22, 0.27, 'paper'],
  ],
  slots: [
    ['rect', 0.1, 0.28, 0.3, 0.72, 'soft'], ['rect', 0.4, 0.28, 0.6, 0.72, 'soft'],
    ['rect', 0.7, 0.28, 0.9, 0.72, 'expected'],
  ],
  forecast: [
    AXES, ['poly', [[0.5, 0.42], [0.9, 0.5], [0.9, 0.86]], 'wash'],
    ['line', [[0.1, 0.3], [0.3, 0.44], [0.5, 0.42]], 'bold'], ['line', [[0.5, 0.42], [0.7, 0.56], [0.9, 0.68]], 'expected'],
  ],
};

export const BUILT_IN = { ...FIRST_TEN, ...LATER };

const TONES = ['paper', 'soft', 'shade', 'ink', 'wash'];
const WEIGHTS = ['hair', 'thin', 'bold'];
const DASHABLE = ['line', 'poly', 'rect']; // what may be `expected`
export const NO_DASH = 'a dash means "not started" and nothing else in the drawing, so a mark has none: for what is '
  + 'projected, planned, empty or taken away write expected';
const NAME = /^[A-Za-z0-9_-]+$/;

/** Each primitive: how many points it lists (at least), or how many numbers it takes. */
export const PRIMITIVES = {
  line: { points: 2 }, poly: { points: 3 }, arrow: { points: 2 },
  rect: { numbers: 4 }, box: { numbers: 5 }, dot: { numbers: 2 }, person: { numbers: 2 }, round: { numbers: 4 },
};

const SIDES = ['front', 'side']; // the faces of a block a mark may draw on besides its top

const share = (value) => typeof value === 'number' && value >= 0 && value <= 1;
const isPoint = (value) => Array.isArray(value) && (value.length === 2 || value.length === 3) && value.every(share);

function primitiveFault(entry) {
  if (!Array.isArray(entry)) return 'each primitive is a list';
  const [kind, ...rest] = entry;
  if (!Object.hasOwn(PRIMITIVES, kind)) return `'${kind}' is not a primitive (use ${Object.keys(PRIMITIVES).join(', ')})`;
  const shape = PRIMITIVES[kind];
  const taken = shape.points ? 1 : shape.numbers;
  if (shape.points) {
    const list = rest[0];
    if (!Array.isArray(list) || list.length < shape.points || !list.every(isPoint)) {
      return `'${kind}' needs ${shape.points} or more points, each number from 0 to 1`;
    }
  } else if (rest.length < taken || !rest.slice(0, taken).every(share)) {
    return `'${kind}' needs ${taken} numbers from 0 to 1`;
  }
  return wordsFault(kind, rest.slice(taken));
}

function wordsFault(kind, words) {
  if (words.includes('dashed')) return NO_DASH;
  const wrong = words.find((word) => ![...TONES, ...WEIGHTS, 'expected', 'small'].includes(word));
  if (wrong !== undefined) return `'${wrong}' is not a tone or a weight`;
  if (words.includes('expected') && !DASHABLE.includes(kind)) return `'expected' is for a ${DASHABLE.join(', ')}, not a '${kind}'`;
  if (words.includes('small') && kind !== 'dot') return `'small' is the smaller size of a dot, not of a '${kind}'`;
  const twice = [TONES, WEIGHTS].some((group) => words.filter((word) => group.includes(word)).length > 1);
  return twice ? `'${kind}' has two tones or two weights` : null;
}

/** The built-in marks and a project's own. A wrong entry of marks.json stops the drawing. */
export function allMarks(own) {
  if (own === undefined) return BUILT_IN;
  const fail = (message) => { throw new DesignError(`marks.json: ${message}`); };
  if (typeof own !== 'object' || own === null || Array.isArray(own)) fail('must be an object of marks');
  const read = Object.entries(own).map(([name, entry]) => {
    if (!NAME.test(name)) fail(`the name '${name}' may hold only letters, digits, _ and -`);
    if (Object.hasOwn(FIRST_TEN, name)) fail(`'${name}' is a built-in mark`);
    return [name, ownMark(entry, (message) => fail(`'${name}'${message.startsWith(':') ? '' : ' '}${message}`))];
  });
  return { ...BUILT_IN, ...Object.fromEntries(read) };
}

/**
 * One mark of marks.json: a list of primitives, drawn on a top face, or `{top, front, side}` for a mark that goes
 * round a block. A mark is its top's list, which carries the lists of its other faces.
 */
function ownMark(entry, fail) {
  const block = typeof entry === 'object' && entry !== null && !Array.isArray(entry);
  if (block && Object.keys(entry).some((key) => !['top', ...SIDES].includes(key))) {
    fail(`may name only the faces top, ${SIDES.join(' and ')}`);
  }
  const faces = block ? ['top', ...SIDES.filter((face) => entry[face] !== undefined)] : [null];
  const lists = faces.map((face) => (face ? entry[face] : entry));
  if (lists.some((list) => !Array.isArray(list) || !list.length)) fail('must be a list of primitives');
  const fault = lists.flat(1).map(primitiveFault).find(Boolean);
  if (fault) fail(`: ${fault}`);
  return Object.assign([...lists[0]], Object.fromEntries(faces.slice(1).map((face) => [face, entry[face]])));
}

/** The first of a mark, or of a list of marks, that there is not; undefined when all are there. */
export function wrongMark(marks, value) {
  const names = Array.isArray(value) ? value : [value];
  if (!names.length) return '[]';
  return names.find((name) => typeof name !== 'string' || !Object.hasOwn(marks, name));
}

/**
 * The one name under which a mark, or a list of marks drawn one over the other, is drawn. A list's drawing is
 * added to `marks`, which must be the caller's own.
 */
export function joinMarks(marks, value) {
  if (!Array.isArray(value) || value.length === 1) return String(value);
  const parts = value.map((name) => marks[name]);
  const joined = parts.flat(1);
  for (const face of SIDES) {
    const drawn = parts.flatMap((mark) => mark[face] ?? []);
    if (drawn.length) joined[face] = drawn;
  }
  const name = value.join('+');
  marks[name] = joined;
  return name;
}
