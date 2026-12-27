// A page opens light, and only its reader turns it dark. A source says "dark" with
// @media (prefers-color-scheme:dark); where a page is put together those blocks are turned to the page's own mark.
import { DesignError } from './config.js';

// Comments, strings, escapes and a drawing's &gt; are matched whole, so that a brace, a comma or a ';' inside one
// counts for nothing.
const TOKENS = /\/\*[\s\S]*?(?:\*\/|$)|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\\[\s\S]|&#?\w+;|[{}()[\];,]/g;
// What may stand before a rule, in a style of the page or of a drawing.
const LEAD = /^(?:\s|\/\*[\s\S]*?\*\/|<!\[CDATA\[|<!--)*/;
const SCHEME = /^\(\s*prefers-color-scheme\s*:\s*(dark|light)\s*\)$/i;
const DARK = '[data-scheme=dark]';
const COMMENTS = /\/\*[\s\S]*?\*\//g;

/** The rules of a style: {head, body}, with a null body for what has no braces. Joined again they are the style. */
function rulesOf(css) {
  const rules = [];
  let [start, open, depth, round] = [0, -1, 0, 0];
  for (const { 0: token, index } of css.matchAll(TOKENS)) {
    if (token === '(') round += 1;
    else if (token === ')') round -= 1;
    else if (token === '{' && !depth++) open = index;
    else if (token === '}' && !--depth) {
      rules.push({ head: css.slice(start, open), body: css.slice(open + 1, index) });
      start = index + 1;
    } else if (token === ';' && !depth && !round) {
      rules.push({ head: css.slice(start, index + 1), body: null });
      start = index + 1;
    }
  }
  return [...rules, { head: css.slice(start), body: null }];
}

const braced = (head, body) => `${head}{${body}}`;
const written = ({ head, body }) => (body === null ? head : braced(head, body));

/** A list of selectors, cut at the commas between them and not at those inside :is(...). */
function selectorsOf(head) {
  const cuts = [];
  let depth = 0;
  for (const { 0: token, index } of head.matchAll(TOKENS)) {
    if (token === '(' || token === '[') depth += 1;
    else if (token === ')' || token === ']') depth -= 1;
    else if (token === ',' && !depth) cuts.push(index);
  }
  return [-1, ...cuts].map((cut, i) => head.slice(cut + 1, cuts[i] ?? head.length));
}

/** A selector that holds only under `mark` on the root, and weighs what it did: :where() counts for nothing. */
function under(selector, mark) {
  const [lead] = LEAD.exec(selector);
  const rest = selector.slice(lead.length);
  const root = /^(?:html|:root)(?![\w-])/i.exec(rest);
  return root ? `${lead}${root[0]}:where(${mark})${rest.slice(root[0].length)}` : `${lead}:where(:root${mark}) ${rest}`;
}

/** The rules of a block, each kept under `mark`. Frames of a movement and the like have no selectors to change. */
function marked(css, mark) {
  return rulesOf(css).map(({ head, body }) => {
    const prelude = head.slice(LEAD.exec(head)[0].length);
    if (body === null) return head;
    if (/^@(media|supports|layer|container)\b/i.test(prelude)) return braced(head, marked(body, mark));
    if (prelude.startsWith('@')) return braced(head, body);
    return braced(selectorsOf(head).map((selector) => under(selector, mark)).join(','), body);
  }).join('');
}

/** What a @media query asks: the scheme, and whatever else has to hold with it. Null where it names no scheme. */
function queried(prelude) {
  const bare = prelude.replace(COMMENTS, ' ');
  if (!/^@media\b[\s\S]*prefers-color-scheme/i.test(bare)) return null;
  const asked = bare.slice('@media'.length).trim().split(/\s+and\s+/i);
  const schemes = asked.map((part) => SCHEME.exec(part)?.[1].toLowerCase()).filter(Boolean);
  const rest = asked.filter((part) => !SCHEME.test(part) && !/^(only\s+)?(screen|all)$/i.test(part));
  if (schemes.length !== 1 || rest.some((part) => /prefers-color-scheme|,|^not\b|\sor\s/i.test(part))) {
    throw new DesignError(`'${prelude.trim()}': write dark colours as @media (prefers-color-scheme:dark){...}, `
      + 'which the page shows when its reader switches to dark');
  }
  return { scheme: schemes[0], rest };
}

/** A style with each block of a scheme replaced by what `replace` makes of it. */
function blocks(css, replace) {
  return rulesOf(css).map((rule) => {
    const [lead] = LEAD.exec(rule.head);
    const prelude = rule.head.slice(lead.length);
    if (rule.body === null) return rule.head;
    const query = queried(prelude);
    if (query) return `${lead}${replace(query, rule.body)}`;
    return /^@(media|supports|layer|container)\b/i.test(prelude) ? braced(rule.head, blocks(rule.body, replace)) : written(rule);
  }).join('');
}

const when = (media, css) => (media.length ? braced(`@media ${media.join(' and ')}`, css) : css);

// Print is light whatever the reader chose.
function toMark({ scheme, rest }, body) {
  if (scheme === 'dark') return when(['screen', ...rest], marked(body, DARK));
  return when(['screen', ...rest], marked(body, `:not(${DARK})`)) + when(['print', ...rest], body);
}

/** Every <style> of a page; what its scripts hold stays as it is, and so does the hash the policy asks for. */
const inStyles = (html, change) => html.split(/(<script\b[\s\S]*?<\/script\s*>)/i).map((piece, i) => (i % 2 ? piece
  : piece.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi, (all, open, css, close) => `${open}${change(css)}${close}`))).join('');

/** The page as it is published: light, and dark where its root carries data-scheme="dark". */
export const switchable = (html) => inStyles(html, (css) => blocks(css, toMark));

/** A page that is only ever light: the dark blocks are left out. */
export const lightOnly = (html) => inStyles(html, (css) => blocks(css,
  ({ scheme, rest }, body) => (scheme === 'dark' ? '' : when(rest, body))));

/** Stops with the file's name where the styles of `source` would still follow the computer once in the page. */
export function checkScheme(source, name) {
  let turned;
  try {
    turned = switchable(source);
  } catch (error) {
    if (!(error instanceof DesignError)) throw error;
    throw new DesignError(`${name}: ${error.message}`);
  }
  const styles = turned.match(/<style\b[\s\S]*?<\/style\s*>/gi) ?? [];
  if (styles.some((style) => /prefers-color-scheme/i.test(style.replace(COMMENTS, ' ')))) {
    throw new DesignError(`${name}: 'prefers-color-scheme' stands where it cannot be turned: write dark colours as `
      + 'a block of its own, @media (prefers-color-scheme:dark){...}, outside every rule');
  }
}
