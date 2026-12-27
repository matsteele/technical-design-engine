// The sheet of stops: every section's picture as a small picture on one page, with warnings.
// `lit or open` and the frame are read as the page reads them.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DesignError, ENGINE_ROOT } from './config.js';
import { loadDesign } from './design.js';
import { f0 } from './fmt.js';
import { escapeHtml, tokenize } from './inline.js';
import { restOf, restWords } from './opened.js';
import { itemOf } from './refs.js';
import { report, stopsOnErrors, writeInside } from './page.js';
import { lightOnly } from './scheme.js';
import { elements, parse, serialize } from './svg.js';
import { renderText } from './text.js';

const STILL_ROOM = [1200, Infinity]; // a still's column on a desktop, and no limit to its height
const LIT = '.drawing .lit polygon,.drawing .lit .figure{stroke:var(--lit,#c25a00);stroke-width:3}';

// The page's own rule for names the frame cuts, run on every picture of the sheet.
const cropSource = () => readFileSync(join(ENGINE_ROOT, 'page', 'crop.js'), 'utf8').replaceAll('\r\n', '\n');
const crop = () => `${cropSource()}
for (const svg of document.querySelectorAll('.picture > svg')) {
  cropNames(svg, JSON.parse(svg.dataset.stop), svg.getAttribute('viewBox').split(' ').map(Number), JSON.parse(svg.dataset.whole));
}
`;
const hashOf = (script) => createHash('sha256').update(script).digest('base64');

const shell = (cells, style, script = crop()) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Sheet of stops</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hashOf(script)}'; style-src 'unsafe-inline'; img-src data:">
<style>
body{font:14px/1.4 Helvetica,Arial,sans-serif;margin:24px;background:#fff;color:#23272b}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:16px}
article{border:1px solid #d4d4ce;border-radius:6px;padding:12px}
h2{font-size:15px;margin:0 0 8px} h3{font-size:12px;margin:8px 0 2px;color:#666d74}
ul{margin:0;padding-left:18px} .picture>svg{width:100%;height:260px;object-fit:contain} text.cropped,.away{opacity:0!important}
.mark{border-left:4px solid #c25a00;padding:2px 8px;margin:8px 0 0;background:#fbf2e8}
${style}
</style></head><body><h1>Sheet of stops</h1><main>
${cells.join('\n')}
</main><script>${script}</script></body></html>
`;

// The page's own framing rule, read from the file the page embeds.
const page = new Function(`${cropSource()}\nreturn { stopFrame, closedKeep, keptParts, phaseParts, whenOf };`)();
const { stopFrame } = page;

/** Whether a stop has `keep`, opens nothing and so leaves no part of the drawing on the picture. */
export const leftEmpty = (stop, drawing) => page.closedKeep(stop)
  && ![...page.keptParts(stop, boxesOf(stop, drawing))].some((id) => drawing.parts.has(id));

/** The parts that the phase a stop names builds. */
export const phasedAt = (stop, drawing) => page.phaseParts(boxesOf(stop, drawing), stop);

/** The parts a stop lists in `view`: none where it opens nothing and has `keep`, as the page leaves `view` unused. */
export const viewed = (stop) => (stop.view === 'all' || page.closedKeep(stop) ? [] : stop.view);

const opensMade = (stop, { views }) => stop.open.some((name) => views.get(name)?.made);

/** The box of a part as the stop ends: the settled one where the stop opens something. */
const partBox = (stop, id, drawing) => (opensMade(stop, drawing) && drawing.ends?.get(id)) || drawing.parts.get(id);

/** The drawing as the rule reads it: the box of each part and opened view, as `querySelector` would find them. */
const boxesOf = (stop, drawing, { parts, views, facts, levels } = drawing) => ({
  querySelectorAll(selector) {
    const phase = Number(/\[data-phase~="(\d)"\]/.exec(selector)?.[1]);
    return [...facts ?? []].filter(([, found]) => found.phases?.includes(phase)).map(([name]) => ({ dataset: { part: name } }));
  },
  querySelector(selector) {
    if (selector === 'g.levels') return levels === undefined ? null : { dataset: { left: levels } };
    const [, kind, name] = /id="(part|open)-([^"]+)"/.exec(selector);
    const view = kind === 'open' ? views.get(name) : undefined;
    const box = kind === 'open' ? view?.box : parts.has(name) && partBox(stop, name, drawing);
    if (!box || (selector.includes('[data-made]') && !view?.made)) return null;
    const slab = kind === 'part' && facts.get(name).slab;
    return { dataset: { box: box.join(' '), part: view?.part, with: view?.with, lift: kind === 'part' ? facts.get(name).up : undefined },
      classList: { contains: (cls) => cls === 'slab' && slab } };
  },
});

/** The frame of a stop, as the page frames its still on a desktop window. */
export function frameOf(stop, drawing) {
  const view = stop.view === 'all' ? 'all' : stop.view.length ? stop.view : undefined;
  return stopFrame(boxesOf(stop, drawing), { ...stop, view }, drawing.stops, drawing.whole, STILL_ROOM, false);
}

const openedParts = (stop, { views }) => stop.open.map((view) => views.get(view)?.part ?? view);

/** The parts a hand-drawn view stands over: they are not drawn. A made view rises from its part, which stays. */
const coveredParts = (stop, drawing) => openedParts({
  open: stop.open.filter((id) => !drawing.views.get(id)?.made || drawing.views.get(id).apart),
}, drawing);

/** Lit, open, or named in `view` or `keep`, and inside the frame. */
function shown(stop, id, drawing) {
  const listed = [...viewed(stop), ...(stop.keep ?? []), ...stop.lit, ...phasedAt(stop, drawing)];
  if (!listed.includes(id) && !openedParts(stop, drawing).includes(id)) return false;
  if (stop.view === 'all' && !stop.box) return true;
  const [x, y, w, h] = frameOf(stop, drawing).frame;
  const [px, py, pw, ph] = partBox(stop, id, drawing);
  return x <= px + pw / 2 && px + pw / 2 <= x + w && y <= py + ph / 2 && py + ph / 2 <= y + h;
}

const within = (a, b) => [...a].every((id) => b.has(id));

/** Whether `view` holds what `id` names: a part, a line by both its ends, a view or its item by the view's part. */
function framed(view, id, drawing) {
  if (view.has(id)) return true;
  if (id.includes('>')) return id.split('>').every((end) => view.has(end));
  const made = drawing.views.get(id) ?? drawing.views.get(itemOf(drawing, id)?.view);
  return Boolean(made) && (view.has(made.part) || view.has(made.with));
}

const quoted = (ids) => ids.map((id) => `'${id}'`).join(', ');

/** Why a stop is two moves, or null. Zooming in on what opens, or pulling back from what closes, is one. */
function twoMoves(before, stop, drawing) {
  const [old, now] = [before, stop].map((s) => (s.view === 'all' ? null : new Set(s.view)));
  const was = new Set(before.open);
  const is = new Set(stop.open);
  const opened = [...is].filter((id) => !was.has(id));
  const closed = [...was].filter((id) => !is.has(id));
  if (opened.length && closed.length) return `opens ${quoted(opened)} and closes ${quoted(closed)}`;
  const sameView = old === null || now === null ? old === now : old.size === now.size && within(old, now);
  if (sameView || now === null) return null;
  const inFrame = (ids) => ids.every((id) => framed(now, id, drawing));
  // The page frames a made view itself, whatever `view` lists.
  if (opened.length && !stop.box && opened.every((id) => drawing.views.get(id)?.made)) return null;
  const subject = [...stop.lit, ...opened, ...phasedAt(stop, drawing)];
  if (subject.length && inFrame(subject)) return null;
  if (opened.length) return inFrame(opened) ? null : `opens ${quoted(opened)} and the frame moves away from it`;
  if (!closed.length || inFrame(closed) || (old !== null && within(old, now))) return null;
  return `closes ${quoted(closed)} and the frame moves away from it`;
}

const state = (s) => JSON.stringify([
  s.view === 'all' ? s.view : [...s.view].sort(), [...s.lit].sort(), [...s.open].sort(), s.lift ?? [], s.box, s.phase,
]);

function marks(stop, before, drawing) {
  const found = [];
  if (before && state(stop) === state(before)) found.push('repeats the stop before');
  const used = [...stop.names, ...stop.lit, ...stop.open, ...(stop.lift ?? []), ...(stop.view === 'all' ? [] : stop.view)];
  const unknown = [...new Set(used)].filter((id) => !drawing.parts.has(id) && !drawing.views.has(id) && !drawing.flows.has(id)
    && !itemOf(drawing, id)?.item);
  found.push(...unknown.map((id) => `unknown part: ${id}`));
  found.push(...stop.names.filter((id) => drawing.parts.has(id) && !shown(stop, id, drawing))
    .map((id) => `not shown: ${id}`));
  const moves = before && twoMoves(before, stop, drawing);
  if (moves) found.push(`two moves: ${moves}`);
  return found;
}

/** A copy of the drawing with the stop applied. Ids are prefixed so copies do not clash. */
function picture(stop, drawing) {
  const root = parse(drawing.svg);
  const { frame, levels } = frameOf(stop, drawing);
  root.attrs.set('viewBox', frame.map(f0).join(' '));
  if (levels) root.attrs.set('data-levels', '');
  root.attrs.delete('width');
  root.attrs.delete('height');
  const { view, lit, open, lift, keep, phase } = stop;
  root.attrs.set('data-stop', JSON.stringify({ view, lit, open, lift, keep, phase }));
  if (phase) root.attrs.set('data-phase-at', String(phase));
  root.attrs.set('data-whole', JSON.stringify(drawing.whole));
  const covered = coveredParts(stop, drawing);
  const ended = opensMade(stop, drawing);
  for (const node of elements(root)) {
    if (ended) settleElement(node);
    applyStop(node, stop, covered);
    const phases = stop.phase && node.attrs.get('data-phase');
    if (phases) node.attrs.set('data-when', page.whenOf(phases.split(' ').map(Number), stop.phase));
  }
  applyRest(root, stop, drawing);
  return serialize(root);
}

/** The surroundings fade as the page fades them: see restOf. */
function applyRest(root, stop, drawing) {
  if (!drawing.turned) return;
  const made = stop.open.filter((id) => drawing.views.get(id)?.made).map((id) => drawing.views.get(id).part);
  const lines = [...elements(root)].some((node) => node.attrs.get('class') === 'way on');
  const rest = restOf(stop, { opened: made.length > 0, lines });
  if (rest) root.attrs.set('data-rest', rest);
  const gated = stop.open.map((id) => drawing.views.get(id)).filter((view) => view?.with);
  const filed = stop.lit.filter((id) => id.endsWith('.file')).map((id) => id.slice(0, -5));
  const stays = [...made, ...gated.map((view) => view.with), ...filed];
  for (const node of root.children) {
    // What a process takes in fades with it.
    if (node.name === 'text' && node.attrs.has('data-from') && !stop.lit.includes(node.attrs.get('data-from'))) {
      node.attrs.set('class', `${node.attrs.get('class') ?? ''} rests`.trim());
    }
  }
  for (const node of elements(root)) {
    const flow = gated.some((view) => node.attrs.get('data-from') === view.part && node.attrs.get('data-to') === view.with);
    if (flow || stays.includes(node.attrs.get('data-part'))) node.attrs.set('class', `${node.attrs.get('class') ?? ''} stays`.trim());
  }
}

/** The settled numbers of an element, put on it: see src/settled.js. */
function settleElement({ attrs }) {
  for (const [name, value] of [...attrs]) {
    if (name.startsWith('data-s-')) attrs.set(name.slice(7), value);
    if (name === 'data-box0') attrs.set('data-box', value);
  }
}

/** A made view shows the set of the items the stop lights, or the one where none is lit. */
function showSet(view, name, stop) {
  const key = stop.lit.filter((id) => id.startsWith(`${name}.`)).map((id) => id.slice(name.length + 1)).sort().join(' ');
  const sets = view.children.filter((child) => typeof child !== 'string' && child.attrs.has('data-lit'));
  const wanted = sets.find((set) => set.attrs.get('data-lit') === key) ?? sets.find((set) => set.attrs.get('data-lit') === '');
  for (const set of sets) if (set !== wanted) set.attrs.set('style', 'display:none');
}

/** A line's pipe is lit where the stop lights both its ends. */
function showWay(line, stop) {
  const way = line.children.find((child) => typeof child !== 'string' && child.attrs.get('class') === 'way');
  const ends = [line.attrs.get('data-from'), ...(line.attrs.get('data-to') ?? '').split(' ')];
  const named = ends.slice(1).some((to) => stop.lit.includes(`${ends[0]}>${to}`));
  if (way && (named || ends.every((id) => stop.lit.includes(id)))) way.attrs.set('class', 'way on');
}

function applyStop(node, stop, covered) {
  for (const [name, value] of node.attrs) node.attrs.set(name, value.replaceAll('url(#', `url(#${stop.id}-`));
  const href = node.attrs.get('href');
  if (href) node.attrs.set('href', `#${stop.id}-${href.slice(1)}`);
  if (node.attrs.has('data-from')) showWay(node, stop);
  if (node.attrs.get('class') === 'token') {
    const line = node.attrs.get('data-item');
    const lit = stop.lit.includes(node.attrs.get('data-token')) || stop.lit.includes(line)
      || line.split('>').every((id) => stop.lit.includes(id));
    if (lit) node.attrs.set('class', 'token lit');
  }
  if (stop.lit.includes(node.attrs.get('data-file'))) node.attrs.delete('style');
  if (stop.lit.includes(node.attrs.get('data-gates'))) node.attrs.set('class', 'gates lit');
  const id = node.attrs.get('id');
  if (id === undefined) return;
  const [kind, name] = [id.slice(0, 5), id.slice(5)];
  const given = { lit: stop.lit, lifted: stop.lift ?? [] };
  for (const [word, ids] of Object.entries(given)) {
    if (kind === 'part-' && ids.includes(name)) node.attrs.set('class', `${node.attrs.get('class') ?? ''} ${word}`.trim());
  }
  if (kind === 'part-' && covered.includes(name)) node.attrs.set('style', 'visibility:hidden');
  if (kind === 'open-' && node.attrs.has('data-made')) showSet(node, name, stop);
  if (kind === 'open-' && stop.open.includes(name)) node.attrs.delete('style');
  else if (kind === 'open-') node.attrs.set('style', 'display:none');
  if (kind === 'part-' || kind === 'open-') node.attrs.set(`data-${kind.slice(0, 4)}`, name);
  node.attrs.set('id', `${stop.id}-${id}`);
}

const items = (values) => values.map((v) => `<li>${escapeHtml(v)}</li>`).join('') || '<li>nothing</li>';

/** {text, html} of a list of stops over a drawing that readDrawing returned. */
export function makeSheet(stops, read) {
  const whole = parse(read.svg).attrs.get('viewBox').split(/[\s,]+/).map(Number);
  const drawing = { ...read, whole, stops };
  const lines = [];
  const cells = stops.map((stop, i) => {
    const title = tokenize(stop.title).map((token) => token.text).join('');
    const lit = [...stop.lit.map((id) => `${id} (lit)`), ...stop.open.map((id) => `${id} (open)`),
      ...(stop.lift ?? []).map((id) => `${id} (lifted)`), ...(stop.phase ? [`phase ${stop.phase} (its parts)`] : [])];
    const found = marks(stop, stops[i - 1], drawing);
    lines.push(`${i + 1}. ${title} [${stop.id}]`, `   named: ${stop.names.join(', ') || 'nothing'}`,
      `   lit or open: ${lit.join(', ') || 'nothing'}`, ...found.map((mark) => `   warning, ${mark}`));
    return `<article><h2>${i + 1}. ${escapeHtml(title)}</h2><div class="picture">${picture(stop, drawing)}</div>`
      + found.map((mark) => `<p class="mark">${escapeHtml(mark)}</p>`).join('')
      + `<h3>Named</h3><ul>${items(stop.names)}</ul><h3>Lit or open</h3><ul>${items(lit)}</ul></article>`;
  });
  const styles = drawing.turned ? `${LIT}\n${restWords()}` : LIT;
  return { text: `${lines.join('\n')}\n`, html: lightOnly(shell(cells, styles)) };
}

export function runSheet(folder) {
  const design = loadDesign(folder);
  report(design.warnings.map((warning) => `warning: ${warning}`));
  const errors = stopsOnErrors(design);
  if (errors.length) throw new DesignError(errors.join('\n'));
  const { stops } = renderText(design.files, design.states, design).refs;
  if (!stops.length) throw new DesignError('no section has a picture');
  const { text, html } = makeSheet(stops, design.drawing);
  writeInside(folder, 'made/sheet.html', html);
  process.stdout.write(text);
}
