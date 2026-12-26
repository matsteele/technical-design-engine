// Everything a reader of the page can see or hover, one line each: what a guard scans where the page's own
// coordinates, styles and scripts would get in its way.

const TOKEN = /<!--[\s\S]*?-->|<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>|<\/?([A-Za-z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?|\s*\/)*)\s*>|<![^>]*>|([^<]+|<)/g;
const ATTRIBUTE = /([^\s=>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const HOVERED = ['title', 'alt', 'aria-label', 'aria-description', 'aria-valuetext', 'placeholder', 'data-ref', 'data-tip',
  'data-name'];
// A tag that does not stand inside a sentence, so that the text before it and after it are not one string.
const INLINE = new Set(['a', 'abbr', 'b', 'code', 'em', 'i', 'mark', 'small', 'span', 'strong', 'sub', 'sup', 'tspan']);
const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

const decode = (text) => text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, body) => {
  if (body[0] !== '#') return NAMED[body] ?? all;
  return String.fromCodePoint(body[1] === 'x' ? parseInt(body.slice(2), 16) : Number(body.slice(1)));
});

function attributeLines(tag, source) {
  return [...source.matchAll(ATTRIBUTE)].flatMap(([, name, double, single]) => {
    const value = double ?? single;
    const link = name === 'href' && /^https?:/i.test(value);
    const typed = tag === 'input' && name === 'value';
    return HOVERED.includes(name) || link || typed ? decode(value).split('\n') : [];
  });
}

/** A mock-up travels as a JSON string in a script: its words are read as a page's are. */
const mockUp = (attributes, body) => (/application\/json/.test(attributes) && /id="frame-/.test(attributes)
  ? linesOf(JSON.parse(body)) : []);

function linesOf(html) {
  const lines = [];
  let line = '';
  const end = () => {
    lines.push(line);
    line = '';
  };
  for (const [, raw, rawAttributes, body, tag, attributes, text] of html.matchAll(TOKEN)) {
    if (raw) {
      end();
      if (raw.toLowerCase() === 'script') lines.push(...mockUp(rawAttributes, body));
    } else if (tag) {
      const name = tag.toLowerCase();
      if (!INLINE.has(name)) end();
      lines.push(...attributeLines(name, attributes));
    } else if (text) {
      line += text;
    }
  }
  end();
  return lines.map((found) => decode(found).replace(/\s+/g, ' ').trim()).filter(Boolean);
}

export const readableText = (html) => `${[...new Set(linesOf(html))].join('\n')}\n`;
