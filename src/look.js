// The look of the turning view, "look": "perspective". The style is written into the drawing; a design file
// never names a colour.
import { LEVEL_SIZE } from './levels.js';
import { SHEET_FILLS, openedStyle, restStyle } from './opened.js';

/** The turning view: a building in perspective. */
export const TURNING = 'perspective';
export const LOOKS = [TURNING];

const INK = 'var(--ink,#23272b)';
const PAPER = 'var(--paper,#fff)';
const ACCENT = 'var(--lit,#c25a00)';
const QUIET = 'var(--quiet,#666d74)';
export const MARK = `var(--mark,${SHEET_FILLS['--mark'][0]})`;

/** The faces and figure of a part of one kind, also where the part's body can lift. */
const ownOf = (P) => (part, shapes = ['polygon', '.figure']) => shapes
  .flatMap((shape) => [`${P} ${part}>${shape}`, `${P} ${part}>.body>${shape}`]).join(',');
const facesOf = (P) => (part, names) => names.map((name) => `${P} ${part} .${name}`).join(',');
const each = (places, make) => places.map(make).join(',');

const WORK = ['[data-place=built]', '[data-place=own]'];
/** People, ways in and outside systems: lit, they take the subject's colour on every face. */
export const BESIDE_LIT = ['front', 'entry', 'behind'].map((place) => `[data-place=${place}].lit`);
const SUBJECT = [...WORK, '[data-place=process]'];

// A lift: the body moves by a class on its part; the footprint and ties are there only then.
const lift = (P) => [
  `${P} .lift{opacity:0} ${P} .lifted>.lift{opacity:1}`,
  `${P} .lifted>.body{transform:translate(0,var(--up))}`,
  `${P} .lift .print{fill:var(--slab-top,#e6e3dc)}`, // the ground laid bare
  `${P} .lift .print,${P} .lift .tie{stroke:${QUIET};stroke-width:1;stroke-dasharray:1 3}`,
  `@media (prefers-reduced-motion:no-preference){${P} .body{transition:transform .6s} ${P} .lift{transition:opacity .6s}}`,
];

// The names of the layers: there only where the page framed room for them.
const levels = (P) => [
  `${P} .levels{display:none} ${P}[data-levels] .levels{display:inline}`,
  `${P} .levels .lead{stroke:${QUIET};stroke-width:1;stroke-dasharray:1 3}`,
  `${P} .levels text{font-size:${LEVEL_SIZE}px;letter-spacing:1.6px;text-transform:uppercase;text-anchor:start;`
    + `dominant-baseline:auto;fill:${QUIET}}`,
];

// Last, so that it wins: hovering the text outlines a part as it does without the look.
const hover = (P) => `${ownOf(P)('.lit-hover')},${P} g.view .lit-hover>polygon{stroke:${ACCENT};stroke-width:3}`;

// A flow is a pipe: pale with a quiet outline at rest, in the subject's tint where a stop lights both its ends.
const pipes = (P, tint) => [
  `${P} .way,${P} .collar{fill:${tint('--pipe')};stroke:${QUIET};stroke-width:.9;stroke-linejoin:round}`,
  `${P} .shade,${P} .shine{fill:none;stroke-linecap:butt;stroke-linejoin:round}`,
  `${P} .shade{stroke:${tint('--pipe-shade')}} ${P} .shine{stroke:${tint('--pipe-shine')}}`,
  `${P} .way.on,${P} .way.on~.collar{fill:${tint('--path')};stroke:${INK}}`,
  `${P} .way.on~.shade{stroke:${tint('--subject-side')}}`,
  `${P} .unbuilt .way{stroke-dasharray:5 4}`,
  `${P} .line .flow,${P} .leg.headed line.near{stroke:none}`,
  `${P} .line .head,${P} .leg .head{fill:${INK}}`,
  `${P} .line.tied .flow{fill:none;stroke:${INK};stroke-width:1.2;stroke-dasharray:1 3.5}`,
  `${P} .line.quiet{display:none} ${P} .line.quiet:has(.way.on){display:inline}`,
  `${P} .deck polygon{stroke:${INK};stroke-width:.8} ${P} .deck .top{fill:${tint('--pipe-shine')}} ${P} .deck .front,${P} .deck .side{fill:${tint('--pipe')}}`,
  `${P} .token polygon{stroke:${INK};stroke-width:.8;fill:${tint('--pipe-shine')}} ${P} .token.lit polygon{fill:${tint('--path')};stroke-width:1.6}`,
  `${P} line.tie{stroke:${QUIET};stroke-width:1;stroke-dasharray:1 3}`,
];

const style = (P, own, tint, opened) => [...own, ...pipes(P, tint), ...opened, ...lift(P), ...levels(P), hover(P)].join('\n');

// The turning view. Light comes from the upper left front: a top is the lightest face, a front is paper, the side
// that runs back is the shade. What a stop lights takes a stronger tint on every face, and a heavier outline.
export const TURNED_FILLS = {
  '--context-top': ['#fbfbf9', '#272b2f'], '--context-front': ['#fff', '#1b1e21'], '--context-side': ['#e9ebe9', '#14171a'],
  '--slab-top': ['#efede8', '#2d2c29'], '--slab-front': ['#e5e2db', '#252422'], '--slab-side': ['#d5d1c8', '#1a1918'],
  '--rest-top': ['#e4f0f2', '#213a3f'], '--rest-front': ['#fff', '#1b1e21'], '--rest-side': ['#cfe3e7', '#15292d'],
  '--subject-top': ['#b4d8df', '#37707b'], '--subject-front': ['#d3e8ec', '#2b5963'], '--subject-side': ['#8abcc7', '#1f4851'],
  '--path': ['#b4d8df', '#37707b'], '--floor': ['#f8f8f5', '#1f2326'], '--floor-edge': ['#3b4140', '#8a9290'],
  '--pipe': ['#e6edef', '#414a4f'], '--pipe-shade': ['#b6c4c8', '#1d2326'], '--pipe-shine': ['#ffffff', '#59656a'],
  ...Object.fromEntries(Object.entries(SHEET_FILLS).filter(([name]) => name !== '--mark')), // a line, not a surface
};
/** Outlines: context and ground, the design, the focus, and what a stop lights. */
export const WEIGHTS = { context: 0.9, work: 1.3, focus: 1.6, subject: 2.2 };

const turned = (name) => `var(${name},${TURNED_FILLS[name][0]})`;
const tones = (kind) => ['top', 'front', 'side'].map((face) => [face, turned(`--${kind}-${face}`)]);

function turnedParts(P) {
  const [own, faces] = [ownOf(P), facesOf(P)];
  const painted = (part, kind) => tones(kind).map(([face, value]) => `${faces(part, [face])}{fill:${value}}`);
  const lit = SUBJECT.map((part) => `${part}.lit`);
  return [
    `${own('[data-place]')}{stroke:${INK};stroke-width:${WEIGHTS.context}}`,
    ...painted('[data-place]', 'context'),
    `${P} [data-place] .figure{fill:${turned('--context-side')}}`,
    ...tones('slab').map(([face, value]) => `${P} .slab .${face}{fill:${value}}`),
    ...tones('rest').map(([face, value]) => `${each(SUBJECT, (part) => faces(part, [face]))}{fill:${value}}`),
    `${P} .proc .top{fill-opacity:1}`,
    `${each(SUBJECT, (part) => own(part, ['polygon']))}{stroke-width:${WEIGHTS.work}}`,
    `${own('.main', ['polygon'])}{stroke-width:${WEIGHTS.focus}}`,
    `${P}:has(.lit) .main:not(.lit)>polygon{stroke-width:${WEIGHTS.work}}`,
    // Ground and context are there already: a stop tints only their tops.
    `${faces('[data-place].lit', ['top'])}{fill:${turned('--rest-top')}}`,
    ...tones('subject').map(([face, value]) => `${each(lit, (part) => faces(part, [face]))}{fill:${value}}`),
    `${own('.lit')}{stroke:${INK};stroke-width:${WEIGHTS.subject}}`,
    // What is not part of the design stands back, shut or lit: a paler outline and name, and no tint on its top.
    `${own('[data-place=behind]')}{stroke:${QUIET}} ${P} [data-place=behind] .name text{fill:${QUIET}}`,
    ...BESIDE_LIT.flatMap((part) => [
      `${faces(part, ['top', 'front'])}{fill:${turned('--rest-top')}}`,
      `${faces(part, ['side'])},${P} ${part} .figure{fill:${turned('--rest-side')}}`,
      `${own(part)}{stroke:${MARK}}`,
      `${P} ${part} .name text{fill:${INK}}`,
    ]),
    `${P} .floor{fill:${turned('--floor')};stroke:${INK};stroke-width:.8}`,
    `${P} .edge{fill:${turned('--floor-edge')};stroke:${turned('--floor-edge')};stroke-width:.6}`,
    `${P} .ground polygon{stroke:${QUIET};stroke-width:1}`,
    `${P} g.look *{fill:none;stroke:${INK};stroke-width:.7} ${P} g.look .node{fill:${turned('--context-front')};stroke-width:1.1}`,
    `${P} .leg line{stroke:${INK};stroke-width:.9}`,
  ];
}
export const turnedStyle = () => {
  const P = '.drawing.perspective';
  return style(P, turnedParts(P), turned, [openedStyle(P), restStyle(P)]);
};

const root = (fills, mode) => `:root{${Object.entries(fills).map(([name, values]) => `${name}:${values[mode]}`).join(';')}}`;

/** What a page with the look adds to its own style, ahead of the design's theme. */
export function pageStyle() {
  const fills = { ...TURNED_FILLS, '--mark': SHEET_FILLS['--mark'] };
  // Beside the text, the page's clock times an opened view: no fade of the style's own.
  const view = '#stage .drawing.perspective g[data-made]';
  return `${root(fills, 0)}\n@media (prefers-color-scheme:dark){${root(fills, 1)}}\n`
    + `${view},${view} text{transition:none;animation:none}\n`;
}
