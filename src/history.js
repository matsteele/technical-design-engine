// Checks that come from how designs have gone wrong: long points, unknown short forms and parts nothing explains.
import { tokenize } from './inline.js';

export const HISTORY = {
  sentences: (point, count) => `point '${point}' has ${count} sentences (two at most)`,
  acronym: (word) => `'${word}' is in no glossary (add it, or list it under names)`,
  unnamed: (part) => `no point is about '${part}', a part of the main row`,
};
const SENTENCES = 2;
const BETWEEN_SENTENCES = /(?<=[.?!])\s+(?=[A-Z0-9"'(])/;
const WORD = /[A-Za-z0-9]+/g;
const TWO_CAPITALS = /[A-Z]{2}/;
const MAIN_ROW = ['built', 'own'];

const plain = (text) => tokenize(text).map((token) => token.text).join('');
export const sentences = (text) => plain(text).split(BETWEEN_SENTENCES).filter((part) => part.trim()).length;

/** Warnings for points of more than two sentences. `written` holds each point's own text. */
export function longPoints(written) {
  return written.map(({ text, point }) => [point, sentences(text)])
    .filter(([, count]) => count > SENTENCES).map(([point, count]) => HISTORY.sentences(point, count));
}

/** The words with two capitals in a row, a plural read as its singular. */
const shortForms = (text) => (text.match(WORD) ?? []).filter((word) => TWO_CAPITALS.test(word))
  .map((word) => word.replace(/(?<=[A-Z]{2})s$/, ''));

/** Warnings for short forms that neither the glossary nor `names` explains. `strings` are the texts outside code. */
export function unknownShortForms(strings, known) {
  const explained = new Set(known.flatMap(shortForms));
  const found = strings.flatMap((text) => shortForms(text)).filter((word) => !explained.has(word));
  return [...new Set(found)].map(HISTORY.acronym);
}

/**
 * Warnings for parts of the main row that no point or question is about, directly or through an item of its
 * views. `drawing` is what was read; `about` holds the names the points and questions give.
 */
export function unnamedParts(drawing, about) {
  const named = new Set(about.map((name) => (drawing.parts.has(name) ? name : drawing.views.get(name.split('.')[0])?.part)));
  return [...drawing.places].filter(([id, place]) => MAIN_ROW.includes(place) && !named.has(id))
    .map(([id]) => HISTORY.unnamed(id));
}
