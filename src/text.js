// Validated text files as the markup page/shell.html styles, plus everything the text names.
import { cutOutside, escapeHtml, firstSentence, readText, renderTokens, tokenize } from './inline.js';
import { ITEM_KINDS } from './schema.js';

const LABELS = [['read', 'Read'], ['until', 'Until decided'], ['settled_by', 'Settled by']];

const attribute = (name, value) => (value ? ` ${name}="${escapeHtml(value)}"` : '');

/** Render the text files in page order. `states` maps a key to {state, url}, `requirements` an id to {id, text, part}. */
export function renderText(files, states, { requirements = null, glossary = null } = {}) {
  const refs = {
    parts: [], links: [], states: [], visible: [], questions: [], sections: [], points: [], x: [], stops: [], marks: [], frames: [],
    written: [], steps: [], trails: [], read: [],
  };
  // `seen` holds the glossary terms already expanded where the text now is; outside a section nothing is expanded.
  const context = {
    states, requirements, glossary, refs, templates: [], section: '', where: '', at: '', seen: null, group: null, count: 0,
  };
  for (const { id, text } of requirements?.values() ?? []) {
    const entry = { text, where: `requirements.json, '${id}'`, at: 'requirements.json' };
    refs.visible.push(entry);
    refs.read.push(entry);
  }
  for (const [term, text] of glossary ?? []) {
    const entry = { text, where: `glossary.json, '${term}'`, at: 'glossary.json' };
    refs.visible.push(entry);
    refs.read.push(entry);
  }
  const groups = [];
  // Where no file names a group, neighbouring sections under one eyebrow are one, for the tabs and the numbers only.
  context.byEyebrow = !files.some(({ data }) => data.group) && grouped(files.flatMap(({ data }) => data.sections));
  context.groups = groups;
  const html = files.map(({ name, data }) => {
    countX(context, data, name);
    enterGroup(context, data.group);
    if (data.group && data.group !== groups.at(-1)?.name) groups.push({ name: data.group, label: plain(data.group), first: data.sections[0]?.id });
    Object.assign(context, { where: `${name}, group`, at: name });
    const group = data.group ? `<p class="group">${inline(context, data.group)}</p>\n` : '';
    const names = data.trail && readTrail(context, data, name);
    let at;                                                     // a section with none is where the one before it is
    return group + data.sections.map((section) => {
      at = section.at ?? at;
      return renderSection(context, section, name, names && { names, at });
    }).join('\n');
  });
  return { sections: html.join('\n'), templates: context.templates.join('\n'), refs, groups };
}

/** A group is its heading and all that follows, up to another heading. */
function enterGroup(context, name) {
  if (!name || name === context.group?.name) return;
  context.group = { name, number: (context.group?.number ?? 0) + 1 };
  context.count = 0;                        // stops are numbered within their group
}

const plain = (text) => readText(tokenize(text));

/** An eyebrow's group, its part before the first " · " outside a link or code, and the label after it. */
const headOf = (eyebrow = '') => cutOutside(eyebrow, ' · ');

/**
 * Whether the eyebrows are groups and not labels: no name comes back after another, and one run at least holds two
 * sections. A section with no eyebrow goes on with the run before it.
 */
function grouped(sections) {
  const runs = [];
  for (const { eyebrow } of sections) {
    const name = plain(headOf(eyebrow)[0]) || (runs.at(-1)?.name ?? '');
    if (name === runs.at(-1)?.name) runs.at(-1).count += 1;
    else runs.push({ name, count: 1 });
  }
  return new Set(runs.map((run) => run.name)).size === runs.length && runs.some((run) => run.count > 1);
}

/**
 * The number line over a title: the stop's number in its group, the group, and the eyebrow as its label. A group is a
 * file's `group`, or without any a run of sections under one eyebrow, up to its first " · ".
 */
function numberLine(context, { eyebrow }) {
  let group = context.group ? plain(context.group.name) : '';
  let label = eyebrow ?? '';
  if (context.byEyebrow) {
    group = context.run ?? '';
    const [head, rest = ''] = headOf(label);
    if (head) {
      readHead(context, head);
      [group, label] = [plain(head), rest];
    }
    if (group !== (context.run ?? '')) {
      context.groups.push({ name: group, label: group, first: context.section });
      [context.run, context.count] = [group, 0];
    }
  } else if (group && `${label} · `.toLowerCase().startsWith(`${group} · `.toLowerCase())) {
    label = label.slice(group.length + 3);                    // the number line does not say the group twice
  }
  context.count += 1;
  const parts = [group && escapeHtml(group), label && inline(context, label)].filter(Boolean);
  return `<p class="eyebrow"><b>${String(context.count).padStart(2, '0')}</b>${parts.map((part) => ` · ${part}`).join('')}</p>\n`;
}

/** A group's name is printed as plain words, and read as any string is: its words, its links and its parts. */
function readHead(context, head) {
  const seen = context.seen;
  context.seen = null;
  inline(context, head);
  context.seen = seen;
}

/** The tokens of one whole string, noted as it is read before anything splits it. */
function whole(context, text) {
  const tokens = tokenize(text);
  context.refs.read.push({ text: readText(tokens), where: context.where, at: context.at });
  return tokens;
}

export const inline = (context, text) => renderTokens(whole(context, text), context);

function countX(context, object, where) {
  for (const key of Object.keys(object.x ?? {})) context.refs.x.push({ key, where });
}

/** A trail's names, read once for the file, as its group heading is: {name, html} each. */
function readTrail(context, { trail, sections }, file) {
  Object.assign(context, { where: `${file}, trail`, at: file, section: sections[0].id });
  return trail.map((name) => ({ name, html: inline(context, name) }));
}

/** Where a section stands among a few names, the current one marked. */
function renderTrail(context, { names, at }) {
  context.refs.trails.push(at);
  const items = names.map(({ name, html }) => `<li${name === at ? ' aria-current="step"' : ''}>${html}</li>`);
  return `<ol class="trail" aria-label="Where this is">${items.join('')}</ol>\n`;
}

function renderSection(context, section, file, trail) {
  context.section = section.id;
  context.where = `${file}, section '${section.id}'`;
  context.at = section.id;
  const above = trail ? renderTrail(context, trail) : '';
  context.seen = new Set();
  context.refs.sections.push({ id: section.id, where: context.where });
  countX(context, section, context.where);
  const named = context.refs.parts.length;
  const eyebrow = numberLine(context, section);
  const title = inline(context, section.title);
  const opener = section.opener ? `<p class="opener">${inline(context, section.opener)}</p>\n` : '';
  const body = renderBody(context, section.body);
  let picture = '';
  if (section.picture) {
    const names = [...new Set(context.refs.parts.slice(named).map((ref) => ref.part))];
    context.refs.stops.push({ ...stopOf(section, names), group: context.group });
    picture = attribute('data-picture', JSON.stringify(section.picture));
  }
  context.seen = null;
  const run = context.byEyebrow ? attribute('data-group', context.run) : '';
  return `<section id="${section.id}"${run}${picture}>\n${eyebrow}<h2>${title}</h2>\n${above}${opener}${body}\n</section>`;
}

/** A section's picture as the sheet and the checks read it. */
function stopOf(section, names) {
  const { view = 'all', lit = [], open = [], lift = [], keep, narrow, box, phase } = section.picture;
  return { id: section.id, title: section.title, view, lit, open, lift, keep, narrow, box, phase, names };
}

/** Neighbouring points and questions share one list. */
function renderBody(context, body) {
  const out = [];
  let points = [];
  const flush = () => {
    if (points.length) out.push(`<ul class="points">\n${points.join('\n')}\n</ul>`);
    points = [];
  };
  for (const item of body) {
    const kind = ITEM_KINDS.find((name) => name in item);
    if (kind === 'text') points.push(renderPoint(context, item));
    else if (kind === 'question') points.push(renderQuestion(context, item));
    else {
      flush();
      out.push(BLOCKS[kind](context, item));
    }
  }
  flush();
  return out.join('\n');
}

const BLOCKS = {
  heading: (context, item) => `<h3>${inline(context, item.heading)}</h3>`,
  steps: (context, item) => renderSteps(context, item.steps),
  table: (context, item) => renderTable(context, item.table),
  para: (context, item) => `<p>${inline(context, item.para)}${renderMore(context, item.more)}</p>`,
};

/** A list of steps. A written `step` is the number the reader sees, and those after it count on from it. */
function renderSteps(context, steps) {
  let number = 0;
  const numbers = [];
  const items = steps.map((step) => {
    number = step.step ?? number + 1;
    numbers.push(number);
    if (typeof step === 'string') return `<li>${inline(context, step)}</li>`;
    return renderPoint(context, step, attribute('value', step.step?.toString()));
  });
  const written = steps.some((step) => step.step);
  context.refs.steps.push({ numbers, written, group: context.group, where: context.where });
  return `<ol>\n${items.join('\n')}\n</ol>`;
}

function renderTable(context, { head, rows, caption }) {
  const row = (cells, tag) => `<tr>${cells.map((cell) => `<${tag}>${inline(context, cell)}</${tag}>`).join('')}</tr>`;
  const top = caption ? `<caption>${inline(context, caption)}</caption>\n` : '';
  return `<table>\n${top}${row(head, 'th')}\n${rows.map((cells) => row(cells, 'td')).join('\n')}\n</table>`;
}

/** A line that starts with its own number is marked, so that it takes no dash. */
const numbered = (text) => (/^\d+[.)]\s/.test(text) ? ' class="num"' : '');
/** The number itself stands apart, so that the page can set it where the dash would be. */
const setApart = (html) => html.replace(/^\d+[.)](?=\s)/, '<span class="no">$&</span>');

function renderBlock(context, block) {
  if (typeof block === 'string') return `<p${numbered(block)}>${setApart(inline(context, block))}</p>`;
  if (block.table) return renderTable(context, block.table);
  if (block.frame) return renderFrame(context, block);
  return `<ul>${block.list.map((entry) => `<li${numbered(entry)}>${setApart(inline(context, entry))}</li>`).join('')}</ul>`;
}

/** The empty holder the page fills when the drawer opens. */
function renderFrame(context, { frame, note }) {
  context.refs.frames.push({ name: frame, where: context.where });
  const under = note ? `\n<p>${inline(context, note)}</p>` : '';
  return `<div class="frame" data-frame="${frame}"></div>${under}`;
}

/** What a drawer's button says it holds, where that is one table or one list. */
function holds(blocks) {
  if (blocks.length !== 1) return '';
  const [{ table, list }] = blocks;
  const [kind, count, noun] = table ? ['table', table.rows.length, 'row'] : ['list', list?.length, 'item'];
  if (count === undefined) return '';
  return ` <span style="color:var(--quiet)">(${kind}, ${count} ${noun}${count === 1 ? '' : 's'})</span>`;
}

/** One drawer for each entry, numbered in page order. */
function renderMore(context, more = []) {
  return more.map(({ label, blocks }) => {
    const number = context.templates.length + 1;
    const outer = context.seen;
    context.seen = null;                      // a button's words open the drawer and hold no tip
    const title = inline(context, label);
    context.seen = new Set();                 // a drawer is read on its own
    const content = blocks.map((block) => renderBlock(context, block)).join('\n');
    context.seen = outer;
    context.templates.push(`<template id="drawer-${number}"><h2>${title}</h2>\n${content}</template>`);
    return ` <button type="button" data-drawer="${number}">${title}${holds(blocks)}</button>`;
  }).join('');
}

/** The attributes of a list item, recording its id and the parts it is about. */
function itemAttributes(context, item, marks = []) {
  countX(context, item, context.where);
  for (const part of item.about ?? []) {
    context.refs.parts.push({ part, where: context.where, section: context.section, via: 'about' });
  }
  let id = '';
  if (item.id) {
    context.refs.points.push({ id: item.id, section: context.section, where: context.where });
    id = `${context.section}/${item.id}`;
  }
  return attribute('id', id) + attribute('data-mark', marks.join(' ')) + attribute('data-about', (item.about ?? []).join(' '));
}

/**
 * The mark that sums the states of one point's phrases, drawn as its bullet: a shape for each sum, its word read
 * out. Empty where the point has none. page/live.js writes the same three.
 */
function stateSum(context, keys) {
  const states = keys.map((key) => context.states.get(key)?.state).filter(Boolean);
  if (!states.length) return '';
  let sum = 'not started';
  if (states.every((state) => state === 'exists')) sum = 'done';
  else if (states.some((state) => state !== 'not-started')) sum = 'started';
  return `<span class="sum" data-sum="${sum}" role="img" aria-label="${sum}"></span>`;
}

/** Words that show their source on hover and focus. */
const sourced = (words, source) => (source ? `<span data-ref="${escapeHtml(source)}">${words}</span>` : words);

/** Renders what a point holds under its own address, where it has an id: an exception can then name it. */
function atPoint(context, id, render) {
  const outer = context.at;
  if (id) context.at = `${context.section}/${id}`;
  const html = render();
  context.at = outer;
  return html;
}

/** A source is shown on hover only, and is read by the words check as any string is. */
function noteSource(context, source, name) {
  if (source) context.refs.read.push({ text: source, where: `${context.section}, ${name}, source`, at: context.at });
}

const renderPoint = (context, point, numbered) => atPoint(context, point.id, () => pointItem(context, point, numbered));
const renderQuestion = (context, question) => atPoint(context, question.id, () => questionItem(context, question));

function pointItem(context, point, numbered = '') {
  const stated = context.refs.states.length;
  const attributes = numbered + itemAttributes(context, point, point.mark ? [point.mark] : []);
  const tokens = whole(context, point.text);
  const name = point.id ?? tokens.map((token) => token.text).join('').slice(0, 40);
  context.refs.written.push({ text: point.text, point: name, section: context.section });
  noteSource(context, point.source, name);
  const [head, tail] = point.lead === undefined ? firstSentence(tokens) : [whole(context, point.lead), tokens];
  const lead = sourced(renderTokens(head, context), point.source);
  const gap = point.lead === undefined ? '' : ' ';
  const rest = renderTokens(tail, context);   // rendered in page order, so a first use is the first one read
  const detail = (point.detail ?? []).map((block, i, all) => {
    const html = renderBlock(context, block);    // a list under a paragraph is one level further in
    return block.list && typeof all[i - 1] === 'string' ? html.replace('<ul>', '<ul class="under">') : html;
  }).join('');
  const subs = renderSubs(context, point.sub);
  const sum = stateSum(context, context.refs.states.slice(stated).map((phrase) => phrase.key));   // not a drawer's
  return `<li${attributes}>${sum}<strong>${lead}</strong>${gap}${rest}${detail}${subs}${renderMore(context, point.more)}</li>`;
}

function renderSubs(context, subs) {
  if (!subs?.length) return '';
  const items = subs.map((sub) => {
    const point = typeof sub === 'string' ? { text: sub } : sub;
    const attributes = itemAttributes(context, point);
    return atPoint(context, point.id, () => `<li${attributes}${numbered(point.text)}>${setApart(inline(context, point.text))}${renderSubs(context, point.sub)}</li>`);
  });
  return `\n<ul>${items.join('\n')}</ul>`;
}

// The page writes "(suggested)" after the class "suggested"; a suggestion with a source says it in its own words.
const suggestion = ({ suggested, source }) => (suggested ? ` class="suggested${source ? '-by' : ''}"` : '');
const suggester = (context, { suggested, source }) => (suggested && source
  ? ` <span style="color:var(--quiet)">(suggested by ${inline(context, source)})</span>` : '');

function questionItem(context, question) {
  context.refs.questions.push({ options: question.options, where: context.where, text: question.question });
  noteSource(context, question.source, question.id ?? 'a question');
  const attributes = itemAttributes(context, question, question.mark ? ['input', question.mark] : ['input']);
  const title = sourced(inline(context, question.question), question.source);
  const inside = [];
  if (question.affects) inside.push(`<p><b>Affects</b> ${inline(context, question.affects)}</p>`);
  const background = question.context ? inline(context, question.context) : '';     // read in the order shown
  if (background) inside.push(`<p>${background}</p>`);
  const options = question.options.map((option) => {
    const label = inline(context, option.label);
    const leads = option.leads_to ? ` ${inline(context, option.leads_to)}` : '';
    const stop = leads && !/[.?!:;]$/.test(option.label) ? '.' : '';    // the label does not run into what follows
    return `<li${suggestion(option)}><strong>${label}${stop}</strong>${leads}${suggester(context, option)}</li>`;
  });
  inside.push(`<ol type="a">${options.join('\n')}</ol>`);
  for (const [key, name] of LABELS) {
    if (question[key]) inside.push(`<p>${name}: ${inline(context, question[key])}</p>`);
  }
  const body = `<div class="question">\n${inside.join('\n')}\n</div>`;
  return `<li${attributes}><strong>${title}</strong>\n${body}${renderMore(context, question.more)}</li>`;
}
