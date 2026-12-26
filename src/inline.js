// The six inline forms. Everything else in a string is escaped.

const FORMS = new RegExp([
  '`([^`]*)`', //                                   code
  '\\[\\[([^\\[\\]|]+)\\|([^\\[\\]|]+)\\]\\]', //   [[phrase|KEY]]
  '\\(\\(([^()|]+)\\|([^()|]+)\\)\\)', //           ((phrase|part-id))
  '\\{\\{([^{}|]+)\\|([^{}|]+)\\}\\}', //            {{phrase|R1}} or {{phrase|R1+N2}}
  '\\[([^\\[\\]]+)\\]\\(([^()\\s]+)\\)', //         [text](#section) or a secure link
].join('|'), 'g');

export const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A string as tokens: {type: 'text' | 'code' | 'state' | 'part' | 'requirement' | 'link', text, target}. */
export function tokenize(source) {
  const tokens = [];
  let end = 0;
  const plain = (to) => { if (to > end) tokens.push({ type: 'text', text: source.slice(end, to) }); };
  for (const match of source.matchAll(FORMS)) {
    plain(match.index);
    const [all, code, phrase, key, named, part, marked, ids, label, href] = match;
    if (code !== undefined) tokens.push({ type: 'code', text: code });
    else if (phrase !== undefined) tokens.push({ type: 'state', text: phrase, target: key.trim() });
    else if (named !== undefined) tokens.push({ type: 'part', text: named, target: part.trim() });
    else if (marked !== undefined) tokens.push({ type: 'requirement', text: marked, target: ids.trim() });
    else tokens.push({ type: 'link', text: label, target: href });
    end = match.index + all.length;
  }
  plain(source.length);
  return tokens;
}

const NEEDS_REQUIREMENTS = '{{...}} needs requirements.json';

/** The ids a requirement mark names. */
const markedIds = (target) => target.split('+').map((id) => id.trim());

/** Markup that did not parse, as error messages. */
export function inlineErrors(source, { requirements = false } = {}) {
  const errors = [];
  for (const token of tokenize(source)) {
    if (token.type === 'link' && !/^(#|https:\/\/)/.test(token.target)) {
      errors.push(`a link points to #... or https:// only, not '${token.target}'`);
    }
    if (token.type === 'requirement' && !requirements) errors.push(NEEDS_REQUIREMENTS);
    if (token.type !== 'text') continue;
    if (token.text.includes('{{')) errors.push(requirements ? `markup does not parse: ${token.text.trim()}` : NEEDS_REQUIREMENTS);
    else if (/\[\[|\]\(|\(\([^)]*\|/.test(token.text)) errors.push(`markup does not parse: ${token.text.trim()}`);
  }
  return errors;
}

/** A string cut at the first `mark` that stands in no marked-up form, such as code or a link: one piece or two. */
export function cutOutside(source, mark) {
  const at = source.replace(FORMS, (form) => '_'.repeat(form.length)).indexOf(mark);
  return at < 0 ? [source] : [source.slice(0, at), source.slice(at + mark.length)];
}

/** Split tokens after the first full stop that a space follows. */
export function firstSentence(tokens) {
  for (const [i, token] of tokens.entries()) {
    const stop = token.type === 'text' ? token.text.indexOf('. ') : -1;
    if (stop < 0) continue;
    const head = { type: 'text', text: token.text.slice(0, stop + 1) };
    const tail = { type: 'text', text: token.text.slice(stop + 1) };
    return [[...tokens.slice(0, i), head], [tail, ...tokens.slice(i + 1)]];
  }
  return [tokens, []];
}

const wordsAsOne = (terms) => new RegExp(`(?<![\\p{L}\\p{N}_])(${terms.map(literal).join('|')})(?![\\p{L}\\p{N}_])`, 'gu');
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tipped = (tip, inner, extra = '', kind = 'term') => `<span class="${kind}" tabindex="0" data-ref="${escapeHtml(tip)}"${extra}>${inner}</span>`;

/** Escaped text, with the first use of each glossary term in this section or drawer expanded. */
function glossed(text, { glossary, seen }) {
  const wanted = seen ? [...(glossary?.keys() ?? [])].filter((term) => !seen.has(term)) : [];
  if (!wanted.length) return escapeHtml(text);
  wanted.sort((a, b) => b.length - a.length);
  return text.split(wordsAsOne(wanted)).map((piece, i) => {
    if (i % 2 === 0 || seen.has(piece)) return escapeHtml(piece);
    seen.add(piece);
    return tipped(glossary.get(piece), escapeHtml(piece));
  }).join('');
}

/** A label may itself hold code, which the glossary leaves alone. */
const label = (text, context) => text.split(/`([^`]*)`/)
  .map((piece, i) => (i % 2 ? `<code>${escapeHtml(piece)}</code>` : glossed(piece, context))).join('');

function requirement(token, context) {
  const { requirements, refs, where, section } = context;
  const ids = markedIds(token.target);
  refs.marks.push({ ids, where });
  const known = ids.map((id) => requirements?.get(id)).filter(Boolean);
  const parts = [...new Set(known.map((entry) => entry.part).filter(Boolean))];
  for (const part of parts) refs.parts.push({ part, where, section, via: 'requirement' });
  const tip = known.map((entry) => `${entry.id}: ${entry.text}`).join('\n');
  const about = parts.length ? ` data-about="${escapeHtml(parts.join(' '))}"` : '';
  return tipped(tip, label(token.text, context), about, 'term rq');
}

/**
 * What a reader sees of one string, marked up or not: the words of each form, in the sentence they stand in. Code
 * is left as an empty pair of marks, which no banned word reaches across.
 */
export const readText = (tokens) => tokens.map((token) => (token.type === 'code' ? '``' : token.text.replace(/`[^`]*`/g, '``')))
  .join('');

/** What a state phrase gives on hover and focus, from what states.json holds of the item: its title and the date read. */
function about({ title, read }) {
  const tip = [title, read && `read ${read}`].filter(Boolean).join('\n');
  if (!tip) return '';
  const name = title ? ` data-name="${escapeHtml(title)}"` : '';
  return `${name} data-tip="${escapeHtml(tip)}" aria-description="${escapeHtml(tip)}"`;
}

/** Tokens as HTML. What they name goes into `refs`. */
export function renderTokens(tokens, context) {
  const { states, refs, where, section } = context;
  return tokens.map((token) => {
    const see = (extra) => refs.visible.push({ text: token.text, where, ...extra });
    if (token.type === 'text') {
      see();
      return glossed(token.text, context);
    }
    if (token.type === 'code') {
      see({ code: true });
      return `<code>${escapeHtml(token.text)}</code>`;
    }
    see({ state: token.type === 'state' });
    if (token.type === 'part') {
      refs.parts.push({ part: token.target, where, section, via: 'phrase' });
      return `<span data-part="${escapeHtml(token.target)}">${label(token.text, context)}</span>`;
    }
    if (token.type === 'requirement') return requirement(token, context);
    // Inside a link the glossary stays out: the whole phrase already does something.
    const linked = label(token.text, { seen: null });
    if (token.type === 'link') {
      refs.links.push({ target: token.target, where });
      return `<a href="${escapeHtml(token.target)}">${linked}</a>`;
    }
    refs.states.push({ key: token.target, where });
    const entry = states.get(token.target);
    if (!entry) return `<span>${linked}</span>`;
    return `<a class="state" data-state="${escapeHtml(entry.state)}" data-issue="${escapeHtml(token.target)}"${about(entry)} `
      + `href="${escapeHtml(entry.url ?? `#${section}`)}">${linked}</a>`;
  }).join('');
}
