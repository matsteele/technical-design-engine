// A long page's checks are given longer to answer than one question to Chrome.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, withChrome } from '../src/browser.js';

let chrome;
try { chrome = findChrome(); } catch { chrome = null; }

test('a question to Chrome may be given its own time', { skip: chrome ? false : 'no Chrome' }, () => withChrome(async (newPage) => {
  const page = await newPage({ width: 800, height: 600 });
  await assert.rejects(page.evaluate('new Promise(() => {})', 100), /did not answer/);
}, chrome));
