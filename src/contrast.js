// The turning view's promise: a stop's subject stands out from the design at rest, light and dark, with the
// design's own theme. Measured in L*, the lightness the eye sees.
import { TURNED_FILLS, WEIGHTS } from './look.js';

export const LEAST = { top: 8, front: 8, side: 12, weight: 1.35 };

const linear = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

/** L* of a #rgb or #rrggbb colour, or null where it is written another way. */
export function lightness(colour) {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour)?.[1];
  if (!hex) return null;
  const long = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  const y = [0, 2, 4].reduce((sum, at, i) => sum + linear(parseInt(long.slice(at, at + 2), 16) / 255)
    * [0.2126, 0.7152, 0.0722][i], 0);
  return y > (6 / 29) ** 3 ? 116 * Math.cbrt(y) - 16 : ((29 / 3) ** 3) * y;
}

/** What theme.css sets for one colour scheme. */
function themeOf(theme, mode) {
  const rule = [...theme.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/:root\s*\{([^{}]*)\}/g)][mode]?.[1] ?? '';
  return Object.fromEntries([...rule.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)].map(([, name, value]) => [name, value.trim()]));
}

// The page's own, of page/shell.html.
const PAGE_FILLS = { '--paper': ['#fff', '#17191c'], '--ink': ['#23272b', '#e6e7e8'] };

/** The fills of one colour scheme: the look's, and over them what theme.css sets for it. */
export function fillsOf(theme, mode) {
  const look = Object.entries({ ...TURNED_FILLS, ...PAGE_FILLS }).map(([name, values]) => [name, values[mode]]);
  return { ...Object.fromEntries(look), ...themeOf(theme, mode) };
}

// Two colours that meet: words need a step of lightness, a box must not stand out from the floor as a hole.
const WORDS = 40;
const BOXES = 50;
const PAIRS = [
  ['--paper', '--ink'], ['--floor', '--ink'], ['--context-front', '--ink'], ['--subject-front', '--ink'],
  ['--rest-front', '--ink'], ['--slab-front', '--ink'], ['--floor', '--context-front'],
];

/** Where a theme sets one colour of a pair and leaves the other to the look, and the two no longer read. */
export function themeGaps(theme = '') {
  return ['light', 'dark'].flatMap((scheme, mode) => {
    const [own, fills] = [themeOf(theme, mode), fillsOf(theme, mode)];
    return PAIRS.flatMap((pair) => {
      const left = pair.filter((name) => !(name in own));
      const [a, b] = pair.map((name) => lightness(fills[name]));
      if (left.length !== 1 || a === null || b === null) return [];
      const words = pair.includes('--ink');
      if (words ? Math.abs(a - b) >= WORDS : Math.abs(a - b) <= BOXES) return [];
      const [set] = pair.filter((name) => name in own);
      return [`${scheme}: theme.css sets ${set} and leaves out ${left[0]}, which keeps the look's ${fills[left[0]]}: `
        + `${words ? 'words cannot be read' : 'boxes stand out from the floor as holes'}; set ${left[0]} in both rules`];
    });
  });
}

export function contrastFaults(theme = '') {
  const colours = ['light', 'dark'].flatMap((scheme, mode) => {
    const fills = fillsOf(theme, mode);
    return ['top', 'front', 'side'].flatMap((face) => {
      const names = [`--subject-${face}`, `--rest-${face}`];
      const [subject, rest] = names.map((name) => lightness(fills[name]));
      if (subject === null || rest === null) return [`${scheme}: write ${names.join(' and ')} as #rrggbb, so that they can be compared`];
      const apart = Math.abs(subject - rest);
      return apart >= LEAST[face] ? [] : [`${scheme}: ${names[0]} is ${apart.toFixed(1)} L* from ${names[1]}; `
        + `a stop's subject needs at least ${LEAST[face]}`];
    });
  });
  const weights = ['work', 'focus'].filter((kind) => WEIGHTS.subject / WEIGHTS[kind] < LEAST.weight)
    .map((kind) => `the outline of a stop's subject is not ${LEAST.weight} times as heavy as that of ${kind}`);
  return [...colours, ...weights];
}
