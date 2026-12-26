// The look of an opened view and of what stands round it, in one place. Lengths and type are units of the drawing.

/** Opacity of the surroundings, by what the stop shows, and of their names on top of that. */
export const REST = { open: 0.13, path: 0.4, subject: 0.5 };
export const REST_NAME = 0.5; // open: names at half of the surroundings' own opacity
export const PATH_NAME = '#3b4140';
export const REST_MS = 800;

export const SHEET_LINE = 1.44;
export const SHEET_INNER = 0.75;
export const SHEET_QUIET_LINE = 0.92;
export const MARK_LINE = 0.8;
export const LINK_LINE = 1.5;
export const NAME_SIZE = 14.5;
export const INNER_SIZE = 13;
export const QUIET_SIZE = 11.5;
export const HALO = 5;
export const NAME_OFF = 34; // right of the part's right edge
export const LEADER = 0.6;
export const DOT = 1.5;
export const TIE = { wide: 0.7, dash: '1 3.5' };
export const OVERSHOOT = 5; // hairlines past a lit sheet's corners
export const PHONE = 767; // px: below it a frame is narrow, and hairlines are left out

/** The colours of the sheets, light and dark. A theme.css may set them again. */
export const SHEET_FILLS = {
  '--sheet-top': ['#f1f8f9', '#1f3a40'], '--sheet-side': ['#dcecef', '#182e33'], '--sheet-quiet': ['#f4f6f6', '#202427'],
  '--mark': ['#008096', '#6cc3d2'], '--mark-soft': ['#cfe6ea', '#2b5963'], '--mark-wash': ['#e3f1f4', '#21383d'],
};

/** Whether a theme gives state a colour of its own: the sheets then carry no sign of their own. */
export const colouredState = (theme = '') => /--state\s*:/.test(theme);

/**
 * How the surroundings stand at a stop: 'open' while a made view is open, else for a part of the building
 * 'path' where the stop lights a line and 'subject' where it lights a part, else '' (nothing fades).
 */
export function restOf({ view, lit = [] }, { opened, lines }) {
  if (opened) return 'open';
  if (!view || view === 'all' || !view.length) return '';
  if (lines) return 'path';
  return lit.length ? 'subject' : '';
}

const fill = (name) => `var(${name},${SHEET_FILLS[name][0]})`;
const INK = 'var(--ink,#23272b)';
const PAPER = 'var(--paper,#fff)';
const STATE = 'var(--state,var(--ink,#23272b))';

/** The opened view in the drawing under `P`. */
export function openedStyle(P) {
  const view = `${P} g.view`;
  const item = `${view} .item`;
  const lit = `${view} .lit-item`;
  return [
    `${item}>polygon{fill:${PAPER};stroke:${INK};stroke-width:${SHEET_QUIET_LINE}}`,
    `${item}>.side{fill:${fill('--sheet-quiet')}}`,
    `${lit}>polygon{stroke:${INK}}`,
    `${view} .item.open>.top,${view} .item.open>.front{fill:${fill('--sheet-top')}} ${view} .item.open>.side{fill:${fill('--sheet-side')}}`,
    `${lit}>.top,${lit}>.front{fill:${fill('--sheet-top')}} ${lit}>.side{fill:${fill('--sheet-side')}}`,
    `${view} .item.in-progress>polygon,${view} .item.not-started>polygon{stroke:${STATE}}`,
    `${view} .item.not-started>polygon{stroke-dasharray:5 4}`,
    `${view} .item>.inner{stroke-width:${SHEET_INNER}} ${view} .item>.outline{fill:none;stroke-width:${SHEET_LINE}}`,
    `${view} g.art *{stroke:var(--mark,${SHEET_FILLS['--mark'][0]});stroke-width:${MARK_LINE};fill:none}`,
    `${view} g.art .thin{stroke-width:.8} ${view} g.art .bold{stroke-width:2.4} ${view} g.art .hair{stroke-width:.25}`,
    `${view} g.art .expected{stroke-width:.8} ${view} g.art .expected.bold{stroke-width:2.4}`,
    `${view} .item g.art .shade{fill:color-mix(in srgb,${fill('--mark')} 60%,${PAPER})}`,
    `${view} g.art .paper{fill:${PAPER}} ${view} g.art .soft{fill:${fill('--mark-soft')}}`,
    `${view} .item g.art .wash{fill:${fill('--mark-wash')};fill-opacity:1} ${view} g.art .ink{fill:var(--mark,${SHEET_FILLS['--mark'][0]})}`,
    `${view} text{font-size:${NAME_SIZE}px;font-weight:500;stroke:${PAPER};stroke-width:${HALO}px}`,
    `${view} text.inner-name{font-size:${INNER_SIZE}px}`,
    `${view} text.dim{font-size:${QUIET_SIZE}px;font-weight:400;fill:var(--quiet,#6a706e)}`,
    `${view} .leader{stroke:${INK};stroke-width:${LEADER};fill:none} ${view} text.left{text-anchor:end} ${view} .dot{fill:${INK};stroke:none}`,
    `${view} .tie{stroke:var(--mark,${SHEET_FILLS['--mark'][0]});stroke-width:${TIE.wide};stroke-dasharray:${TIE.dash};`
      + 'stroke-linecap:round;fill:none}',
    `${view} .over{stroke:${INK};stroke-width:.55;fill:none}`,
    `${view} .item.in-progress>.over,${view} .item.not-started>.over{stroke:${STATE}}`,
    `@media (max-width:${PHONE}px){${view} .over{display:none}}`,
    // On a phone the names of what is not lit are left out; the lit ones are kept at 9 px or more by the page. The
    // names of compared lines stay, since their picture says nothing without them.
    `@media (max-width:${PHONE}px){${view} .label:has(.dim):not(:has(.compared)),${view} .label:has(.compared) text.dim:not(.compared),`
      + `${view} .linked.quiet text{display:none}}`,
    `${view} .step,${view} .link{stroke:var(--mark,${SHEET_FILLS['--mark'][0]});stroke-width:${LINK_LINE};fill:none}`,
    `${view} .link.case{stroke-width:1.3} ${view} .link.band{stroke-width:2.2} ${view} .link.ring{fill:${PAPER}}`,
    `${view} .link.spot{fill:none} ${view} .lifted{fill:${PAPER};stroke:var(--mark,${SHEET_FILLS['--mark'][0]});stroke-width:.9}`,
    `${view} .linked.quiet{opacity:.35}`,
    `${view} text.mid{text-anchor:middle}`,
    `${view} polygon.head{fill:var(--mark,${SHEET_FILLS['--mark'][0]});stroke:none}`,
    // Boards: their faces as a sheet's, their names painted on them, the space between compared lines filled pale.
    `${view} .shelf>polygon{fill:${PAPER};stroke:${INK};stroke-width:${MARK_LINE}} ${view} .shelf>.front{fill:${fill('--sheet-top')}} ${view} .shelf>.side{fill:${fill('--sheet-side')}}`,
    `${view} .board>.side{fill:${fill('--sheet-side')}} ${view} .board.item>.top,${view} .board.item>.front{stroke-width:${SHEET_LINE}}`,
    `${view} .gate>polygon{stroke-width:${MARK_LINE}} ${view} .gate.lit-item>polygon{stroke-width:${SHEET_LINE}}`,
    `${view} .gate>.front{fill:${PAPER}} ${view} .gate.lit-item>.front{fill:${fill('--sheet-top')}} ${view} .gate.lit-item>.side{fill:${fill('--sheet-side')}}`,
    `${P} .gates polygon{fill:${PAPER};stroke:${INK};stroke-width:${MARK_LINE};stroke-linejoin:round} ${P} .gates .not-started polygon{stroke-dasharray:5 4}`,
    `${P} .gates.lit polygon{fill:${fill('--sheet-top')};stroke-width:${SHEET_LINE}}`,
    `${view} text.on-board{stroke:none} ${view} text.on-board.beside{font-size:${QUIET_SIZE}px}`,
    `${view} text.on-board.high{fill:var(--mark,${SHEET_FILLS['--mark'][0]})}`,
    `${view} .item g.art .between{fill:${fill('--mark-soft')};stroke:none} ${view} .item>.bracket{fill:none;stroke:${INK};stroke-width:1.3}`,
  ].join('\n');
}

/** What stands round the subject of a stop, faded by the drawing's `data-rest`. */
export function restStyle(P) {
  const others = ':is(g,polygon,line,path,polyline):not([data-open]):not(.lit):not(.stays):not(.key):not(.key-sign):not(:has(>.way.on))';
  const faded = (kind) => `${P}[data-rest=${kind}]>${others}`;
  return [
    ...Object.entries(REST).map(([kind, opacity]) => `${faded(kind)}{opacity:${opacity}}`),
    `${faded('open')} text{opacity:${REST_NAME}}`,
    `${faded('path')} text{fill:${PATH_NAME}}`,
    `@media (prefers-color-scheme:dark){${faded('path')} text{fill:var(--ink,#e6e8ea)}}`,
    // Only on the stage: a still is read the moment it is drawn.
    `@media (prefers-reduced-motion:no-preference){#stage ${P}>*{transition:opacity ${REST_MS}ms}}`,
  ].join('\n');
}

/**
 * The same for words that stand by themselves in the drawing, as what a process takes in: the page marks the ones
 * that rest. It is the page's style, apart from the drawing's own.
 */
export function restWords() {
  const at = (kind) => `svg.drawing.perspective[data-rest=${kind}]>text.rests`;
  return [
    ...Object.entries(REST).map(([kind, opacity]) => `${at(kind)}{opacity:${kind === 'open' ? opacity * REST_NAME : opacity}}`),
    `${at('path')}{fill:${PATH_NAME}}`,
    `@media (prefers-color-scheme:dark){${at('path')}{fill:var(--ink,#e6e8ea)}}`,
  ].join('\n');
}
