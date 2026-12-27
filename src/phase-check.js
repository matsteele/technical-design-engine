// What the colours of a design's phases must keep, in both schemes, as they are drawn.
import { fillsOf } from './contrast.js';
import { MARK_ON, colourFaults, contrast, lab, phaseColours } from './phase-colours.js';
import { de00 } from './phase-distance.js';

const READ = 4.5; // of a number on its colour, and of a name on a face
const GREY = 8; // in L*, between one phase and the next, so that they part on a grey print
const APART = 10; // CIEDE2000, from the colours that already mean something on the page
// As the page draws them where theme.css says nothing.
const SIGNS = [['--lit', '#c25a00', '#ff9d3d'], ['--sme', '#a3336f', '#e57bb3'], ['--done', '#3a7d55', '#7cbf96']];
const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
const said = (value) => value.toFixed(1);

function schemeFaults(colours, signs, count) {
  const found = [];
  for (let n = 1; n <= count; n += 1) {
    const name = `--phase-${n}`;
    const own = colours[name];
    const number = contrast(colours[`${name}-ink`], own);
    if (number < READ) {
      found.push(`${name}-ink on ${name} is ${said(number)} to 1; a number needs ${READ} to 1: change one of the two`);
    }
    if (n < count) {
      const next = `--phase-${n + 1}`;
      const grey = Math.abs(lab(own)[0] - lab(colours[next])[0]);
      if (grey < GREY) found.push(`${name} is ${said(grey)} L* from ${next}; neighbours need ${GREY}: make one lighter or darker`);
    }
    for (const [sign, value] of signs) {
      const far = de00(own, value);
      if (far < APART) found.push(`${name} is ${said(far)} from ${sign} (CIEDE2000); it needs ${APART}: choose another colour for ${name}`);
    }
    for (const [on, [ink, faces]] of Object.entries(MARK_ON)) {
      if (on === 'air') continue; // the same under every phase: measured once, below
      for (const face of faces) {
        const shown = contrast(colours[ink === 'mark' ? `${name}-mark` : ink], colours[`${name}-${face}`]);
        const where = face === 'pipe' ? 'a lit tablet' : `a lit ${face}`;
        if (shown < READ) found.push(`a mark on ${where} of ${name} is ${said(shown)} to 1; it needs ${READ} to 1: choose another ${name}`);
      }
    }
    const read = contrast(colours['--ink'], colours[`${name}-front`]); // names stand on fronts
    if (read < READ) found.push(`a name on the lit front of ${name} is ${said(read)} to 1; it needs ${READ} to 1: choose another ${name}`);
  }
  const later = contrast(colours['--phase-later-ink'], colours['--phase-later-front']);
  if (later < READ) {
    found.push(`a name on a part of a later phase is ${said(later)} to 1; it needs ${READ} to 1: set --ink further from --floor and --rest-front`);
  }
  const [ink, open] = MARK_ON.air;
  for (const face of open) {
    const shown = contrast(colours[ink], colours[face]);
    const what = face.replace('--phase-dim-', '--');
    if (shown < READ) found.push(`a mark in the open, on ${what}, is ${said(shown)} to 1; it needs ${READ} to 1: set ${what} further from --ink`);
  }
  return [...found, ...groundFaults(colours)];
}

// What is here already stands on faces that a phase stop dims: [the face, what it is called, what to change].
const GROUNDS = [
  ['--phase-dim-floor', '--floor'], ['--phase-dim-slab-top', '--slab-top'], ['--phase-dim-slab-front', '--slab-front'],
  ['--phase-dim-context-front', '--context-front'], ['--phase-dim-rest-front', '--rest-front'],
];

function groundFaults(colours) {
  return GROUNDS.flatMap(([face, name]) => [['--ink', 'a name'], ['--phase-dim-quiet', 'a quiet name']].flatMap(([ink, what]) => {
    const read = contrast(colours[ink], colours[face]);
    return read >= READ ? [] : [`${what} on ${name}, dimmed at a phase stop, is ${said(read)} to 1; it needs ${READ} to 1: `
      + `set ${name} further from --ink, or --ground-drop lower`];
  }));
}

/** What `check` fails of the colours of a design with `count` phases, under this theme. */
export function phaseColourFaults(theme, count) {
  const unmixable = colourFaults(theme, count);
  if (unmixable.length) return unmixable;
  const drawn = phaseColours(count, theme);
  return ['light', 'dark'].flatMap((scheme, mode) => {
    const fills = fillsOf(theme, mode);
    const signs = SIGNS.map(([name, ...values]) => [name, HEX.test(fills[name] ?? '') ? fills[name] : values[mode]]);
    return schemeFaults({ ...drawn[mode], '--ink': HEX.test(fills['--ink'] ?? '') ? fills['--ink'] : ['#23272b', '#e6e7e8'][mode] }, signs, count)
      .map((fault) => `${scheme}: ${fault}`);
  });
}
