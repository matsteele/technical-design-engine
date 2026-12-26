// The `views` check: an opened view stays readable. Counts and names are read from the scene, sizes and places
// from the drawing as it was made.
import { splitLit } from './asked.js';
import { width } from './lines.js';
import { litOf } from './slabs.js';

export const LIMITS = {
  items: 8, pairs: 1, lit: 3, insides: 2, sheets: 6, links: 6, name: 28, high: 420, wide: 390, // wide: what a 390 px window frames at 9.5 px or more
};
// A stack of the turning view has its names further out and its sheets further apart.
export const TURNED_LIMITS = { high: 460, wide: 500 };
// Boards stand side by side; four gates or boards are the most that a narrow window frames with names it can read.
export const BOARDS_LIMITS = { high: 460, wide: 620, items: 4 };
export const VIEWS = {
  items: `has more than ${LIMITS.items} items`,
  pairs: `has more than ${LIMITS.pairs} pair of items beside each other`,
  lit: `lights more than ${LIMITS.lit} items at once`,
  insides: `lights more than ${LIMITS.insides} items that hold sheets`,
  sheets: `holds more than ${LIMITS.sheets} sheets`,
  links: `has more than ${LIMITS.links} links`,
  name: `has a name of more than ${LIMITS.name} characters`,
  high: `is more than ${LIMITS.high} units high`,
  wide: `is more than ${LIMITS.wide} units wide with its part and names`,
  noPlace: 'has no clear place',
  frames: 'have different frames (picture.box differs, or what else they open)',
};

const sheetsOf = (view) => view.items.flatMap((item) => [item, ...(item.inside ?? [])]);

function written(view) {
  const found = [];
  const at = `view '${view.id}'`;
  const most = view.form === 'boards' || view.form === 'gates' ? BOARDS_LIMITS.items : LIMITS.items;
  if (view.items.length > most) found.push(`${at} has more than ${most} items`);
  if (view.items.filter((item) => item.beside).length > LIMITS.pairs) found.push(`${at} ${VIEWS.pairs}`);
  if ((view.links?.length ?? 0) > LIMITS.links) found.push(`${at} ${VIEWS.links}`);
  for (const item of view.items) {
    if ((item.inside?.length ?? 0) > LIMITS.sheets) found.push(`${at}, '${item.id}' ${VIEWS.sheets}`);
  }
  for (const sheet of sheetsOf(view)) {
    if (sheet.name.length > LIMITS.name) found.push(`${at}, '${sheet.id}' ${VIEWS.name}`);
  }
  return found;
}

function litFaults(views, stops) {
  return stops.flatMap((stop) => [...splitLit(stop).items].flatMap(([id, lit]) => {
    const view = views.find((entry) => entry.id === id);
    if (!view) return [];
    const at = `section '${stop.id}', view '${id}'`;
    const state = [...litOf(view, lit).values()];
    const holding = state.filter((entry) => entry.raised.length);
    return [
      ...(state.filter((entry) => entry.on).length > LIMITS.lit ? [`${at} ${VIEWS.lit}`] : []),
      ...(holding.length > LIMITS.insides ? [`${at} ${VIEWS.insides}`] : []),
    ];
  }));
}

/** Every stop that opens a view must frame it the same way. */
function frameFaults(views, stops) {
  const made = (stop) => stop.open.filter((id) => views.some((view) => view.id === id)).sort();
  return views.flatMap(({ id }) => {
    const frames = new Set(stops.filter((stop) => stop.open.includes(id))
      .map((stop) => JSON.stringify([stop.box ?? null, made(stop)])));
    return frames.size > 1 ? [`the stops of view '${id}' ${VIEWS.frames}`] : [];
  });
}

const NAME_SIZE = 13;                                          // an opened view's names, in units
const TOO_WIDE = /^view '([^']+)' is more than (\d+) units wide/;

/** How far a view is over its width, and what to cut from its longest name: the drawing knows the width. */
function widthAdvice(fault, views, drawn) {
  const [, id, most] = TOO_WIDE.exec(fault) ?? [];
  const box = drawn?.views.get(id)?.box;
  if (!box) return fault;
  const over = Math.max(1, Math.round(box[2]) - Number(most));
  const view = views.find((entry) => entry.id === id);
  const names = [...sheetsOf(view), ...(view.links ?? [])].map((sheet) => sheet.name ?? '');
  const longest = names.reduce((a, b) => (width(b, NAME_SIZE) > width(a, NAME_SIZE) ? b : a), '');
  const cut = longest && Math.ceil(over / (width(longest, NAME_SIZE) / [...longest].length));
  if (!longest || cut >= [...longest].length) return `${fault}: ${over} over, more than shorter names alone can save`;
  return `${fault}: ${over} over; cut ${cut} characters from the longest name, '${longest}', and any as long`;
}

/** `found` holds what making the drawing found: no clear place, too high, too wide. */
export function viewFaults(views, stops, found, drawing) {
  return [...views.flatMap(written), ...litFaults(views, stops), ...frameFaults(views, stops),
    ...found.map((fault) => widthAdvice(fault, views, drawing))];
}
