// Where the sheets of an opened view stand, for one set of lit items. World units: x along, y back, z up.
const SHEET_DEEP = 44;
export const THICK = 9;
export const FIRST = 24; // between the part's top and the lowest sheet
const GAP = 8; // above an unlit sheet
const LIT_GAP = 43; // above a lit sheet, and above every sheet where none is lit: its face shows
const STEP_GAP = 22; // above a closed step under a lit one: room for the arrow's head
const INNER_GAP = 30;
const INNER_SHARE = 0.8;
const PAIR_GAP = 10; // between the two sheets that stand beside each other

/** The items in rows from the top down: an item that stands beside another shares its row. */
export function rowsOf(items) {
  const rows = [];
  for (const item of items) {
    if (item.beside && rows.at(-1)?.length === 1) rows.at(-1).push(item);
    else rows.push([item]);
  }
  return rows;
}

/** The length of each row: `keeps` is the share of the row above it. */
function lengths(rows, long) {
  let share = 1;
  return rows.map(([item]) => {
    share *= item.keeps ?? 1;
    return long * share;
  });
}

/**
 * The sheets of one view over the box `part` (or from the height `part.start`, beside it), lowest first:
 * {item, x0, x1, y0, y1, z, side, open, lit, row}. `lit` holds the ids of the lit items.
 * `open` is true where the sheet shows its face and mark.
 */
export function stackSheets(view, part, lit) {
  const rows = rowsOf(view.items);
  const long = part.x1 - part.x0;
  const wide = lengths(rows, long);
  const middle = (part.x0 + part.x1) / 2;
  const y0 = (part.y0 + part.y1) / 2 - SHEET_DEEP / 2;
  const sheets = [];
  let z = part.start ?? part.z1 + FIRST;
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    const row = rows[i];
    const start = middle - wide[i] / 2;
    const each = row.length > 1 ? (wide[i] - PAIR_GAP) / 2 : wide[i];
    let open = !lit.length;
    let inner = [];
    row.forEach((item, at) => {
      const on = lit.includes(item.id);
      const x0 = start + at * (each + PAIR_GAP);
      const side = row.length > 1 && at === 0 ? 'left' : 'right';
      sheets.push({ item, x0, x1: x0 + each, y0, y1: y0 + SHEET_DEEP, z, lit: on, open: on || !lit.length, side, row: i });
      if (on && item.inside?.length) inner = [{ item, x0, long: each }];
      open ||= on;
    });
    z += THICK;
    for (const { item, x0, long: under } of inner) {
      const short = under * INNER_SHARE;
      for (const sheet of [...item.inside].reverse()) {
        z += INNER_GAP;
        const from = x0 + (under - short) / 2;
        const box = { x0: from, x1: from + short, y0, y1: y0 + SHEET_DEEP, z };
        sheets.push({ ...box, item: sheet, lit: true, open: true, side: 'right', row: i, within: item.id });
        z += THICK;
      }
    }
    const under = view.form === 'steps' && rows[i - 1]?.some((item) => lit.includes(item.id));
    z += open ? LIT_GAP : under ? STEP_GAP : GAP;
  }
  return sheets;
}
