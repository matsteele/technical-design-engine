// A small strict SVG reader: the part contract and the allow list. What it returns is written out again
// from the parsed tree, so the page holds only what was checked.
import { DesignError } from './config.js';
import { TURNING } from './look.js';

const ELEMENTS = new Set(('svg g defs style title desc path polygon polyline line rect circle ellipse text tspan use '
  + 'clipPath linearGradient radialGradient stop marker').split(' '));
const ATTRIBUTES = new Set(('id class style transform d points x y x1 y1 x2 y2 cx cy r rx ry dx dy width height '
  + 'viewBox xmlns role aria-label fill stroke opacity offset text-anchor dominant-baseline paint-order clip-path '
  + 'refX refY orient').split(' '));
const PREFIXES = ['fill-', 'stroke-', 'font-', 'stop-', 'marker', 'data-', 'gradient'];
const TEXT_ONLY = new Set(['style', 'title', 'desc']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
// Ids the page shell uses for itself.
const RESERVED = /^(text|stage|drawing|close|modes|filter|drawer|drawer-.*)$/;

const fail = (message) => { throw new DesignError(`drawing: ${message}`); };

function decode(text) {
  return text.replace(/&([^;&]*;?)/g, (all, body) => {
    const name = body.slice(0, -1);
    if (!body.endsWith(';') || !Object.hasOwn(ENTITIES, name)) fail(`only the five standard entities: ${all}`);
    return ENTITIES[name];
  });
}

function checkValue(value, where) {
  if (value.includes('<')) fail(`'<' in ${where}`);
  if (/@import/i.test(value)) fail(`@import in ${where}`);
  if (/url\((?!#)/i.test(value)) fail(`url( other than url(# in ${where}`);
  if (value.includes('\\')) fail(`a backslash in ${where}`);
}

function checkAttribute(element, name, value) {
  const allowed = ATTRIBUTES.has(name) || PREFIXES.some((prefix) => name.startsWith(prefix))
    || (name === 'href' && element === 'use');
  if (!allowed) fail(`attribute '${name}' on <${element}> is not allowed`);
  if (name === 'href' && !value.startsWith('#')) fail(`href must be '#id', not '${value}'`);
  checkValue(value, `attribute '${name}' on <${element}>`);
}

const TAG_OPEN = /<([A-Za-z][\w-]*)/y;
const ATTRIBUTE = /\s+([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"<]*)"|'([^'<]*)')/y;
const TAG_END = /\s*(\/?)>/y;
const CLOSE_TAG = /<\/([A-Za-z][\w-]*)\s*>/y;
const TEXT = /[^<]+/y;

/** Parse to {name, attrs: Map, children: [node | string]}. */
export function parse(source) {
  let at = 0;
  const take = (pattern) => {
    pattern.lastIndex = at;
    const match = pattern.exec(source);
    if (match) at = pattern.lastIndex;
    return match;
  };
  const stack = [{ name: null, children: [] }];
  while (at < source.length) {
    if (source.startsWith('<!', at)) fail('a comment, doctype or CDATA section is not allowed');
    if (source.startsWith('<?', at)) fail('a processing instruction is not allowed');
    const parent = stack.at(-1);
    let match = take(CLOSE_TAG);
    if (match) {
      if (match[1] !== parent.name) fail(`</${match[1]}> does not close <${parent.name}>`);
      stack.pop();
    } else if ((match = take(TAG_OPEN))) {
      const node = openTag(match[1], take);
      if (TEXT_ONLY.has(parent.name)) fail(`<${parent.name}> may hold text only`);
      parent.children.push(node.node);
      if (!node.closed) stack.push(node.node);
    } else if ((match = take(TEXT))) {
      const text = decode(match[0]);
      if (parent.name === null && text.trim()) fail('text outside the <svg> element');
      if (parent.name === 'style') checkValue(text, '<style>');
      if (parent.name !== null) parent.children.push(text);
    } else {
      fail(`cannot read at: ${source.slice(at, at + 40)}`);
    }
  }
  if (stack.length > 1) fail(`<${stack.at(-1).name}> is not closed`);
  const roots = stack[0].children;
  if (roots.length !== 1 || roots[0].name !== 'svg') fail('the file must hold one <svg> element');
  return roots[0];
}

function openTag(name, take) {
  if (!ELEMENTS.has(name)) fail(`element <${name}> is not allowed`);
  const attrs = new Map();
  let match;
  while ((match = take(ATTRIBUTE))) {
    const [, attribute, double, single] = match;
    if (attrs.has(attribute)) fail(`attribute '${attribute}' repeats on <${name}>`);
    const value = decode(double ?? single);
    checkAttribute(name, attribute, value);
    attrs.set(attribute, value);
  }
  const end = take(TAG_END);
  if (!end) fail(`bad attribute on <${name}>: values must be quoted`);
  return { node: { name, attrs, children: [] }, closed: end[1] === '/' };
}

const escapeText = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function serialize(node) {
  if (typeof node === 'string') return escapeText(node);
  const attrs = [...node.attrs]
    .map(([name, value]) => ` ${name}="${escapeText(value).replaceAll('"', '&quot;')}"`).join('');
  if (!node.children.length) return `<${node.name}${attrs}/>`;
  return `<${node.name}${attrs}>${node.children.map(serialize).join('')}</${node.name}>`;
}

export function* elements(node) {
  yield node;
  for (const child of node.children) if (typeof child !== 'string') yield* elements(child);
}

function numbers(value, where) {
  const list = (value ?? '').trim().split(/[\s,]+/).map(Number);
  if (list.length !== 4 || list.some((n) => !Number.isFinite(n))) fail(`${where} needs four numbers`);
  return list;
}

/** Read a drawing and hold it to the part contract: {svg, parts, views, texts, count}. */
export function readDrawing(source) {
  const root = parse(source.replace(/^\uFEFF/, '').trim());
  numbers(root.attrs.get('viewBox'), 'the viewBox of <svg>');
  const classes = (root.attrs.get('class') ?? '').split(/\s+/).filter(Boolean);
  if (!classes.includes('drawing')) root.attrs.set('class', ['drawing', ...classes].join(' '));
  const ids = new Set();
  const parts = new Map();
  const views = new Map();
  const ends = new Map(); // the boxes of parts that end elsewhere, where a stop opens something
  const places = new Map(); // where each part stands, as a drawn scene says
  const facts = new Map(); // and what a lift needs to know of it
  const texts = [];
  const files = new Set(); // the small files a stop may light, as `part.file`
  const flows = new Set(); // every line's name, `from>to`
  let count = 0;
  let levels; // where the names of the layers start, in a drawing that has them
  for (const node of elements(root)) {
    count += 1;
    if (['text', 'tspan', 'title', 'desc'].includes(node.name)) {
      texts.push(...node.children.filter((child) => typeof child === 'string' && child.trim()));
    }
    if (node.attrs.get('class') === 'levels') levels = Number(node.attrs.get('data-left'));
    for (const to of (node.attrs.get('data-to') ?? '').split(' ').filter(Boolean)) flows.add(`${node.attrs.get('data-from')}>${to}`);
    if (node.attrs.has('data-file')) files.add(node.attrs.get('data-file'));
    if (node.attrs.has('data-token')) flows.add(node.attrs.get('data-token')); // a stop lights it like a line
    const id = node.attrs.get('id');
    if (id === undefined) continue;
    if (ids.has(id)) fail(`duplicate id '${id}'`);
    if (RESERVED.test(id)) fail(`id '${id}' is used by the page itself`);
    ids.add(id);
    if (node.name !== 'g') continue;
    if (id.startsWith('part-')) {
      const name = id.slice('part-'.length);
      parts.set(name, numbers(node.attrs.get('data-box'), `data-box of '${id}'`));
      if (node.attrs.has('data-box0')) ends.set(name, numbers(node.attrs.get('data-box0'), `data-box0 of '${id}'`));
      places.set(name, node.attrs.get('data-place'));
      facts.set(name, partFacts(node));
    } else if (id.startsWith('open-')) {
      views.set(id.slice('open-'.length), node);
    }
  }
  if (!parts.size) fail('it has no part- group');
  const turned = classes.includes(TURNING);
  return { phases: Number(root.attrs.get('data-phases') ?? 0), svg: serialize(completeViews(root, parts, views)), look: turned, turned, levels, parts, ends, files, flows, places, facts, views: viewFacts(views), texts, count };
}

/** A part's state; a plate's legs; a liftable part's rise and base. */
const partFacts = ({ attrs }) => ({
  state: attrs.get('data-state'),
  uses: (attrs.get('data-uses') ?? '').split(' ').filter(Boolean),
  up: Number(attrs.get('data-lift') ?? 0),
  on: attrs.get('data-on'),
  slab: (attrs.get('class') ?? '').split(' ').includes('slab'),
  ...(attrs.has('data-phase') && { phases: attrs.get('data-phase').split(' ').map(Number) }),
});

/** A view without data-part or data-box takes them from its own name. */
function completeViews(root, parts, views) {
  for (const [name, node] of views) {
    if (!node.attrs.has('data-part')) node.attrs.set('data-part', name);
    const part = node.attrs.get('data-part');
    if (!parts.has(part)) fail(`view '${name}' belongs to part '${part}', which the drawing lacks`);
    if (!node.attrs.has('data-box')) node.attrs.set('data-box', parts.get(part).join(' '));
    numbers(node.attrs.get('data-box'), `data-box of 'open-${name}'`);
  }
  return root;
}

function viewFacts(views) {
  return new Map([...views].map(([name, node]) => [name, {
    part: node.attrs.get('data-part'),
    with: node.attrs.get('data-with'),
    apart: node.attrs.has('data-apart'),
    empty: !node.children.some((child) => typeof child !== 'string'),
    made: node.attrs.has('data-made'),
    box: (node.attrs.get('data-box') ?? '').split(/[\s,]+/).map(Number),
    items: (node.attrs.get('data-items') ?? '').split(' ').filter(Boolean),
    sets: node.children.filter((child) => typeof child !== 'string' && child.attrs.has('data-lit'))
      .map((child) => child.attrs.get('data-lit')),
  }]));
}
