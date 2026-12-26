// An unlit sheet whose face can be seen shows its mark, pale: the top one, and one with room over it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stackPictures } from '../src/drawn-stack.js';
import { TURNED } from '../src/kit.js';
import { allMarks } from '../src/marks.js';

const marks = allMarks({});
const view = {
  id: 'v', of: 'desk', form: 'layers',
  items: ['one', 'two', 'three', 'four'].map((id) => ({ id, name: id, state: 'exists', mark: 'list' })),
};
const part = { id: 'desk', shape: 'box', x0: 0, x1: 200, y0: 0, y1: 90, z0: 0, z1: 60, lines: ['Desk'] };

/** The opacity of the mark of each sheet, open, where `lit` is lit. */
function strengths(lit, gap) {
  const { svg } = stackPictures(view, part, lit, { marks, project: TURNED.project, gap }).open;
  return view.items.map(({ id }) => {
    const at = svg.indexOf(`data-item="v.${id}"`);
    const own = svg.slice(at, svg.indexOf('</g><g class="item', at) + 1 || undefined);
    return Number(/<g class="shows" opacity="([\d.]+)"/.exec(own.split('<g class="label"')[0])?.[1] ?? 0);
  });
}

test('where one sheet is lit, the top sheet shows its mark pale, and one close under another shows none', () => {
  assert.deepEqual(strengths(['four'], 8), [0.45, 0, 0, 1]);
  assert.deepEqual(strengths(['one'], 8), [1, 0, 0, 0]); // the top one is the lit one
});

test('a sheet with 30 units or more over it shows its mark pale', () => {
  assert.deepEqual(strengths(['one'], 40), [1, 0.45, 0.45, 0.45]);
});
