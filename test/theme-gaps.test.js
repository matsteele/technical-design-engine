// A theme.css that sets only some colours: the look keeps the rest, and check says where the two no longer read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { themeGaps } from '../src/contrast.js';

const theme = (light, dark) => `:root{${light}}\n@media (prefers-color-scheme:dark){:root{${dark}}}`;

test('a light floor in both rules leaves the dark boxes black on it, and the words of the floor unreadable', () => {
  const gaps = themeGaps(theme('--floor:#f4f4f0', '--floor:#f4f4f0'));
  assert.ok(gaps.some((gap) => /^dark: .* leaves out --context-front, which keeps the look's #1b1e21/.test(gap)), gaps.join('\n'));
  assert.ok(gaps.some((gap) => /^dark: .* leaves out --ink.*words cannot be read/.test(gap)), gaps.join('\n'));
  assert.ok(!gaps.some((gap) => gap.startsWith('light')));
});

test('a theme that sets some colours, each of which reads with the rest, gets no warning', () => {
  assert.deepEqual(themeGaps(''), []);
  assert.deepEqual(themeGaps(theme('--lit:#123456;--sheet-top:#fff', '--lit:#654321;--sheet-top:#16282c')), []);
});
