// `made/marks.svg`: every mark a design can name, each on the top face of a sheet, under its name.
import { f0, f1 } from './fmt.js';
import {
  M, artStyle, drawBlockMark, drawMark, escape, pointList, topFace,
} from './kit.js';
import { STYLE } from './scene.js';

const [WIDE, DEEP, HIGH] = [132, 44, 9]; // a sheet of an opened view
const [COLUMNS, ACROSS, DOWN] = [5, 184, 84];

function sheet(name, primitives, i) {
  const [x, y] = [(i % COLUMNS) * ACROSS, Math.floor(i / COLUMNS) * DOWN];
  const block = { x0: 0, x1: WIDE, y0: 0, y1: DEEP, z0: 0, z1: HIGH };
  const top = topFace({ ...block, z: HIGH });
  const art = primitives.front || primitives.side ? drawBlockMark(block, primitives) : drawMark(top, primitives);
  const [left, right] = [top.at(0, 0), top.at(1, 0)];
  const down = ([a, b]) => [a, b + HIGH * M];
  return `<g transform="translate(${f0(x)},${f0(y)})">`
    + `<polygon class="front" points="${pointList([left, right, down(right), down(left)])}"/>`
    + `<polygon class="top" points="${pointList([left, right, top.at(1, 1), top.at(0, 1)])}"/>`
    + `${art}<text class="small" x="${f1(WIDE / 2)}" y="24">${escape(name)}</text></g>`;
}

export function markSheet(marks) {
  const entries = Object.entries(marks);
  const wide = COLUMNS * ACROSS + 24;
  const high = Math.ceil(entries.length / COLUMNS) * DOWN + 24;
  const sheets = entries.map(([name, primitives], i) => sheet(name, primitives, i)).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" class="drawing" viewBox="-12 -44 ${wide} ${high}" width="${wide}" `
    + `height="${high}">\n<style>${STYLE}\n${artStyle(sheets)}</style>\n`
    + `${sheets}\n</svg>\n`;
}
