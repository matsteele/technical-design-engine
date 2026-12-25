// The layers look: what a drawing gets when design.json says "look": "layers". White is context, grey is ground,
// one pale fill is the design at rest, its routes and what a stop touches that is not new, the strong fill is the
// stop's subject, the accent is what passes between levels. The style is written into the drawing; a design file never names a colour.
import { LEVEL_SIZE } from './levels.js';

export const LOOK = 'layers';
/** The turning view: a building in perspective. */
export const TURNING = 'perspective';
export const LOOKS = [LOOK, TURNING];

/** The properties the look adds: [light, dark]. A theme.css may set them again. */
export const FILLS = {
  '--path': ['#cfe6ea', '#24444a'],
  '--subject-top': ['#a9d3da', '#2a6570'],
  '--subject-front': ['#8fc6cf', '#255a64'],
  '--subject-side': ['#6fb0bb', '#1f4c55'],
};

const fill = (name) => `var(${name},${FILLS[name][0]})`;
const INK = 'var(--ink,#23272b)';
const PAPER = 'var(--paper,#fff)';
const ACCENT = 'var(--lit,#c25a00)';
const QUIET = 'var(--quiet,#666d74)';

const P = '.drawing.layers';
/** The faces and figure of a part of one kind, also where the part's body can lift. */
const own = (part, shapes = ['polygon', '.figure']) => shapes
  .flatMap((shape) => [`${P} ${part}>${shape}`, `${P} ${part}>.body>${shape}`]).join(',');
const faces = (part, names) => names.map((name) => `${P} ${part} .${name}`).join(',');
const each = (places, make) => places.map(make).join(',');

const WORK = ['[data-place=built]', '[data-place=own]'];
const SUBJECT = [...WORK, '[data-place=process]'];

const PARTS = [
  `${own('[data-place]')}{stroke:${INK};stroke-width:.9}`,
  `${faces('[data-place]', ['top', 'front', 'side', 'figure'])}{fill:${PAPER}}`,
  `${P} .slab .top{fill:var(--slab-top,#e6e3dc)} ${P} .slab .front{fill:var(--slab-front,#d6d2c8)}`,
  `${P} .slab .side{fill:var(--slab-side,#c3bfb4)}`,
  `${each(SUBJECT, (part) => faces(part, ['top']))}{fill:${fill('--path')}}`,
  `${P} .proc .top{fill-opacity:1}`,
  `${each(WORK, (part) => own(part, ['polygon']))}{stroke-width:1.3}`,
  `${own('.main', ['polygon'])},${own('.lit')}{stroke-width:1.8}`,
  // What a stop lights. The work and a plate are its subject, strong on every face. Ground and context are there
  // already: they take the pale fill, on the top only.
  `${faces('[data-place].lit', ['top'])}{fill:${fill('--path')}}`,
  `${each(SUBJECT, (part) => faces(`${part}.lit`, ['top']))}{fill:${fill('--subject-top')}}`,
  `${each(SUBJECT, (part) => faces(`${part}.lit`, ['front']))}{fill:${fill('--subject-front')}}`,
  `${each(SUBJECT, (part) => faces(`${part}.lit`, ['side']))}{fill:${fill('--subject-side')}}`,
  // The path surface: the stretch of a line a stop talks about.
  `${P} .way{display:none;fill:none;stroke:${fill('--path')};stroke-width:16;stroke-linejoin:round}`,
  `${P} .way.on{display:inline}`,
  `${P} .floor{stroke:${INK};stroke-width:.9}`,
  `${P} .leg line{stroke:${INK};stroke-width:.9}`,
  `${P} .leg.headed line{stroke:${ACCENT};stroke-width:1.6} ${P} .headed .head{fill:${ACCENT}}`,
];

const LIT_ITEM = `${P} g.view .lit-item`;
const VIEWS = [
  `${P} g.view .item>polygon{fill:${PAPER};stroke:${INK};stroke-width:.9}`,
  `${LIT_ITEM}>polygon{stroke:${INK};stroke-width:1.8}`,
  `${LIT_ITEM}>.top{fill:${fill('--subject-top')}} ${LIT_ITEM}>.front{fill:${fill('--subject-front')}}`,
  `${LIT_ITEM}>.side{fill:${fill('--subject-side')}}`,
  `${LIT_ITEM} g.art *{stroke:${INK}} ${LIT_ITEM} g.art .paper{fill:${PAPER}}`,
  `${LIT_ITEM} g.art .soft{fill:${fill('--subject-side')}} ${LIT_ITEM} g.art .ink{fill:${INK}}`,
];

// A lift: the body moves by a class on its part; the footprint and ties are there only then.
const LIFT = [
  `${P} .lift{opacity:0} ${P} .lifted>.lift{opacity:1}`,
  `${P} .lifted>.body{transform:translate(0,var(--up))}`,
  `${P} .lift .print{fill:var(--slab-top,#e6e3dc)}`, // the ground laid bare
  `${P} .lift .print,${P} .lift .tie{stroke:${QUIET};stroke-width:1;stroke-dasharray:1 3}`,
  `@media (prefers-reduced-motion:no-preference){${P} .body{transition:transform .6s} ${P} .lift{transition:opacity .6s}}`,
];

// The names of the layers: there only where the page framed room for them.
const LEVELS = [
  `${P} .levels{display:none} ${P}[data-levels] .levels{display:inline}`,
  `${P} .levels .lead{stroke:${QUIET};stroke-width:1;stroke-dasharray:1 3}`,
  `${P} .levels text{font-size:${LEVEL_SIZE}px;letter-spacing:1.6px;text-transform:uppercase;text-anchor:start;`
    + `dominant-baseline:auto;fill:${QUIET}}`,
];

// Last, so that it wins: hovering the text outlines a part as it does without the look.
const HOVER = `${own('.lit-hover')},${P} g.view .lit-hover>polygon{stroke:${ACCENT};stroke-width:3}`;

export const layersStyle = () => [...PARTS, ...VIEWS, ...LIFT, ...LEVELS, HOVER].join('\n');

const root = (mode) => `:root{${Object.entries(FILLS).map(([name, values]) => `${name}:${values[mode]}`).join(';')}}`;

/** What a page with the look adds to its own style, ahead of the design's theme. */
export const pageStyle = () => `${root(0)}\n@media (prefers-color-scheme:dark){${root(1)}}\n`;
