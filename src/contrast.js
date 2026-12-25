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

/** The fills of one colour scheme: the look's, and over them what theme.css sets for it. */
function fillsOf(theme, mode) {
  const rule = [...theme.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/:root\s*\{([^{}]*)\}/g)][mode]?.[1] ?? '';
  const own = [...rule.matchAll(/(--[\w-]+)\s*:\s*([^;]+)/g)].map(([, name, value]) => [name, value.trim()]);
  return { ...Object.fromEntries(Object.entries(TURNED_FILLS).map(([name, values]) => [name, values[mode]])), ...Object.fromEntries(own) };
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
