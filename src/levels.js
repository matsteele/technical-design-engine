// The names of the layers, in a column left of the drawing, each on a dotted leader to the leftmost thing of its
// layer. Hidden in the drawing: the page shows them at a stop that frames the whole drawing closed.
import { f0, f1 } from './fmt.js';
import { PARALLEL, escape } from './kit.js';
import { bounds, width } from './lines.js';

const NAMES = [
  [['behind'], 'Outside'], [['process'], 'Process'], [['built', 'own'], 'The design'],
  [['base'], 'What it stands on'], [['front'], 'People'],
];
export const LEVEL_SIZE = 13;
const SPACING = 1.6; // between letters
const APART = 19; // from one leader to the next
const SHORT = 4; // a leader ends this far from its layer
const OFF = 8; // from the longest name to the drawing

/** The front left edge of a part on the screen: half way up its face, or a plate's bottom edge. */
const edge = ({ shape, x0, y0, z0, z1 }, project) => project(x0, y0, shape === 'proc' ? z0 : (z0 + z1) / 2);

const long = (name) => width(name.toUpperCase(), LEVEL_SIZE) + SPACING * name.length;

/** The group of names for the parts on show. `every` holds every point the drawing covers. */
export function levelNames(shown, every, { project } = PARALLEL) {
  const found = NAMES.flatMap(([places, name]) => {
    const ends = shown.filter((node) => places.includes(node.place)).map((node) => edge(node, project)).sort((a, b) => a[0] - b[0]);
    return ends.length ? [{ name, end: ends[0] }] : [];
  }).sort((a, b) => a.end[1] - b.end[1]);
  if (!found.length) return [];
  const x = bounds(every)[0] - OFF - Math.max(...found.map(({ name }) => long(name)));
  let below = -Infinity;
  const rows = found.map(({ name, end }) => {
    const y = Math.max(end[1], below + APART);
    below = y;
    return `<line class="lead" x1="${f1(x)}" y1="${f1(y)}" x2="${f1(end[0] - SHORT)}" y2="${f1(y)}"/>`
      + `<text x="${f1(x)}" y="${f1(y - 6)}">${escape(name)}</text>`;
  });
  return [`<g class="levels" data-left="${f0(x - 12)}">${rows.join('')}</g>`];
}
