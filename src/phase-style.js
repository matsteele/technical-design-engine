// The style of the phases: in the drawing with the look's own values as fallbacks, and in the page's properties from
// the design's theme. Written only where a design has phases.
import { REST_MS } from './opened.js';
import { DIMMED, phaseColours } from './phase-colours.js';

const P = '.drawing.perspective';
const INK = 'var(--ink,#23272b)';
const ACCENT = 'var(--lit,#c25a00)';
const WORK = ['[data-place=built]', '[data-place=own]', '[data-place=process]'];
const TOKENS = ['top', 'front', 'side'];

/** The rules of the drawing for `count` phases. */
export function phaseStyle(count) {
  const [light] = phaseColours(count);
  const v = (name) => `var(${name},${light[name]})`;
  const set = (pairs) => pairs.map(([name, from]) => `${name}:${v(from)}`).join(';');
  const phases = Array.from({ length: count }, (_, i) => i + 1);
  const at = `${P}[data-phase-at]`;
  const now = `${at} [data-when=now]`;
  const later = `${at} [data-when=later]`;
  const faces = (kind, from) => TOKENS.map((face) => [`--${kind}-${face}`, from(face)]);
  const course = (part, width, more = '') => `${P} ${part} .course polygon{stroke:${INK};stroke-width:${width}${more}}`;
  return [
    course('[data-place]', 0.9),
    ...WORK.map((part) => course(part, 1.3)),
    course('.main', 1.6),
    course('[data-place].lit', 2.2),
    ...['front', 'entry', 'behind'].map((place) => `${P} [data-place=${place}].lit .course polygon{stroke:var(--mark,#008096)}`),
    `${P} .lit-hover .course polygon{stroke:${ACCENT};stroke-width:3}`,
    ...phases.flatMap((n) => [
      `${P} .p${n} polygon,${P} .p${n} circle{fill:${v(`--phase-${n}`)}}`,
      `${P} .p${n} .digit{stroke:${v(`--phase-${n}-ink`)}}`,
    ]),
    `${P} .digit{fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}`,
    `${P} .bead circle,${P} .tile polygon{stroke:${INK};stroke-width:.8}`,
    // Hidden, not only clear: where the surroundings fade, a clear group would take their opacity.
    `${P} .pool{visibility:hidden;opacity:0} ${at} .pool[data-when=now]{visibility:visible;opacity:1} ${P} .pool polygon{stroke:none}`,
    `${P} .pool .outer{fill:${v('--pool-edge')}} ${P} .pool .inner{fill:${v('--pool')}}`,
    `${P} path.strip{opacity:0;fill:${v('--pool')};stroke:${v('--pool')};stroke-width:16;stroke-linejoin:round}`,
    `${at} [data-when=now]>path.strip{opacity:.6}`,
    // The ground and what is there stand back a step.
    `${at}{${set(DIMMED.map((name) => [`--${name}`, `--phase-dim-${name}`]))}}`,
    `${at} text.small{stroke:var(--floor,${light['--phase-dim-floor']})}`,
    // Not --slab-top: a line that is lit or later gives its own to what it holds, and the word is not on its faces.
    `${at} text.small[data-ground=slab]{stroke:${v('--phase-dim-slab-top')}}`,
    `${at} text.small[data-ground=paper]{stroke:var(--paper,#fff)}`,
    `${at}:has(.floor.away) text.small:not([data-ground=slab]){stroke:var(--paper,#fff)}`,      // a stop with `keep` that takes the floor out
    `${at} [data-place=behind] .name text,${at} text.band{fill:${v('--phase-dim-quiet')}}`,
    `${at} [data-when=past]{${set(faces('rest', (face) => `--phase-full-rest-${face}`))}}`,
    ...phases.map((n) => {
      const lit = (face) => `--phase-${n}-${face}`;
      return `${P}[data-phase-at="${n}"] [data-when=now]{${set([
        ...['subject', 'rest', 'context', 'slab'].flatMap((kind) => faces(kind, lit)),
        ['--path', lit('pipe')], ['--pipe-shine', lit('front')],
      ])};--mark:${INK}}`;
    }),
    // A mark on a lit top takes an ink that reads there; on a front or beside its part the drawing's ink reads.
    ...phases.flatMap((n) => {
      const art = `${P}[data-phase-at="${n}"] [data-when=now] g.art[data-on=top]`;
      const mark = v(`--phase-${n}-mark`);
      return [`${art} *{stroke:${mark}} ${art} .ink{fill:${mark}} ${art} .paper{fill:${v(`--phase-${n}-mark-paper`)}}`,
        `${art} .soft,${art} .shade,${art} .wash{fill:${v(`--phase-${n}-mark-soft`)}}`];
    }),
    `${now}>polygon,${now}>.body>polygon,${now}>.course polygon{stroke-width:2.2}`,
    `${now} .round polygon.rim{stroke-width:4.4}`,
    `${now} .way,${now} .collar{fill:var(--path,${light['--phase-1-pipe']});stroke:${INK}}`,
    `${now} .shade{stroke:var(--subject-side,${light['--phase-1-side']})}`,
    `${at} .line.quiet[data-when=now]{display:inline}`,
    `${at} .token[data-when=now] polygon{fill:var(--path,${light['--phase-1-pipe']})}`,
    `${at} .gates[data-when=now] polygon{fill:var(--subject-top,${light['--phase-1-top']})}`,
    // What is not built yet: paled toward the ground, outline and name in grey.
    `${later}{${set([
      ...['subject', 'rest', 'context', 'slab'].flatMap((kind) => faces(kind, (face) => `--phase-later-${face}`)),
      ['--pipe', '--phase-later-pipe'], ['--pipe-shade', '--phase-later-pipe-shade'], ['--pipe-shine', '--phase-later-pipe'],
      ['--quiet', '--phase-later-ink'], ['--ink', '--phase-later-ink'],
    ])};fill:var(--ink,${light['--phase-later-ink']})}`,
    `${later} text{fill:var(--ink,${light['--phase-later-ink']})}`,
    `${at} .token[data-when=later] polygon{fill:var(--rest-top);stroke:var(--ink)}`,
    `${at} .gates[data-when=later] polygon{fill:var(--rest-top);stroke:var(--ink)}`,
    ...phases.flatMap((n) => [
      `${at} .p${n}[data-when=later] polygon,${at} .p${n}[data-when=later] circle{fill:${v(`--phase-${n}-later`)}}`,
      `${at} .p${n}[data-when=later] .digit{stroke:${v(`--phase-${n}-later-ink`)}}`,
    ]),
    // The key: the phase being read is ringed and its name bold; a later one is pale.
    ...phases.flatMap((n) => [
      `${P}[data-phase-at="${n}"] .phase-key.k${n} .chip polygon{stroke-width:2.4}`,
      `${P}[data-phase-at="${n}"] .phase-key.k${n} text{font-weight:700;fill:${INK}}`,
      ...phases.filter((m2) => m2 > n).map((m) => (
        `${P}[data-phase-at="${n}"] .phase-key.k${m} .chip polygon{fill:${v(`--phase-${m}-later`)}}`
        + `${P}[data-phase-at="${n}"] .phase-key.k${m} .chip .digit{stroke:${v(`--phase-${m}-later-ink`)}}`)),
    ]),
    `${P} .phase-key .chip polygon{stroke:${INK};stroke-width:.9}`,
    // On the stage the change takes as long as the fade; a still is read the moment it is drawn.
    `@media (prefers-reduced-motion:no-preference){#stage ${P} :is(polygon,path,circle,text,line):not(g[data-made] *)`
      + `{transition:fill ${REST_MS}ms,stroke ${REST_MS}ms,opacity ${REST_MS}ms}#stage ${P} .pool{transition:opacity ${REST_MS}ms,visibility ${REST_MS}ms}}`,
  ].join('\n');
}

const root = (values) => `:root{${Object.entries(values).map(([name, value]) => `${name}:${value}`).join(';')}}`;

/** What the page adds for a design of `count` phases, ahead of the design's theme. */
export function phasePageStyle(count, theme) {
  const [light, dark] = phaseColours(count, theme);
  return `${root(light)}\n@media (prefers-color-scheme:dark){${root(dark)}}\n`
    + '.legend .phases{display:flex;flex-basis:100%;flex-wrap:wrap;gap:2px 16px}\n'
    + '.legend .phases>[role=listitem]{cursor:default;border-radius:3px}\n'
    + `.legend .phases [aria-current] .name{font-weight:700;color:${INK}}\n`
    + `.legend .phases [aria-current] svg.drawing polygon{stroke-width:2.6}\n`
    + Array.from({ length: count }, (_, i) => {
      const [tile, own] = [`.legend .phases [data-when=later] .p${i + 1}`, `--phase-${i + 1}-later`];
      return `${tile} polygon{fill:var(${own})}${tile} .digit{stroke:var(${own}-ink)}\n`;
    }).join('')
    + '@media (max-width:767px){.legend .phases .name{display:none}'
    + '.legend .phases [aria-current] .name,.legend .phases :focus .name{display:inline}}\n';
}
