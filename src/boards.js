// Where the upright boards of a view stand, and their shelf, at each of its poses. World units: x along, y back,
// z up. A board's plane passes (X, D) and turns by `t` about the upright there; `s` is the camera's strength.
import { TURN } from './kit.js';
import { width } from './lines.js';
import { NAME_SIZE, QUIET_SIZE } from './opened.js';

const COS = Math.cos(TURN);
/** Turned this far, the foot of a board lies level on the screen of the settled view. */
const LEVEL = Math.tan(TURN);

/** Lengths of the boards and their shelf. Those of a board are units of the settled screen. */
export const BOARD = {
  high: 124, // of a board
  mark: 0.74, // the share of its height a mark is drawn on: the name stands over it
  thick: 9,
  gap: 14, // between two boards
  least: 112,
  gapLeast: 230, // a board that holds two compared lines
  pad: 34, // beside its name
  margin: 12, // of the shelf past its end boards
  front: 16, // of the shelf before the boards, and behind them
  back: 34,
  shelf: 5, // its thickness
  lift: 62, // of the shelf over the part
  inBox: 0.72, // the boards' size while they are in their part
  under: 12, // a board's top under the shelf's while it is in the part
  step: 6, // each board further back comes out this much higher, so that all show before they spread
  deep: 28, // from the first board to the last, one behind another
};

/** The words beside a gap's bracket, on two lines where there are two words. */
export function gapWords(name) {
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length < 2) return words;
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half).join(' '), words.slice(half).join(' ')];
}

/** A board is as wide as its name and mark need. */
export function boardWide({ name, gap }) {
  if (!gap) return Math.max(BOARD.least, width(name, NAME_SIZE, true) + BOARD.pad);
  const lines = [name, gap.high, gap.low].filter(Boolean).map((text) => width(text, NAME_SIZE, true) + BOARD.pad);
  const beside = Math.max(0, ...gapWords(gap.name ?? '').map((line) => width(line, QUIET_SIZE, false)));
  return Math.max(BOARD.gapLeast, beside / 0.2 + BOARD.margin, ...lines.map((wide) => wide / 0.7));
}

/**
 * The poses of one view over the box `part`: shut in the part, out through the shelf, spread along it, and
 * turned to face the reader. Each is {s, X, D, wide: [a board's width on the settled screen],
 * boards: [{a, w, z, h, D, t}], shelf: {x0, x1, y0, y1, z, t}}.
 */
export function boardPoses(view, part) {
  const X = (part.x0 + part.x1) / 2;
  const D = (part.y0 + part.y1) / 2;
  const wide = view.items.map(boardWide);
  const total = wide.reduce((all, w) => all + w, 0) + BOARD.gap * (wide.length - 1);
  const along = (screen) => X + screen * COS; // where a length from the middle of the settled row is in the world
  const starts = wide.map((_, i) => -total / 2 + wide.slice(0, i).reduce((all, w) => all + w, 0) + BOARD.gap * i);
  const rowZ = part.z1 + BOARD.lift + BOARD.shelf;
  const row = wide.map((w, i) => ({ a: along(starts[i]), w: w * COS, z: rowZ, h: BOARD.high, D }));
  const rowShelf = {
    x0: along(-total / 2 - BOARD.margin), x1: along(total / 2 + BOARD.margin),
    y0: -BOARD.front, y1: BOARD.back, z: part.z1 + BOARD.lift,
  };
  const count = Math.max(1, wide.length - 1);
  const small = wide.map((w, i) => ({
    a: X - (w * COS * BOARD.inBox) / 2, w: w * COS * BOARD.inBox, h: BOARD.high * BOARD.inBox,
    D: D + BOARD.deep * (0.5 - i / count),
  }));
  const lying = { x0: part.x0, x1: part.x1, y0: part.y0 - D, y1: part.y1 - D, z: part.z1 };
  const top = part.z1 + BOARD.shelf;
  const pose = (s, t, boards, shelf) => ({
    s, X, D, wide, boards: boards.map((b) => ({ ...b, t })), shelf: { ...shelf, t },
  });
  return {
    shut: pose(1, 0, small.map((b) => ({ ...b, z: top - b.h - BOARD.under })), lying),
    out: pose(1, 0, small.map((b, i) => ({ ...b, z: top + BOARD.step * (wide.length - 1 - i) })), lying),
    row: pose(1, 0, row, rowShelf),
    open: pose(0, LEVEL, row, rowShelf),
  };
}
