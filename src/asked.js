// What the stops of a design ask of its opened views: which items each lights, and which parts stay lit beside it.

/** The lit parts of a stop, and the lit items of each view it opens: an item is written `view.item`. */
export function splitLit({ lit = [], open = [] }) {
  const items = new Map(open.map((view) => [view, []]));
  const parts = [];
  for (const id of lit) {
    const view = open.find((name) => id.startsWith(`${name}.`));
    if (view) items.get(view).push(id.slice(view.length + 1));
    else parts.push(id);
  }
  return { parts, items };
}

/** The ids of the parts that some stop of the parsed text files lifts. */
export const liftedParts = (files) => [...new Set(files.flatMap(({ data }) => data.sections)
  .flatMap(({ picture = {} }) => picture.lift ?? []))];

/** {view: {lit: [a set for each stop that opens it], parts: [the parts those stops light]}} of parsed text files. */
export function askedOfViews(files) {
  const asked = {};
  const sections = files.flatMap(({ data }) => data.sections);
  for (const { picture = {} } of sections) {
    const { parts, items } = splitLit(picture);
    for (const [view, lit] of items) {
      asked[view] ??= { lit: [], parts: [] };
      asked[view].lit.push(lit);
      asked[view].parts = [...new Set([...asked[view].parts, ...parts])];
    }
  }
  return asked;
}
