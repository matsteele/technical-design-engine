// Fills the shell and runs the `draw` and `build` commands.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { extras } from './addons.js';
import { CallError, DesignError, ENGINE_ROOT, inside, loadConfig, versionNotice } from './config.js';
import { drawScene, loadDesign, readMarks, textsOf } from './design.js';
import { fontStyle } from './fonts.js';
import { frameData } from './frames.js';
import { escapeHtml } from './inline.js';
import { pageStyle } from './look.js';
import { markSheet } from './marksheet.js';
import { restWords } from './opened.js';
import { phasePageStyle } from './phase-style.js';
import { houseGuards } from './house.js';
import { switchable } from './scheme.js';
import { badFrames, badMoves, badStates, brokenLinks, liftFaults, missingParts, unknownRequirements } from './refs.js';
import { inline, renderText } from './text.js';

function fill(shell, regions) {
  let page = shell;
  for (const [region, body] of Object.entries(regions)) {
    const pattern = new RegExp(`(<!-- FILL: ${region} -->\\n)[\\s\\S]*?(<!-- /FILL -->)`);
    if (!pattern.test(page)) throw new Error(`page/shell.html has no region '${region}'`);
    page = page.replace(pattern, (all, open, close) => `${open}${body}${body && '\n'}${close}`);
  }
  return page;
}

// The shell's script ends by saying it ran; what is added goes before that, so a failure in it shows.
const READY = 'document.documentElement.dataset.ready';

/** The shell with the optional code a design asks for. */
function extended(shell, { script, style }) {
  let out = shell;
  if (style) out = out.replace('</style>', () => `${style}</style>`);
  if (script) out = out.replace(READY, () => `${script}\n${READY}`);
  return out;
}

// The host that runs a published artifact loads each of its features, the connectors among them, from here.
const HOSTED_RUNTIME = 'https://*.frame.claudeusercontent.com/_runtime/';

/** What "live" adds to the policy: the host's scripts for an add-on, the named host for a file of the design's own. */
function liveSources(live) {
  if (!live || typeof live === 'string') return { scripts: [], connects: [] };
  return live.addon ? { scripts: [HOSTED_RUNTIME], connects: [] } : { scripts: [live.host], connects: [live.host] };
}

/** The page's title in the bar, and without scripts the groups as links where there are two or more. */
function bar(title, groups) {
  const links = groups.map((group) => `<a href="#${group.first}">${escapeHtml(group.label)}</a>`).join('');
  const tabs = groups.length > 1 ? `\n<noscript><div id="groups">${links}</div></noscript>` : '';
  return `<b class="title">${escapeHtml(title)}</b>${tabs}`;
}

/** The content policy, with the hash of the page's one script and of the scripts of its mock-ups. */
function policy(shell, frameHashes, live, ownFont) {
  const script = /<script>([\s\S]*?)<\/script>/.exec(shell)[1];
  const { scripts, connects } = liveSources(live);
  const hashes = [`'sha256-${createHash('sha256').update(script).digest('base64')}'`, ...frameHashes, ...scripts];
  const connect = connects.length ? `connect-src ${connects.join(' ')}; ` : '';
  return `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${hashes.join(' ')}; ${connect}`
    + `style-src 'unsafe-inline'; img-src data:; ${ownFont ? 'font-src data:; ' : ''}form-action 'none'; base-uri 'none'">`;
}

/** What the page's script reads of design.json: the reading it opens in, and the addresses that moved. */
function openingMeta({ opens, moved, font }) {
  const meta = (name, content) => `<meta name="${name}" content="${escapeHtml(content)}">`;
  return [
    opens === 'scroll' ? meta('design-opens', 'scroll') : '',
    Object.keys(moved ?? {}).length ? meta('design-moved', JSON.stringify(moved)) : '',
    font ? meta('design-font', 'own') : '',
  ].filter(Boolean).join('\n');
}

/** The page of a design that loaded without errors: {html, refs}. */
export function renderPage(design) {
  const { sections, templates, refs, groups } = renderText(design.files, design.states, design);
  const used = [...new Set(refs.frames.map((frame) => frame.name))].filter((name) => design.frames.has(name));
  const { title, lede } = design.config;
  const { states, requirements } = design;
  // The head is rendered before the styles are chosen: a lede may hold a state phrase.
  const head = { states, requirements, refs, section: '', where: 'design.json', at: 'design.json', seen: null };
  for (const list of [refs.visible, refs.read]) list.push({ text: title, where: 'design.json', at: 'design.json' });
  const opening = inline(head, lede);
  const shipped = (name) => readFileSync(join(ENGINE_ROOT, 'page', name), 'utf8').replaceAll('\r\n', '\n');
  // The stage's one clock, in the script before anything moves it.
  const source = shipped('shell.html').replace('/* CLOCK */', () => shipped('move.js').trimEnd());
  const uses = { framesUsed: used.length > 0, stated: refs.states.length > 0, trailed: refs.trails.length > 0 };
  const added = extended(source, extras(design.live, uses));
  const { phases } = design.drawing;
  const phased = phases ? `\n${phasePageStyle(phases, design.theme)}` : '';
  const looked = design.drawing.turned ? extended(added, { style: `${pageStyle()}\n${restWords()}${phased}` }) : added;
  const shell = design.font.length ? extended(looked, { style: fontStyle(design.font) }) : looked;
  const html = fill(shell, {
    policy: policy(shell, [...new Set(used.flatMap((name) => design.frames.get(name).hashes))], design.config.live,
      design.font.length > 0),
    opens: openingMeta(design.config),
    title: `<title>${escapeHtml(title)}</title>`,
    theme: design.theme ? `<style>\n${design.theme}\n</style>` : '',
    head: `<h1>${escapeHtml(title)}</h1>\n<p>${opening}</p>`,
    bar: bar(title, groups),
    sections,
    drawing: design.drawing.svg,
    templates: [templates, ...used.map((name) => frameData(name, design.frames.get(name)))].filter(Boolean).join('\n'),
  });
  return { html: switchable(html), refs };
}

export const stopsOnErrors = (design) => [...design.errors.schema, ...design.errors.svg];

/** Writes a file of the design folder, through the check that it stays there. */
export function writeInside(folder, name, content) {
  const path = inside(folder, name);
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, content);
}

export const report = (lines) => { if (lines.length) process.stderr.write(`${lines.join('\n')}\n`); };

/** Load and render, or stop on everything that keeps a page from being made. */
function buildDesign(folder) {
  const design = loadDesign(folder);
  report(design.warnings.map((warning) => `warning: ${warning}`));
  const stop = (problems) => { if (problems.length) throw new DesignError(problems.join('\n')); };
  stop(stopsOnErrors(design));
  const { html, refs } = renderPage(design);
  stop([
    ...missingParts(design, refs), ...liftFaults(design, refs), ...brokenLinks(refs), ...badMoves(design, refs),
    ...badStates(design, refs),
    ...unknownRequirements(design, refs), ...badFrames(design, refs),
  ]);
  return { design, html, refs };
}

/** `build` publishes nothing, so it runs no guard: it says which the house has. */
function reportGuards(folder) {
  try {
    const { guards } = houseGuards(folder);
    if (guards) report([`not run by build: the guards ${guards.map((guard) => guard.name).join(', ')}; 'check --publish' runs them`]);
  } catch (error) {
    if (!(error instanceof DesignError)) throw error;
    report([`warning: ${error.message}`]);
  }
}

export function runBuild(folder) {
  const { design, html } = buildDesign(folder);
  const notice = versionNotice(design.config);
  if (notice) report([notice]);
  reportGuards(folder);
  // A drawing the design keeps itself is not copied over what `draw` wrote.
  if (design.config.drawing.endsWith('.json')) writeInside(folder, 'made/drawing.svg', design.drawingSource);
  writeInside(folder, 'page.html', html);
}

export function runDraw(folder, { step, flat }) {
  const config = loadConfig(folder);
  const name = config.drawing.endsWith('.json') ? config.drawing : 'scene.json';
  if (!name.endsWith('.json')) throw new CallError('no scene to draw');
  const design = { folder, config, warnings: [], sources: 0, files: [], errors: { schema: [], svg: [] } };
  textsOf(design);
  report(design.errors.schema);
  const svg = drawScene(design, name, { ...(step && { step }), ...(flat && { flat }) });
  report(design.warnings.map((warning) => `warning: ${warning}`));
  writeInside(folder, 'made/drawing.svg', svg);
  writeInside(folder, 'made/marks.svg', markSheet(readMarks(design)));
}
