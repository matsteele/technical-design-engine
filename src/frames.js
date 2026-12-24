// A mock-up, frames/<name>.html: what it would load from outside, and the scripts the policy must allow.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readSource } from './config.js';

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
const STYLE = /<style\b[^>]*>([\s\S]*?)<\/style\s*>/gi;
const TAG = /<([A-Za-z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?|\s*\/)*)\s*>/g;
const ATTRIBUTE = /([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
const RUNS = ['', 'text/javascript', 'application/javascript', 'module'];
const LOADING = ['src', 'srcset', 'poster', 'data', 'background', 'action', 'formaction'];
const HREF_LOADS = ['link', 'use', 'image', 'base', 'feimage'];
const INSIDE = /^\s*(data:|#)/i;

function attributesOf(source) {
  return new Map([...source.matchAll(ATTRIBUTE)]
    .map(([, name, double, single, bare]) => [name.toLowerCase(), double ?? single ?? bare ?? '']));
}

function tagProblems(tag, attributes) {
  const problems = [];
  for (const [name, value] of attributes) {
    const loads = LOADING.includes(name) || (name.endsWith('href') && HREF_LOADS.includes(tag));
    if (loads && !INSIDE.test(value)) problems.push(`<${tag} ${name}> loads from outside: ${value}`);
    if (name.startsWith('on')) problems.push(`<${tag} ${name}>: the policy refuses inline handlers; use addEventListener`);
    if (name === 'href' && /^\s*javascript:/i.test(value)) problems.push(`<${tag} href>: the policy refuses javascript: links`);
  }
  if (tag === 'meta' && /refresh/i.test(attributes.get('http-equiv') ?? '')) problems.push('<meta refresh> leaves the mock-up');
  return problems;
}

function styleProblems(css) {
  const problems = /@import/i.test(css) ? ['@import loads from outside'] : [];
  for (const [, target] of css.matchAll(/url\(\s*["']?([^"')]*)/gi)) {
    if (!INSIDE.test(target)) problems.push(`url(${target}) loads from outside`);
  }
  return problems;
}

/** {source, problems, hashes} of one mock-up's text. */
export function readFrame(text) {
  const source = text.replaceAll('\r\n', '\n');
  const bare = source.replace(/<!--[\s\S]*?-->/g, '');
  const scripts = [...bare.matchAll(SCRIPT)];
  const markup = bare.replace(SCRIPT, '<script$1></script>');
  const tags = [...markup.replace(STYLE, '').matchAll(TAG)]
    .map(([, tag, rest]) => [tag.toLowerCase(), attributesOf(rest)]);
  const css = [...markup.matchAll(STYLE)].map((found) => found[1])
    .concat(tags.map(([, attributes]) => attributes.get('style') ?? ''));
  const problems = [...tags.flatMap(([tag, attributes]) => tagProblems(tag, attributes)), ...css.flatMap(styleProblems)];
  const hashes = scripts
    .filter(([, attributes]) => RUNS.includes((attributesOf(attributes).get('type') ?? '').toLowerCase()))
    .map(([, , body]) => `'sha256-${createHash('sha256').update(body).digest('base64')}'`);
  return { source, problems, hashes };
}

/** Every frames/*.html of a design, by name. */
export function readFrames(folder) {
  if (!existsSync(join(folder, 'frames'))) return new Map();
  const names = readdirSync(join(folder, 'frames')).filter((name) => name.endsWith('.html')).sort();
  return new Map(names.map((name) => [name.slice(0, -'.html'.length), readFrame(readSource(folder, `frames/${name}`))]));
}

/** The mock-up as JSON in a data script: with no '<' left, nothing in it is read as part of the page. */
export const frameData = (name, { source }) => (
  `<script type="application/json" id="frame-${name}">${JSON.stringify(source).replaceAll('<', '\\u003c')}</script>`);
