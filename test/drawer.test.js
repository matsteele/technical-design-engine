import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderText } from '../src/text.js';

const button = (blocks) => {
  const body = [{ para: 'P.', more: [{ label: 'More', blocks }] }];
  const { sections } = renderText([{ name: 't', data: { sections: [{ id: 's', title: 'S', body }] } }], new Map());
  return /<button[^>]*>(.*?)<\/button>/.exec(sections)[1].replace(/<[^>]*>/g, '');
};
const table = (rows) => ({ table: { head: ['H'], rows: Array.from({ length: rows }, () => ['c']) } });

test('a button over one table or one list says how long it is', () => {
  assert.equal(button([table(8)]), 'More (table, 8 rows)');
  assert.equal(button([table(1)]), 'More (table, 1 row)');
  assert.equal(button([{ list: ['a', 'b', 'c', 'd', 'e'] }]), 'More (list, 5 items)');
});

test('any other content adds nothing', () => {
  for (const blocks of [['Words.'], [table(2), 'Words.'], [{ frame: 'screen' }]]) assert.equal(button(blocks), 'More');
});
