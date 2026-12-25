// The turning view is drawn closed, and each element carries the numbers it ends at where a stop opens something.
// Both drawings have the same elements, so only numbers differ: an attribute `a` that does is written again as
// `data-s-a`, and a group's box as `data-box0`. Upright boards and gates pass through two more places on the way:
// `data-p1-a` and `data-p2-a`, where they are not the closed ones.
const TAG = /<([a-zA-Z][\w-]*)((?:\s+[\w:-]+="[^"]*")*)\s*\/?>/g;
const ATTRIBUTE = /([\w:-]+)="([^"]*)"/g;

const tags = (svg) => [...svg.matchAll(TAG)].map((found) => ({
  found, name: found[1], attrs: new Map([...found[2].matchAll(ATTRIBUTE)].map(([, key, value]) => [key, value])),
}));

/** What an element gains: its other numbers, where they are not the closed ones. */
function gains(closed, settled, prefix) {
  return [...settled.attrs]
    .filter(([key, value]) => closed.attrs.get(key) !== value)
    .map(([key, value]) => ` ${key === 'data-box' && prefix === 'data-s-' ? 'data-box0' : `${prefix}${key}`}="${value}"`)
    .join('');
}

/** The closed drawing with the settled one's numbers on its elements. The root keeps the closed frame. */
export function carry(closed, settled, prefix = 'data-s-') {
  const [from, to] = [tags(closed), tags(settled)];
  if (from.length !== to.length || from.some((tag, i) => tag.name !== to[i].name)) {
    throw new Error('the closed and the settled drawing do not have the same elements');
  }
  let out = '';
  let done = 0;
  from.slice(1).forEach((tag, i) => {
    const added = gains(tag, to[i + 1], prefix);
    if (!added) return;
    const end = tag.found.index + tag.found[0].length;
    const close = tag.found[0].endsWith('/>') ? 2 : 1;
    out += closed.slice(done, end - close) + added;
    done = end - close;
  });
  return out + closed.slice(done);
}
