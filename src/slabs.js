// Where the slabs of a stack stand in an opened view of the turning view, shut and open. World units: x along,
// y back, z up. Shut, they are the strata of their part (or lie on its top); open, they stand apart.

export const GAP = 44; // above a lit sheet, and above every sheet where none is lit
export const CLOSE_GAP = 34; // with six or more items
export const SHUT_GAP = 8; // above a sheet that is not lit
export const FIRST = 34; // between a part's top and the lowest sheet over it
export const STEP_GAP = 22; // above a sheet under a lit step: room for the arrow's head
export const INNER_GAP = 42;
export const INNER_THICK = 2.5;
export const OVER_THICK = 4; // a sheet over a part that stays whole
export const STEP_THICK = 11; // a step over a plate
export const STEP_APART = 54;
import { THICK_BLOCK, BLOCK_GAP, RISE, shownLinks } from './links.js';
import { rowsOf } from './stack.js';

const PAIR_GAP = 9;
const LEAST_LONG = 120; // no narrowed sheet, and no sheet over a low part, is drawn shorter
const CUT = 160; // the stretch of a plate or a base that comes apart, about its name
const BASE_THICK = 7;
const DOTS_ROOM = 26; // under an `around` with a row of dots
const NAME_ROOM = 16; // from one name in the column to the next

const MANY = 6;

/**
 * What a set of lit names says of each item. `lit` holds `item`, `item.sheet` or `sheet`, without the view's id.
 * `raised` are the sheets inside it that stand over it: the ones named, else all of them where the item is lit
 * and has no `lit_mark`. `mark` is its `lit_mark` only where the item itself is named. `on` where either is.
 */
export function litOf(view, lit) {
  const of = (item) => {
    const named = lit.includes(item.id);
    const inside = item.inside ?? [];
    const byName = inside.filter((sheet) => lit.includes(sheet.id) || lit.includes(`${item.id}.${sheet.id}`));
    const all = named && item.lit_mark === undefined ? inside : [];
    const mark = named && item.lit_mark !== undefined ? item.lit_mark : item.mark;
    return { named, mark, raised: byName.length ? byName : all, on: named || byName.length > 0 };
  };
  return new Map(view.items.map((item) => [item.id, of(item)]));
}

/** The stretch of a plate or base that comes apart: a set length about the middle of its name. */
export function cut(box) {
  const middle = box.nameAt ?? (box.x0 + box.x1) / 2;
  return { ...box, x0: middle - CUT / 2, x1: middle + CUT / 2 };
}

/** Length and depth of each row about the part's middle: `keeps` is the share of the row above it. */
function sizes(rows, long, deep) {
  let share = 1;
  return rows.map(([item]) => {
    share *= item.keeps ?? 1;
    const narrowed = share < 1 ? Math.max(share * long, Math.min(LEAST_LONG, long)) : long;
    return { long: narrowed, deep: deep * (narrowed / long), share };
  });
}

/** Two items beside each other: each with its own share where both give one, else the row in two halves. */
function pairOf(row, size, long) {
  if (row.length < 2) return [{ from: -size.long / 2, long: size.long }];
  const own = row.every((item) => item.keeps !== undefined);
  const each = own ? row.map((item) => item.keeps * long) : row.map(() => (size.long - PAIR_GAP) / 2);
  const total = each[0] + PAIR_GAP + each[1];
  return [{ from: -total / 2, long: each[0] }, { from: -total / 2 + each[0] + PAIR_GAP, long: each[1] }];
}

/** How the stack of one view is measured: its footprint, its thickness and where it starts. */
export function measure(view, box, { whole, plate, gap }) {
  const rows = rowsOf(view.items);
  const foot = plate ? cut(box) : box;
  const long = Math.max(LEAST_LONG, foot.x1 - foot.x0);
  const middle = (foot.x0 + foot.x1) / 2;
  const shape = { rows, long, deep: foot.y1 - foot.y0, middle, y: (foot.y0 + foot.y1) / 2, top: box.z1 };
  const apart = gap ?? (view.items.length >= MANY ? CLOSE_GAP : GAP);
  if (whole) return { ...shape, thick: OVER_THICK, start: box.z1 + FIRST, apart, inPlace: false };
  if (plate) {
    const steps = view.form === 'steps';
    const thick = steps ? STEP_THICK : Math.max(BASE_THICK, (box.z1 - box.z0) / rows.length);
    return { ...shape, thick, start: box.z1 + FIRST, apart: gap ?? (steps ? STEP_APART : apart), inPlace: false };
  }
  return { ...shape, thick: (box.z1 - box.z0) / rows.length, start: box.z0, apart, inPlace: true };
}

/** The height of each stratum shut: in the part, or flat on its top. */
function shutAt(spec, box, level, count) {
  if (!spec.inPlace) return { z: box.z1, t: 0 };
  return { z: box.z0 + (level * (box.z1 - box.z0)) / count, t: (box.z1 - box.z0) / count };
}

/**
 * The slabs of one view, lowest first: {key, item, within, row, x0, x1, y0, y1, open: {z, t}, shut: {z, t}, lit,
 * face, side}. `gap` typed in the layout holds between every two sheets.
 */
export function slabsOf(view, box, lit, spec, { gap } = {}) {
  const state = litOf(view, lit);
  const any = [...state.values()].some((entry) => entry.on);
  // The sheets an `around` draws as blocks, and those a case stands over, among the links this set shows.
  const around = shownLinks(view, lit).map((entry) => entry.link).filter((link) => link.around);
  const block = (id) => around.find((link) => link.thick && link.around.includes(id));
  const thickOf = (item, t) => (block(item.id) ? Math.max(THICK_BLOCK, block(item.id).thick) : t);
  const rows = new Set(around.filter((link) => link.row));
  const dotsUnder = (id) => [...rows].filter((link) => link.around.includes(id) && rows.delete(link)).length * DOTS_ROOM;
  const lifted = shownLinks(view, lit).map((entry) => entry.link).filter((link) => link.enlarge);
  // What stands over a sheet takes room above it: a case, or a detail lifted off its face.
  const caseOver = (id) => Math.max(0, ...around.filter((link) => link.case && link.around.includes(id)).map((link) => link.case),
    ...lifted.filter((link) => link.from === id).map(() => RISE));
  const widths = sizes(spec.rows, spec.long, spec.deep);
  const slabs = [];
  let z = spec.start;
  for (let i = spec.rows.length - 1; i >= 0; i -= 1) {
    const row = spec.rows[i];
    const level = spec.rows.length - 1 - i;
    const size = widths[i];
    const places = pairOf(row, size, spec.long);
    const shut = shutAt(spec, box, level, spec.rows.length);
    const inner = [];
    let rowOn = false;
    z += Math.max(0, ...row.map((item) => dotsUnder(item.id)));
    row.forEach((item, at) => {
      const { named, mark, raised, on } = state.get(item.id);
      const { from, long } = places[at];
      rowOn ||= on;
      slabs.push({
        key: `${view.id}.${item.id}`, item, row: i, named, mark,
        x0: spec.middle + from, x1: spec.middle + from + long, y0: spec.y - size.deep / 2, y1: spec.y + size.deep / 2,
        open: { z, t: thickOf(item, spec.thick) }, shut, lit: on, face: on || !any,
        side: row.length > 1 && at === 0 ? 'left' : 'right',
      });
      if (raised.length) inner.push({ item, raised });
    });
    z += Math.max(...row.map((item) => thickOf(item, spec.thick))) + Math.max(0, ...row.map((item) => caseOver(item.id)));
    for (const { item, raised } of inner) {
      for (const sheet of [...raised].reverse()) {
        z += (gap ?? INNER_GAP) + dotsUnder(sheet.id);
        slabs.push({
          key: `${view.id}.${item.id}.${sheet.id}`, item: sheet, within: item.id, row: i, mark: sheet.mark,
          x0: spec.middle - spec.long / 2, x1: spec.middle + spec.long / 2,
          y0: spec.y - spec.deep / 2, y1: spec.y + spec.deep / 2,
          open: { z, t: thickOf(sheet, INNER_THICK) }, shut: { z: shut.z + shut.t, t: 0 }, lit: true, face: true, side: 'right',
        });
        z += thickOf(sheet, INNER_THICK) + caseOver(sheet.id);
        if (block(sheet.id)) z += BLOCK_GAP - (gap ?? INNER_GAP);
      }
    }
    const above = view.form === 'steps' && spec.rows[i - 1]?.some((item) => state.get(item.id).on);
    z += gap ?? (!any || rowOn || inner.length ? spec.apart : above ? STEP_GAP : Math.max(SHUT_GAP, NAME_ROOM - spec.thick));
  }
  return slabs;
}
