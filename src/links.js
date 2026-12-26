// What leaves a face of a stack: lines between sheets, pins, records that leave, cases and lifted details.
// World points come from the slabs, so a line shut and open has the same elements.
import { f1 } from './fmt.js';
import { drawBlockMark, drawMark, escape, frontFace, pointList, topFace } from './kit.js';
import { meets, width } from './lines.js';
import { QUIET_SIZE } from './opened.js';

export const THICK_BLOCK = 12; // the items of an `around` with `thick`, at least
export const BLOCK_GAP = 24; // from one such block to the next
const HEAD = 6;
const NEAR = [0.5, 0]; // a line's default place on a face: the near edge, where no sheet hides it
const PIN = [0.9, 0.75];
const SPREAD_U = 0.8; // the share of a face a fan or a gathering spans
const OUT = 40; // how far a thing that leaves goes
export const RISE = 46; // how far a lifted detail stands over its face
const SPOT = 0.14; // the side of the spot it is lifted from, as a share of the face's length
const PIN_ABOVE = 16;

export const kindOf = (link) => ['through', 'around', 'leaves', 'enlarge'].find((key) => link[key] !== undefined) ?? 'line';

/** The sheets a link names, each by the id of an item or of a sheet inside one. */
export const endsOf = (link) => ({
  line: [link.from, link.to], through: link.through, around: link.around, leaves: [link.from], enlarge: [link.from],
}[kindOf(link)] ?? []);

/** The links of a view that a lit set shows: one with an id only where that id is lit. */
export const shownLinks = (view, lit) => (view.links ?? []).map((link, i) => ({ link, i }))
  .filter(({ link }) => link.id === undefined || lit.includes(link.id));

const line = (name, points) => `<polyline class="${name}" points="${pointList(points)}"/>`;
const circle = (name, [x, y], r) => `<circle class="${name}" cx="${f1(x)}" cy="${f1(y)}" r="${r}"/>`;

function head(points) {
  const [[ax, ay], [bx, by]] = [points.at(-2), points.at(-1)];
  const size = Math.hypot(bx - ax, by - ay) || 1;
  const [dx, dy] = [(bx - ax) / size, (by - ay) / size];
  const [x, y] = [bx - dx * HEAD, by - dy * HEAD];
  return `<polygon class="head" points="${pointList([[bx, by], [x + dy * 3.5, y - dx * 3.5], [x - dy * 3.5, y + dx * 3.5]])}"/>`;
}

const place = (slab, [u, v]) => [slab.x0 + u * (slab.x1 - slab.x0), slab.y0 + v * (slab.y1 - slab.y0)];

const spanOf = (text, [x, y], align) => {
  const wide = width(text, QUIET_SIZE, false);
  const from = { start: x, end: x - wide, middle: x - wide / 2 }[align];
  return [[from, y - 7], [from + wide, y - 7], [from + wide, y + 7], [from, y + 7]];
};

/**
 * The first of these places, each [x, y, align], where the word lies on no sheet and no name of `busy`; else one
 * left of them all, level with the first. Returned as the word's middle: the two states must not differ in
 * alignment, which the move between them does not carry.
 */
function clearPlace(text, places, busy) {
  const half = width(text, QUIET_SIZE, false) / 2;
  const middles = places.map(([x, y, align]) => [x + { start: half, end: -half, middle: 0 }[align], y]);
  const found = middles.find((at) => !busy.some((outline) => meets(spanOf(text, at, 'middle'), outline)));
  return found ?? [Math.min(...busy.flat().map(([x]) => x)) - 8 - half, places[0][1]];
}

/** A word tied to nothing but its own end of a line: {svg, rect}. `align` is 'start', 'end' or 'middle'. */
function word(text, [x, y], align) {
  if (!text) return { svg: '', points: [] };
  const [[from, top], , [to, bottom]] = spanOf(text, [x, y], align);
  const cls = { start: 'dim', end: 'left dim', middle: 'mid dim' }[align];
  return {
    svg: `<text class="${cls}" x="${f1(x)}" y="${f1(y)}">${escape(text)}</text>`,
    points: [[from, top], [to, bottom]],
  };
}

/** A line from one sheet to another, upright; `fan` splits it before it lands, `gather` joins it as it leaves. */
function between(link, [from, to], { state, project }) {
  const down = from[state].z > to[state].z;
  const [zFrom, zTo] = down ? [from[state].z, to[state].z + to[state].t] : [from[state].z + from[state].t, to[state].z];
  const narrow = from.x1 - from.x0 <= to.x1 - to.x0 ? from : to;
  const places = link.at === undefined ? [NEAR] : [link.at].flat().every((v) => typeof v === 'number') ? [link.at] : link.at;
  const many = link.fan ?? link.gather;
  const mid = (zFrom + zTo) / 2;
  const at = ([x, y], z) => project(x, y, z);
  const paths = places.flatMap((share) => {
    const one = place(narrow, share);
    if (!many) return [[at(one, zFrom), at(one, zTo)]];
    return Array.from({ length: many }, (_, i) => {
      const spread = place(narrow, [(1 - SPREAD_U) / 2 + (SPREAD_U * i) / Math.max(1, many - 1), share[1]]);
      return link.fan !== undefined
        ? [at(one, zFrom), at(one, mid), at(spread, mid), at(spread, zTo)]
        : [at(spread, zFrom), at(spread, mid), at(one, mid), at(one, zTo)];
    });
  });
  const heads = link.tie || link.head === false ? [] : paths.map(head);
  const name = word(link.name, [paths[0][0][0] + 8, (paths[0][0][1] + paths[0].at(-1)[1]) / 2], 'start');
  return {
    svg: `${paths.map((p) => line(link.tie ? 'tie' : 'link', p)).join('')}${heads.join('')}${name.svg}`,
    points: [...paths.flat(), ...name.points],
  };
}

/** A pin through several sheets, with a dot on top and a stamp on each sheet it goes through. */
function through(link, ends, { state, project, busy }) {
  const byHeight = [...ends].sort((a, b) => b[state].z - a[state].z);
  const [x, y] = place(byHeight[0], link.at ?? PIN);
  const top = project(x, y, byHeight[0][state].z + byHeight[0][state].t + PIN_ABOVE);
  const low = byHeight.at(-1)[state];
  const foot = project(x, y, low.z + low.t);
  const stamps = byHeight.map((slab) => {
    const at = project(x, y, slab[state].z + slab[state].t);
    return `${circle('link', at, 6.5)}${circle('link', at, 4.2)}${line('link', [[at[0] - 4, at[1]], [at[0] + 4, at[1]]])}`;
  });
  const at = clearPlace(link.name ?? '', [[top[0], top[1] - 12, 'middle'], [top[0] + 10, top[1], 'start'],
    [top[0] - 10, top[1], 'end'], [top[0], top[1] - 34, 'middle']], busy);
  const name = word(link.name, at, 'middle');
  return {
    svg: `${line('link', [top, foot])}${stamps.join('')}${circle('dot', top, 4)}${name.svg}`,
    points: [[top[0] - 6, top[1] - 6], foot, ...name.points],
  };
}

/** A record that leaves sideways, with what it is drawn as and its reason. */
function leaves(link, [from], { state, project, marks }) {
  const left = link.leaves === 'left';
  const { z, t } = from[state];
  const start = project(left ? from.x0 : from.x1, left ? from.y0 : from.y1, z + t / 2);
  const end = [start[0] + (left ? -OUT : OUT), start[1]];
  const path = [start, end];
  let art = '';
  let edge = end[0];
  if (link.mark) {
    const [x0, x1] = left ? [end[0] - 24, end[0] - 2] : [end[0] + 2, end[0] + 24];
    const face = frontFace({ x0, x1, y: 0, z0: -end[1] - 8, z1: -end[1] + 8 }, (x, y, high) => [x, -high]);
    art = drawMark(face, marks[link.mark]);
    edge = left ? x0 : x1;
  }
  const name = word(link.name, [edge + (left ? -6 : 6), end[1]], left ? 'end' : 'start');
  return { svg: `${line('link', path)}${head(path)}${art}${name.svg}`, points: [...path, [edge, end[1] - 8], [edge, end[1] + 8], ...name.points] };
}

const BOX_EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
const corners = (x0, x1, y0, y1, z0, z1) => [z0, z1].flatMap((z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]);

/** A wire case round neighbouring sheets, its name on a leader at its left; a row of dots along its near foot. */
function wire(link, ends, { state, project, marks, busy }) {
  const x0 = Math.min(...ends.map((s) => s.x0)) - 5;
  const x1 = Math.max(...ends.map((s) => s.x1)) + 5;
  const y0 = Math.min(...ends.map((s) => s.y0)) - 5;
  const y1 = Math.max(...ends.map((s) => s.y1)) + 5;
  const z0 = Math.min(...ends.map((s) => s[state].z)) - 4;
  const z1 = Math.max(...ends.map((s) => s[state].z + s[state].t)) + (link.case ?? 4);
  const at = corners(x0, x1, y0, y1, z0, z1).map(([x, y, z]) => project(x, y, z));
  const edges = BOX_EDGES.map(([a, b]) => line(link.case ? 'link case' : 'link', [at[a], at[b]]));
  const band = link.case ? (() => {
    const z = z0 + (z1 - z0) * 0.7;
    const [a, b, c] = [project(x0, y0, z), project(x1, y0, z), project(x1, y1, z)];
    return `${line('link band', [a, b, c])}${circle('dot', [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], 4)}`;
  })() : '';
  const blocks = link.thick && link.mark && !link.case
    ? ends.map((s) => drawBlockMark({ ...s, z0: s[state].z, z1: s[state].z + s[state].t }, marks[link.mark], project)).join('') : '';
  const anchor = project(x0, y0, (z0 + z1) / 2);
  const name = word(link.name, [anchor[0] - 26, anchor[1]], 'end');
  const lead = link.name ? line('leader', [anchor, [anchor[0] - 22, anchor[1]]]) : '';
  const row = link.row ? dots(link.row, project(x0, y0, z0), project(x1, y0, z0), busy) : { svg: '', points: [] };
  return {
    svg: `${blocks}${edges.join('')}${band}${lead}${name.svg}${row.svg}`,
    points: [...at, ...name.points, ...row.points],
  };
}

/** A row of `count` dots under an edge, the last one filled, and its name. */
function dots({ name, count }, [ax, ay], [bx, by], busy) {
  const spots = Array.from({ length: count }, (_, i) => {
    const share = (i + 0.5) / count;
    return [ax + (bx - ax) * share, ay + (by - ay) * share + 10];
  });
  const marks = spots.map((at, i) => circle(i === count - 1 ? 'dot' : 'link ring', at, 3));
  const [first, last] = [spots[0], spots.at(-1)];
  const at = clearPlace(name ?? '', [[(ax + bx) / 2, Math.max(ay, by) + 26, 'middle'],
    [first[0] - 10, first[1], 'end'], [last[0] + 10, last[1], 'start']], busy);
  const label = word(name, at, 'middle');
  return { svg: `${line('link', [spots[0], spots.at(-1)])}${marks.join('')}${label.svg}`, points: [...spots, ...label.points] };
}

/** A spot of a face lifted over it, larger, on dotted corners. */
function enlarge(link, [from], { state, project, marks }) {
  const [u, v] = link.enlarge;
  const by = link.by ?? 2;
  const top = from[state].z + from[state].t;
  const [cx, cy] = place(from, [u, v]);
  const side = SPOT * (from.x1 - from.x0);
  const square = (size, z) => ({ x0: cx - size / 2, x1: cx + size / 2, y0: cy - size / 2, y1: cy + size / 2, z });
  const ring = ({ x0, x1, y0, y1, z }) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => project(x, y, z));
  const spot = ring(square(side, top));
  const high = square(side * by, top + (state === 'open' ? RISE : 0));
  const lifted = ring(high);
  const art = link.mark ? drawMark(topFace(high, project), marks[link.mark]) : '';
  const polygon = (name, points) => `<polygon class="${name}" points="${pointList(points)}"/>`;
  return {
    svg: `${polygon('link spot', spot)}${spot.map((p, i) => line('tie', [p, lifted[i]])).join('')}${polygon('lifted', lifted)}${art}`,
    points: [...spot, ...lifted],
  };
}

const DRAW = { line: between, through, around: wire, leaves, enlarge };

/**
 * The links of one state: {svg, points}. `find` gives the slab of a sheet's id, or nothing where it is not drawn:
 * a link with a sheet missing is not drawn. `quiet` where none of its sheets is lit while others are.
 */
export function linksSvg(view, lit, state, { find, project, marks, any, busy }) {
  const parts = shownLinks(view, lit).flatMap(({ link, i }) => {
    const ends = endsOf(link).map(find);
    if (ends.some((slab) => !slab)) return [];
    const { svg, points } = DRAW[kindOf(link)](link, ends, { state, project, marks, busy });
    const quiet = any && !ends.some((slab) => slab.lit) ? ' quiet' : '';
    return [{
      svg: `<g class="linked${quiet}" data-key="${view.id}.${link.id ?? `link${i}`}" opacity="${state === 'open' ? 1 : 0}">${svg}</g>`,
      points,
    }];
  });
  return { svg: parts.map((p) => p.svg).join(''), points: parts.flatMap((p) => p.points) };
}
