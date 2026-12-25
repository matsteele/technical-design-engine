// `decimals` of house.md: how the coordinates of a drawn SVG are printed, so that none has the form of a figure
// quoted to fewer places. Lengths, factors, shares and the words of the drawing are left as they are.
const EVERY = ['d', 'points', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'viewBox', 'data-box', 'data-left'];
const NUMBER = /-?\d+(?:\.\d+)?/g;

/** That many places, the last never 0: a 0 becomes 1. */
export function coordinate(text, places) {
  const printed = Number(text).toFixed(places);
  return printed.endsWith('0') ? `${printed.slice(0, -1)}1` : printed;
}

/** Each number of `text` that `takes` says is a coordinate, by its place among the numbers. */
function rewrite(text, places, takes = () => true) {
  let i = -1;
  return text.replace(NUMBER, (number) => (takes(i += 1) ? coordinate(number, places) : number));
}

/** A path: of an arc's seven numbers only the last two are a point. */
const path = (value, places) => value.replace(/[A-Za-z][^A-Za-z]*/g,
  (run) => rewrite(run, places, /^a/i.test(run) ? (i) => i % 7 >= 5 : undefined));

const ATTRIBUTE = {
  ...Object.fromEntries(EVERY.map((name) => [name, rewrite])),
  d: path,
  // The last two of a matrix, and of the four of a word's anchor, are places; those before are factors and shares.
  transform: (value, places) => value.replace(/(matrix|translate)\(([^)]*)\)/g,
    (all, kind, inner) => `${kind}(${rewrite(inner, places, kind === 'matrix' ? (i) => i >= 4 : undefined)})`),
  'data-at': (value, places) => rewrite(value, places, (i) => i >= 2),
};

/** The turning view writes where a number ends, or passes, as `data-s-`, `data-p1-` or `data-p2-` and the
 *  attribute, or `data-box0`: the same rule. */
const ruleFor = (name) => (name === 'data-box0' ? 'data-box' : name.replace(/^data-(?:s|p1|p2)-/, ''));

export function printCoordinates(svg, places) {
  return svg.replace(/<[A-Za-z][^>]*>/g, (tag) => tag.replace(/ ([\w-]+)="([^"]*)"/g, (all, name, value) => {
    const rule = ruleFor(name);
    return Object.hasOwn(ATTRIBUTE, rule) ? ` ${name}="${ATTRIBUTE[rule](value, places)}"` : all;
  }));
}
