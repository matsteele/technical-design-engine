// Reads a drawing of the turning view back from its SVG alone: what covers what, in the order it is painted.
import { readFileSync } from 'node:fs';
import { loadScene } from '../src/load.js';
import { hull, meets, width } from '../src/lines.js';
import { allMarks } from '../src/marks.js';
import { renderScene } from '../src/scene.js';
import { elements, parse } from '../src/svg.js';
import { ROWS } from './rows.js';
import { SCENES as SHOP, SHOP_MARKS, opened } from './shop.js';

const sample = JSON.parse(readFileSync(new URL('../sample/scene.json', import.meta.url), 'utf8'));
export const SCENES = {
  sample, opened: opened(), ...SHOP, ...ROWS,
};

const drawn = new Map();
/** {svg, warnings} of a scene under the turning view, drawn once for each strength. */
export function draw(name, s = 1) {
  const key = `${name} ${s}`;
  if (!drawn.has(key)) {
    const warnings = [];
    const scene = loadScene(structuredClone(SCENES[name]), warnings, allMarks(SHOP_MARKS));
    const svg = renderScene(scene, { look: 'perspective', strength: s }, warnings);
    drawn.set(key, { svg, warnings });
  }
  return drawn.get(key);
}

const numbers = (value) => value.match(/-?\d+(?:\.\d+)?/g).map(Number);
export const pairs = (value) => {
  const list = numbers(value);
  return Array.from({ length: list.length / 2 }, (_, i) => [list[2 * i], list[2 * i + 1]]);
};
const classes = (node) => (node.attrs.get('class') ?? '').split(' ');
const textOf = (node) => node.children.filter((child) => typeof child === 'string').join('');
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

/** The quads of a painted name, one for each of its lines. */
function nameQuads(group, size) {
  const [a, b, , d, e, f] = numbers(group.attrs.get('transform'));
  return [...elements(group)].filter((node) => node.name === 'text').map((text) => {
    const y = Number(text.attrs.get('y'));
    const wide = width(textOf(text), size);
    const from = (text.attrs.get('style') ?? '').includes('start') ? 0 : -wide / 2;
    return rect(from, y - size / 2 + 1, from + wide, y + size / 2 - 1).map(([x, v]) => [a * x + e, b * x + d * v + f]);
  });
}

/** {solids, names, strokes, words}, each with the order it is painted in and the part or line it belongs to. */
export function readBack(svg) {
  const found = { solids: [], names: [], strokes: [], words: [], seams: [], heads: [], paths: [] };
  let order = 0;
  const walk = (node, owner) => {
    order += 1;
    const id = node.attrs.get('id');
    let at = owner;
    if (id?.startsWith('open-')) return;
    if (id?.startsWith('part-')) {
      at = { id: id.slice(5), place: node.attrs.get('data-place'), size: node.attrs.get('data-place') === 'process' ? 15 : 16 };
    } else if (node.attrs.has('data-from')) at = { id: `${node.attrs.get('data-from')} ${node.attrs.get('data-to')}` };
    else if (classes(node).includes('ground')) at = { id: 'ground' };
    if (node.name === 'polygon' && at?.place && !classes(node).includes('head')) {
      found.solids.push({ ...at, order, points: pairs(node.attrs.get('points')) });
    }
    if (node.name === 'path' && classes(node).includes('figure')) {
      const [x, y] = numbers(node.attrs.get('d'));
      const [, cx, cy] = [0, ...numbers(node.attrs.get('d')).slice(0, 2)];
      const size = -numbers(node.attrs.get('d'))[3] / 26;
      found.solids.push({
        ...at, order, figure: true,
        points: hull(rect(x, cy - 47 * size, cx + 34 * size, y).concat([[x, y]])),
      });
    }
    if (classes(node).includes('name')) for (const points of nameQuads(node, at.size)) found.names.push({ ...at, order, points });
    if (node.name === 'line' && classes(node).includes('seam')) {
      const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map((name) => Number(node.attrs.get(name)));
      found.seams.push({ ...at, order, points: [[x1, y1], [x2, y2]] });
    }
    if (node.name === 'polygon' && classes(node).includes('head') && node.attrs.get('style')) {
      found.heads.push({ ...at, order, tip: pairs(node.attrs.get('points'))[0] });
    }
    if (node.name === 'path' && classes(node).includes('flow')) {
      const path = pairs(node.attrs.get('d'));
      found.paths.push({ ...at, order, points: path });
      path.slice(1).forEach((b, i) => found.strokes.push({ ...at, order, points: [path[i], b] }));
    }
    if (node.name === 'line' && (classes(node).includes('near') || classes(node).includes('far'))) {
      const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map((name) => Number(node.attrs.get(name)));
      found.strokes.push({ ...at, leg: true, order, points: [[x1, y1], [x2, y2]] });
    }
    if (node.name === 'text' && ['small', 'band'].some((name) => classes(node).includes(name))) {
      const [x, y] = [Number(node.attrs.get('x')), Number(node.attrs.get('y'))];
      const wide = width(textOf(node), 13, false);
      const from = classes(node).includes('band') ? x : x - wide / 2;
      found.words.push({ ...at, order, text: textOf(node), points: rect(from, y - 6, from + wide, y + 6) });
    }
    for (const child of node.children) if (typeof child !== 'string') walk(child, at);
  };
  walk(parse(svg.trim()), null);
  return found;
}

/** Each name a box or a figure painted after it covers, and each leg that crosses one. */
export function coveredNames({ solids, names, strokes }) {
  return names.flatMap((name) => [
    ...solids.filter((solid) => solid.order > name.order && solid.id !== name.id && meets(name.points, solid.points)),
    ...strokes.filter((stroke) => stroke.leg && stroke.order > name.order && meets(name.points, stroke.points)),
  ].map((by) => `'${name.id}' under '${by.id}'`));
}

/** How far a point is from the segment between two others, and how far along it. */
function near([x, y], [ax, ay], [bx, by]) {
  const long = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = long ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
  return { off: Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y), t };
}

const edgesOf = (points) => points.map((p, i) => [p, points[(i + 1) % points.length]]);

/**
 * Both ends of every line: {line, part, off, share}, the distance to the nearest edge of its part and the share
 * along that edge. An end with a head is the head's tip; the path stops short under it.
 */
export function lineEnds({ solids, paths, heads }) {
  return paths.flatMap((line) => {
    const [from, to] = line.id.split(' ');
    const tips = heads.filter((head) => head.order > line.order - 3 && head.id === line.id).map((head) => head.tip);
    const ends = [[from, line.points[0]], [to, line.points.at(-1)]];
    return ends.map(([part, end]) => {
      const tip = tips.find((p) => Math.hypot(p[0] - end[0], p[1] - end[1]) < 9) ?? end;
      const found = solids.filter((solid) => solid.id === part)
        .flatMap((solid) => edgesOf(solid.points).map(([a, b]) => ({ ...near(tip, a, b), edge: [a, b] })))
        .sort((a, b) => a.off - b.off)[0];
      return { line: line.id, part, tip, off: found?.off ?? Infinity, share: found?.t };
    });
  });
}

const crossing = ([a, b], quad) => meets([a, b], quad);

/** Each name a line painted after it runs through. */
export function struckNames({ names, strokes }) {
  return names.flatMap((name) => strokes.filter((stroke) => !stroke.leg && stroke.order > name.order && crossing(stroke.points, name.points))
    .map((stroke) => `'${name.id}' struck by ${stroke.id}`));
}
