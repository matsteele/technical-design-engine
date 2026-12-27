// Every colour of the phases, computed once at build from the design's own theme, for light and dark, as #rrggbb.
import { fillsOf } from './contrast.js';

// The proposal's five-step ramp, [colour, the number on it] in light and dark, and the steps each count of phases uses.
const RAMP = [
  [['#30237f', '#ffffff'], ['#5348aa', '#ffffff']],
  [['#4f47b0', '#ffffff'], ['#7d78e0', '#12191b']],
  [['#6c66cf', '#ffffff'], ['#9f9bee', '#12191b']],
  [['#948fe6', '#222222'], ['#c1bdf7', '#12191b']],
  [['#e3bd33', '#222222'], ['#fdf0a8', '#12191b']],
];
const STEPS = { 2: [1, 5], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 4, 5] };
// The faces of a lit part and its pipe, as [L*, chroma] at the hue of the phase, light and dark.
const TONE = [
  { top: [76, 40], front: [92, 13], side: [62, 44], pipe: [80, 30] },
  { top: [60, 40], front: [36, 30], side: [25, 26], pipe: [52, 34] },
];
const LIT = { top: 3, side: -6 }; // the light on a lit part
const GROUND = [['#22343a', 0.15], ['#000000', 0.28]];
const POOL = [['#fffbe6', '#f1f0dc'], ['#56645a', '#36423f']];
export const DIMMED = [
  'floor', 'slab-top', 'slab-front', 'slab-side', 'context-top', 'context-front', 'context-side',
  'rest-top', 'rest-front', 'rest-side', 'pipe', 'pipe-shade', 'pipe-shine',
];
const INK_REACH = 4.6;
const MOST_DROP = 0.5;
const QUIET = ['#666d74', '#9aa1a8']; // as the page has it, and the side of a box below
const SIDE = ['#d5d5cf', '#1f2327'];

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const rgb = (hex) => {
  const short = hex.length === 4;
  return [0, 1, 2].map((i) => parseInt(short ? hex[1 + i].repeat(2) : hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255);
};
const written = (values) => `#${values.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`;
/** `share` of the first colour over the second. */
export const mix = (top, under, share) => {
  const [a, b] = [rgb(top), rgb(under)];
  return written(a.map((v, i) => share * v + (1 - share) * b[i]));
};
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const luminance = (hex) => rgb(hex).map(linear).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

/** [L*, a*, b*] of a colour. */
export function lab(hex) {
  const [r, g, b] = rgb(hex).map(linear);
  const xyz = [
    (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047,
    0.2126729 * r + 0.7151522 * g + 0.072175 * b,
    (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883,
  ];
  const [x, y, z] = xyz.map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** The colour at this lightness, chroma and hue, its chroma lowered until a screen can show it. */
function lch(light, chroma, hue) {
  for (let c = chroma; ; c -= 1) {
    const [a, b] = [c * Math.cos(hue), c * Math.sin(hue)];
    const fy = (light + 16) / 116;
    const back = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
    const [x, y, z] = [0.95047 * back(fy + a / 500), back(fy), 1.08883 * back(fy - b / 200)];
    const found = [
      3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
      -0.969266 * x + 1.8760108 * y + 0.041556 * z,
      0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
    ];
    if (c <= 0 || found.every((v) => v >= -0.0005 && v <= 1.0005)) return written(found.map((v) => gamma(Math.max(0, v))));
  }
}

/** The ink mixed into a face until a name reads on it. */
function reach(ink, face) {
  for (let i = 8; i < 20; i += 1) {
    const found = mix(ink, face, i / 20);
    if (contrast(found, face) >= INK_REACH) return found;
  }
  return ink;
}

/** The greyed ink where it reads on a paled course, else white or black, whichever reads best. */
const readable = (ink, face) => (contrast(ink, face) >= INK_REACH ? ink
  : [ink, '#ffffff', '#000000'].reduce((best, next) => (contrast(next, face) > contrast(best, face) ? next : best)));

const share = (value) => {
  const found = /^\s*(\d*\.?\d+)\s*(%?)\s*$/.exec(value ?? '');
  const read = found ? Number(found[1]) / (found[2] ? 100 : 1) : null;
  return read !== null && read <= MOST_DROP ? read : null;
};

/**
 * Where a mark can stand, and the ink it takes there on the faces it must read on: [its ink, those faces]. `mark` is
 * the phase's own, `--ink` the drawing's. Every mark a part draws names one of these, and `check` measures each.
 */
export const MARK_ON = {
  top: ['mark', ['top', 'pipe']], // a lit top, and a tablet on its pipe
  front: ['--ink', ['front']], // where names stand: a front, a screen, a cloud, a seal
  air: ['--ink', ['--phase-dim-floor', '--pool', '--pool-edge']], // beside a part, over the ground
};

/** A part's mark on a lit top, or on the pipe tone under a tablet: the ink where it reads on both, else black or white. */
function markColours(ink, faces, paper, soft) {
  const least = (colour) => Math.min(...faces.map((face) => contrast(colour, face)));
  if (least(ink) >= INK_REACH) return { mark: ink, 'mark-paper': paper, 'mark-soft': soft };
  const mark = least('#000000') > least('#ffffff') ? '#000000' : '#ffffff';
  return { mark, 'mark-paper': faces[0], 'mark-soft': faces[0] };
}

/** The colour properties of a theme that the phases mix from, and that are not written as #rrggbb. */
export function colourFaults(theme, count) {
  const own = [...Array.from({ length: count }, (_, i) => [`--phase-${i + 1}`, `--phase-${i + 1}-ink`]).flat(),
    ...DIMMED.map((name) => `--${name}`), '--ink', '--quiet', '--paper', '--side', '--pool', '--pool-edge'];
  return ['light', 'dark'].flatMap((scheme, mode) => {
    const fills = fillsOf(theme, mode);
    const drop = fills['--ground-drop'];
    const unread = drop !== undefined && share(drop) === null
      ? [`${scheme}: theme.css writes --ground-drop as '${drop}': write a share from 0 to ${MOST_DROP}, such as .15 or 15%`] : [];
    return [...unread, ...own.filter((name) => fills[name] !== undefined && !HEX.test(fills[name]))
      .map((name) => `${scheme}: theme.css writes ${name} as '${fills[name]}': write it as #rrggbb, so that the phases can mix it`)];
  });
}

/** One scheme's colours, {property: value}. */
function schemeColours(count, theme, mode) {
  const fills = fillsOf(theme, mode);
  const plain = fillsOf('', mode);
  // Written out in full: the look writes some of its own as #rgb.
  const hex = (name, otherwise = plain[name]) => written(rgb(HEX.test(fills[name] ?? '') ? fills[name] : otherwise));
  const out = {};
  const ink = hex('--ink');
  const drop = share(fills['--ground-drop']) ?? GROUND[mode][1];
  const dim = {};
  for (const name of DIMMED) {
    dim[name] = mix(GROUND[mode][0], hex(`--${name}`), drop);
    out[`--phase-dim-${name}`] = dim[name];
    out[`--phase-full-${name}`] = hex(`--${name}`);
  }
  const floor = dim.floor;
  // The quiet names, of outside systems and layers, must still read once the ground has darkened under them.
  const faces = ['floor', 'slab-top', 'slab-front', 'context-top', 'context-front', 'rest-front'].map((name) => dim[name]);
  const quiet = hex('--quiet', QUIET[mode]);
  const darker = Array.from({ length: 21 }, (_, i) => mix(ink, quiet, i / 20));
  out['--phase-dim-quiet'] = darker.find((colour) => faces.every((face) => contrast(colour, face) >= INK_REACH)) ?? ink;
  for (const face of ['top', 'front', 'side']) out[`--phase-later-${face}`] = mix(floor, dim[`rest-${face}`], 0.65);
  const laterInk = reach(ink, out['--phase-later-front']);
  out['--phase-later-ink'] = laterInk;
  for (const name of ['pipe', 'pipe-shade']) out[`--phase-later-${name}`] = mix(floor, dim[name], 0.6);
  STEPS[count].forEach((step, i) => {
    const n = i + 1;
    const [colour, number] = RAMP[step - 1][mode];
    const own = hex(`--phase-${n}`, colour);
    const [, a, b] = lab(own);
    const hue = Math.atan2(b, a);
    // A grey of the theme's own stays grey.
    const most = Math.hypot(a, b) < 8 ? Math.hypot(a, b) : Infinity;
    out[`--phase-${n}`] = own;
    out[`--phase-${n}-ink`] = hex(`--phase-${n}-ink`, number);
    for (const [face, [light, chroma]] of Object.entries(TONE[mode])) {
      out[`--phase-${n}-${face}`] = lch(light + (LIT[face] ?? 0), Math.min(chroma, most), hue);
    }
    const marked = markColours(ink, [out[`--phase-${n}-top`], out[`--phase-${n}-pipe`]], hex('--paper'), hex('--side', SIDE[mode]));
    for (const [name, value] of Object.entries(marked)) out[`--phase-${n}-${name}`] = value;
    out[`--phase-${n}-later`] = mix(own, floor, 0.45);
    out[`--phase-${n}-later-ink`] = readable(reach(ink, out[`--phase-${n}-later`]), out[`--phase-${n}-later`]);
  });
  out['--pool'] = hex('--pool', POOL[mode][0]);
  out['--pool-edge'] = hex('--pool-edge', POOL[mode][1]);
  return out;
}

/** [light, dark] colours of a design of `count` phases under this theme. */
export const phaseColours = (count, theme = '') => [0, 1].map((mode) => schemeColours(count, theme, mode));
