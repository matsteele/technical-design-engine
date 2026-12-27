// The floating words of the turning view. Each is tied to a place on its own thing: a share of one stretch of it,
// and an offset chosen once. Its place in a view is that point, drawn there, plus the offset, so it stays with its
// thing as the view settles. A place counts only if it is clear closed and settled.
import { meets, overlap, width } from './lines.js';
import { paint } from './turned-paint.js';
import { PIPE } from './pipe.js';

const SIZE = 13;
const HIGH = 15;
const SHARES = [0.5, 0.35, 0.65, 0.22, 0.78, 0.1, 0.9];
const AWAY = [0, 9, 20, 32, 46, 62];
const TUBE = 1; // the room a word needs about a pipe's centre line, past a thin line's
const OFF = PIPE / 2 - 1; // added to an offset beside a line, so that a word stands clear of its pipe
export const NEARBY = 12; // a verb stands this close to the line it names, in every view
const KEYS = [1, 0];

export const wordRect = (text, [x, y]) => {
  const half = width(text, SIZE, false) / 2 + 2;
  return [x - half, y - HIGH / 2, x + half, y + HIGH / 2];
};

const lerp = ([ax, ay], [bx, by], t) => [ax + (bx - ax) * t, ay + (by - ay) * t];

/** Where a word anchored at `{stretch, share, dx, dy}` of this path stands. */
export function placeOf(path, { stretch, share, dx, dy }) {
  const [x, y] = lerp(path[stretch], path[stretch + 1] ?? path[stretch], share);
  return [x + dx, y + dy];
}

/** Offsets beside a stretch, the same in both views: above or below it, then left or right of it. */
function beside(paths, stretch, wide, away) {
  const slopes = paths.map((path) => {
    const [[ax, ay], [bx, by]] = [path[stretch], path[stretch + 1]];
    return [Math.abs(by - ay), Math.abs(bx - ax)];
  });
  const rise = Math.max(...slopes.map(([dy, dx]) => (dx > 1 ? dy / dx : 99)));
  const run = Math.max(...slopes.map(([dy, dx]) => (dy > 1 ? dx / dy : 99)));
  const up = HIGH / 2 + 2 + OFF + (wide / 2) * rise + away;
  const out = wide / 2 + 4 + OFF + (HIGH / 2) * run + away;
  // A sloped word's half width lifts it off the line, so a level stretch is tried above and below first.
  const level = [[0, -up], [0, up]];
  const upright = [[out, 0], [-out, 0]];
  // Then off a corner: where two lines run side by side, the room is often past one end of the offset.
  const corner = [[out, 1], [-out, 1], [out, -1], [-out, -1]].map(([dx, sign]) => [dx, sign * HIGH]);
  if (rise > 3) return [...upright, ...corner];
  return run > 3 ? [...level, ...corner] : [...level, ...upright, ...corner];
}

/** Offsets straight off a sloped stretch, at its mean slope, just far enough to clear it. */
function across(paths, stretch, wide, away) {
  const angles = paths.map((path) => {
    const [[ax, ay], [bx, by]] = [path[stretch], path[stretch + 1]];
    return Math.atan2(by - ay, bx - ax);
  });
  const x = angles.reduce((sum, a) => sum + Math.cos(2 * a), 0);
  const y = angles.reduce((sum, a) => sum + Math.sin(2 * a), 0);
  const angle = Math.atan2(y, x) / 2;
  const [nx, ny] = [-Math.sin(angle), Math.cos(angle)];
  const far = (Math.abs(nx) * wide) / 2 + (Math.abs(ny) * HIGH) / 2 + 2 + away;
  return [[nx * far, ny * far], [-nx * far, -ny * far]];
}

/** The places tried for the word of a line, nearest first, along its longest stretch first. */
function alongPath(paths, text) {
  const wide = width(text, SIZE, false) + 4;
  const long = (i) => Math.hypot(paths[0][i + 1][0] - paths[0][i][0], paths[0][i + 1][1] - paths[0][i][1]);
  const stretches = Array.from({ length: paths[0].length - 1 }, (_, i) => i).sort((a, b) => long(b) - long(a));
  return AWAY.flatMap((away) => stretches.flatMap((stretch) => SHARES.flatMap((share) => (
    [...beside(paths, stretch, wide, away), ...across(paths, stretch, wide, away)]
      .map(([dx, dy]) => ({ stretch, share, dx, dy }))))));
}

/** Places just past the gates shut on this line, under them and over them: where its word may find room. */
function pastGates(pictures, host) {
  const found = pictures[0].model.shut.find(({ flow }) => flow === host.key);
  if (!found) return [];
  const path = pictures[0].model.hosts.get(host.key).path;
  const xs = found.outline.map(([x]) => x);
  const ys = found.outline.map(([, y]) => y);
  const middle = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const lies = (stretch) => distance([...middle, ...middle], path.slice(stretch, stretch + 2));
  const stretch = path.slice(1).map((_, i) => i).sort((a, b) => lies(a) - lies(b))[0];
  const [x, y] = placeOf(path, { stretch, share: 0.5, dx: 0, dy: 0 });
  return [Math.max(...ys) + HIGH / 2 + 3, Math.min(...ys) - HIGH / 2 - 3].flatMap((at) => (
    [0, -24, 24].map((across) => ({ stretch, share: 0.5, dx: middle[0] + across - x, dy: at - y }))));
}

/** A plate's note: left of its end, then a step above or below that, then further out. */
function byEnd(text) {
  const half = width(text, SIZE, false) / 2 + 2;
  const spots = [6 + OFF, 26, 56, 96, 140].flatMap((out) => [0, -17, 17, -33, 33, -49, -66, 49].map((dy) => [-half - out, dy]));
  return [...spots.slice(0, 6), [0, -28], [half, -30], ...spots.slice(6)].map(([dx, dy]) => ({ stretch: 0, share: 0, dx, dy }));
}

const edgesOf = (points) => points.map((p, i) => [p, points[(i + 1) % points.length]]);

/** How much a rectangle meets: lines through it, names and words under it, boxes over it or cut by it. */
export function faults(rect, { model }, order, words, edge) {
  const quad = [[rect[0], rect[1]], [rect[2], rect[1]], [rect[2], rect[3]], [rect[0], rect[3]]];
  // The floor's edge is better not crossed, but a word may lie over it. A flow is a pipe, so its stroke is as wide
  // as one; the floor's edges and the open ground's are thin.
  const [x0, y0, x1, y1] = [rect[0] - TUBE, rect[1] - TUBE, rect[2] + TUBE, rect[3] + TUBE];
  const wider = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  // A quiet line is drawn only while it is lit, so a word may stand where it runs.
  const crossed = model.strokes.filter((stroke) => !stroke.quiet && meets(stroke.points, stroke.from && !stroke.thin ? wider : quad))
    .reduce((sum, stroke) => sum + (stroke.id === 'floor' ? edge : 1), 0);
  const named = model.names.filter((name) => meets(name.points, quad)).length;
  const covered = model.solids.filter((solid) => (solid.order > order ? meets(quad, solid.points)
    : edgesOf(solid.points).some((edge) => meets(edge, quad))));
  // Courses make parts taller, and standing near its line must not pay for a word to touch one: in a design with
  // phases a part costs more than a slab, which is only the ground.
  const touched = model.grounds && covered.some((solid) => solid.place !== 'base') ? 4 : 0;
  return 2 * (crossed + named + covered.length) + touched + 3 * words.filter((other) => overlap(other, rect)).length;
}

/**
 * What shut gates add to a word's faults: more than standing a little further from its line, which the word of the
 * gates' own flow may have to. That word must then not land on a name instead.
 */
function onGates([x0, y0, x1, y1], { model }, host) {
  const quad = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const gates = model.shut.filter(({ outline }) => meets(quad, outline)).length;
  const own = model.shut.some(({ flow }) => flow === host.key);
  return 10 * gates + (own ? 10 * model.names.filter((name) => meets(name.points, quad)).length : 0);
}

/** How far a rectangle is from the nearest point of a path. */
function distance([x0, y0, x1, y1], path) {
  const points = path.slice(1).flatMap((b, i) => Array.from({ length: 11 }, (_, n) => lerp(path[i], b, n / 10)));
  return Math.min(...points.map(([x, y]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1))));
}

/** The first candidate clear in every view and nearest its own line there; else the clearest. */
function choose(candidates, host, pictures, taken, gated) {
  let best;
  let least = Infinity;
  for (const candidate of candidates) {
    let score = 0;
    for (const [k, picture] of pictures.entries()) {
      const { order, path } = picture.model.hosts.get(host.key);
      const rect = wordRect(host.text, placeOf(path, candidate));
      // The word of the open ground names what is inside it: the floor's black edge must not run through it.
      score += faults(rect, picture, order, taken[k], host.key.label ? 1 : 0.25) + (gated ? onGates(rect, picture, host) : 0);
      if (score >= least) break;
      const own = distance(rect, path);
      const nearer = [...picture.model.hosts.entries()].some(([key, other]) => other.line && !key.quiet && other.path !== path
        && distance(rect, other.path) < own - 1);
      if (nearer) score += 0.5;
      // Past NEARBY only where nothing closer is clear, and no other line is nearer; past twice that, never clear:
      // the word would not be read as its line's.
      if (host.line && typeof host.key !== 'string' && own > NEARBY) score += nearer || own > 2 * NEARBY ? 4 : 0.75;
    }
    if (score < least) [best, least] = [candidate, score];
    if (!score) break;
  }
  return { ...best, clear: least < 2 };
}

/** What the middle of a word stands on where that is not the floor: a slab, or bare paper past the floor's edge. */
function groundUnder([x0, y0, x1, y1], grounds) {
  const [x, y] = [(x0 + x1) / 2, (y0 + y1) / 2];
  const holds = (points) => edgesOf(points).filter(([[ax, ay], [bx, by]]) => (
    (ay > y) !== (by > y) && x < ax + ((y - ay) / (by - ay)) * (bx - ax))).length % 2 === 1;
  const found = grounds.filter(({ points }) => holds(points)).at(-1);
  if (!found) return 'paper';
  return found.kind === 'floor' ? undefined : found.kind;
}

/**
 * A place for every word of a stage, chosen once. Returns {at(picture) → Map of host to {text, rect, at}, warnings}.
 */
export function wordsOf(stage) {
  const pictures = KEYS.map((s) => paint(stage, s));
  const taken = KEYS.map(() => []);
  const warnings = [];
  const chosen = new Map();
  const short = new Set(); // the hosts whose words had no room
  for (const [key, { text, kind, line }] of pictures[0].model.hosts) {
    if (!text) continue;
    const paths = pictures.map((picture) => picture.model.hosts.get(key).path);
    const candidates = kind === 'end' ? byEnd(text) : alongPath(paths, text);
    const host = { key, text, line };
    const past = pastGates(pictures, host); // the word of a line with gates stands just under or over them
    // Gates take no room: whether the word has a place, which may move the layout, is asked without them.
    const found = { ...choose(past.length ? past : candidates, host, pictures, taken, true), clear: choose(candidates, host, pictures, taken, false).clear };
    if (!found.clear) {
      warnings.push(`no clear place for '${text}'`);
      short.add(key);
    }
    paths.forEach((path, k) => taken[k].push(wordRect(text, placeOf(path, found))));
    chosen.set(key, found);
  }
  const at = (model) => new Map([...chosen].map(([key, anchor]) => {
    const { text, path } = model.hosts.get(key);
    const { stretch, share, dx, dy } = anchor;
    const rect = wordRect(text, placeOf(path, anchor));
    return [key, {
      text, rect, ground: model.grounds && groundUnder(rect, model.grounds),
      at: [stretch, share, Math.round(dx * 10) / 10, Math.round(dy * 10) / 10].join(' '),
    }];
  }));
  return { at, warnings, short };
}
