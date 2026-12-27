// A page opens light: the dark blocks of its styles answer to the reader's switch, not to the computer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { lightOnly, switchable } from '../src/scheme.js';
import { writeShop } from './shop.js';
import { drawnDesign, edit, read, run, sampleDesign, temporary, wideDrawing, write } from './support.js';

const DARK = '@media (prefers-color-scheme:dark)';
const page = (css) => `<style>${css}</style>`;
const turned = (css) => switchable(page(css)).slice('<style>'.length, -'</style>'.length);

test('a dark block holds under the mark, on screen only, with every weight as it was', () => {
  assert.equal(turned(`a{x:1}\n${DARK}{:root{--a:1}}\nb{x:2}`),
    'a{x:1}\n@media screen{:root:where([data-scheme=dark]){--a:1}}\nb{x:2}');
  assert.equal(turned('@media (prefers-color-scheme: dark) { .a, .b:is(.c, .d) > text:not([x=","]){fill:red} }'),
    '@media screen{ :where(:root[data-scheme=dark]) .a, :where(:root[data-scheme=dark]) .b:is(.c, .d) > text:not([x=","]){fill:red} }');
  assert.equal(turned(`${DARK}{html body{x:1}}`), '@media screen{html:where([data-scheme=dark]) body{x:1}}');
});

test('several blocks, comments, a drawing\'s entities, nested queries and a movement are all read', () => {
  assert.equal(turned(`${DARK}{/* a, {b} */ .a&gt;.b{content:"}"}} ${DARK}{.c{x:1}}`),
    '@media screen{/* a, {b} */ :where(:root[data-scheme=dark]) .a&gt;.b{content:"}"}} '
    + '@media screen{:where(:root[data-scheme=dark]) .c{x:1}}');
  assert.equal(turned(`@media (min-width:9px){${DARK}{.a{x:1}}}`),
    '@media (min-width:9px){@media screen{:where(:root[data-scheme=dark]) .a{x:1}}}');
  assert.equal(turned('@media screen and (prefers-color-scheme:dark) and (min-width:9px){@keyframes k{from{x:1}}}'),
    '@media screen and (min-width:9px){@keyframes k{from{x:1}}}');
  assert.equal(turned(`<![CDATA[ ${DARK}{.a{x:1}} ]]>`), '<![CDATA[ @media screen{:where(:root[data-scheme=dark]) .a{x:1}} ]]>');
});

test('a light block holds until the reader switches, and in print', () => {
  assert.equal(turned('@media (prefers-color-scheme:light){.a{x:1}}'),
    '@media screen{:where(:root:not([data-scheme=dark])) .a{x:1}}@media print{.a{x:1}}');
});

test('a query that cannot be turned fails, and says how to write it', () => {
  assert.throws(() => turned('@media not (prefers-color-scheme:dark){.a{x:1}}'), /write dark colours as @media/);
});

test('what a script holds is left as it is', () => {
  const script = `<script type="application/json">"<style>${DARK}{}</style>"</script>`;
  assert.equal(switchable(script), script);
});

test('a picture that is only light has no dark block', () => {
  assert.equal(lightOnly(page(`a{x:1}${DARK}{a{x:2}}@media (prefers-color-scheme:light){b{x:3}}`)), page('a{x:1}b{x:3}'));
});

const THEME = `:root{--lit:#123456}\n${DARK}{:root{--lit:#654321}}\n`;
const HAND = wideDrawing().replace('>', `><style>.a{fill:#111}${DARK}{.a{fill:#eee}}</style>`);
const DESIGNS = {
  'the sample': sampleDesign,
  'the turning view': () => {
    const folder = writeShop(join(temporary(), 'shop'));
    edit(folder, 'design.json', (config) => ({ ...config, look: 'perspective' }));
    return folder;
  },
  'a design with a theme': () => {
    const folder = sampleDesign();
    write(folder, 'theme.css', THEME);
    return folder;
  },
  'a drawing made by hand': () => drawnDesign(HAND),
};

for (const [name, make] of Object.entries(DESIGNS)) {
  test(`the page and the sheet of ${name} never ask what the computer is set to`, () => {
    const folder = make();
    for (const command of ['build', 'sheet']) {
      const result = run([command, folder]);
      assert.equal(result.status, 0, result.stderr);
    }
    const [built, sheet] = [read(folder, 'page.html'), read(folder, 'made/sheet.html')];
    assert.doesNotMatch(built, /prefers-color-scheme/);
    assert.match(built, /@media screen\{:root:where\(\[data-scheme=dark\]\)\{--paper:#17191c/);
    assert.doesNotMatch(sheet, /prefers-color-scheme|data-scheme/);
  });
}

test('a comment in the query is dropped before it is read', () => {
  assert.equal(turned('@media /* at night, or not */ (prefers-color-scheme/* , */:dark){.a{x:1}}'),
    '@media screen{:where(:root[data-scheme=dark]) .a{x:1}}');
});

const drawnWith = (css) => drawnDesign(wideDrawing().replace('>', `><style>${css}</style>`));

test('a drawing whose dark block cannot be turned stops the build, which names the file', () => {
  for (const css of [`${DARK},(prefers-contrast:more){.a{x:1}}`, `.a{fill:#eee;${DARK}{fill:#111}}`]) {
    const result = run(['build', drawnWith(css)]);
    assert.equal(result.status, 1, css);
    assert.match(result.stdout + result.stderr, /drawing\.svg: .*@media \(prefers-color-scheme:dark\)/s, css);
  }
  const said = run(['build', drawnWith(`/* no prefers-color-scheme here */ .a{x:1}`)]);
  assert.equal(said.status, 0, said.stderr);
});
