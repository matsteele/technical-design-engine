// The `ground` check, read from the finished SVG only: a floor is there, every outside system stands wholly on
// it, top included, and every line between an outside system and the row lies flat on it. In a drawing with the
// process over the row (`data-composition` on the <svg>): no line joins a person and a process, each process has
// one upright leg on each part it uses, people stand on the floor, and their lines lie on it or climb a base.
import { WORD_LIMIT } from './floor.js';
import { DROP, PARALLEL, TURN } from './kit.js';

const { K, M } = PARALLEL;
import { width } from './lines.js';
import { elements, parse } from './svg.js';

export const GROUND = {
  noFloor: 'no floor is drawn under the outside systems',
  noLine: 'no line to an outside system lies on the floor',
  past: 'stands past the edge of the floor',
  leaves: 'leaves the floor',
  wide: `is wider than ${WORD_LIMIT}`,
  joined: 'joins a person and a process',
  noLeg: 'has no leg to',
  lean: 'is not upright',
  foot: 'does not stand on its part',
  head: 'does not reach its process',
  off: 'stands off the floor',
  climb: 'stands upright by no base\'s height',
};
const ROW = ['base', 'built', 'own'];
const NEAR_EDGE = -48; // the bases' near edge, in the world
const NEAR = 0.6; // screen units: what writing one decimal can move a point

const classes = (node) => (node.attrs.get('class') ?? '').split(/\s+/);
const points = (value) => value.trim().split(/\s+/).map((pair) => pair.split(',').map(Number));

function readParts(all) {
  return new Map(all.filter((node) => node.name === 'g' && node.attrs.get('id')?.startsWith('part-')).map((node) => {
    const faces = [...elements(node)].filter((child) => child.name === 'polygon');
    const face = (name) => faces.filter((f) => classes(f).includes(name)).map((f) => points(f.attrs.get('points')));
    return [node.attrs.get('id').slice(5), {
      place: node.attrs.get('data-place'),
      tilted: faces.some((f) => classes(f).includes('top')),
      corners: faces.flatMap((f) => points(f.attrs.get('points'))),
      tops: node.attrs.has('data-top') ? [points(node.attrs.get('data-top'))] : face('top'),
      fronts: face('front'),
      uses: node.attrs.get('data-uses')?.split(' ').filter(Boolean),
    }];
  }));
}

function readLines(all) {
  return all.filter((node) => node.name === 'g' && classes(node).includes('line')).map((node) => {
    const inner = [...elements(node)];
    const path = inner.find((child) => child.name === 'path' && classes(child).includes('flow'));
    const word = inner.find((child) => child.name === 'text');
    return {
      from: node.attrs.get('data-from'),
      to: node.attrs.get('data-to'),
      lying: classes(node).includes('on-floor'),
      path: points((path?.attrs.get('d') ?? '').replace(/[ML]/g, '')),
      word: word?.children.join('') ?? '',
    };
  });
}

/** Is a point in a convex polygon, or on its edge? */
function within([x, y], polygon) {
  const sides = polygon.map(([ax, ay], i) => {
    const [bx, by] = polygon[(i + 1) % polygon.length];
    return ((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / Math.hypot(bx - ax, by - ay);
  });
  return sides.every((s) => s >= -NEAR) || sides.every((s) => s <= NEAR);
}

/** The two ways a stretch on the floor can run on the screen, as rise over run: along the row, and back. */
const SLOPES = { row: 0, back: -M / K };
// The turning view is checked settled, where the row slopes too.
const TURNED_SLOPES = { row: DROP * Math.tan(TURN), back: -DROP / Math.tan(TURN) };

const runs = ([dx, dy], { row, back }) => Math.abs(dy - row * dx) <= NEAR || Math.abs(dx - dy / back) <= NEAR;
const steps = (path) => path.slice(1).map(([x, y], i) => [x - path[i][0], y - path[i][1]]);
const flat = (path, slopes) => steps(path).every((step) => runs(step, slopes));

/** A line between an outside system and a part of the row, whichever way it points. */
function outside({ from, to }, parts) {
  const places = [from, to].map((id) => parts.get(id)?.place);
  return places.includes('behind') && places.some((place) => ROW.includes(place));
}

function lineFailures(lines, slopes) {
  const named = ({ from, to }) => `the line ${from} to ${to}`;
  if (lines.length && !lines.some((line) => line.lying)) return [GROUND.noLine];
  return lines.flatMap((line) => [
    ...(line.lying && flat(line.path, slopes) ? [] : [`${named(line)} ${GROUND.leaves}`]),
    ...(width(line.word, 13, false) > WORD_LIMIT ? [`the word '${line.word}' on ${named(line)} ${GROUND.wide}`] : []),
  ]);
}

const joinsPersonToProcess = (ids, parts) => ['front', 'process'].every(
  (place) => ids.some((id) => parts.get(id)?.place === place));

function joinedFailures(all, parts) {
  return all.filter((node) => node.name === 'g' && node.attrs.has('data-from') && node.attrs.has('data-to'))
    .map((node) => [node.attrs.get('data-from'), ...node.attrs.get('data-to').split(' ')])
    .filter((ids) => joinsPersonToProcess(ids, parts))
    .map(([from, ...to]) => `the line ${from} to ${to.join(' ')} ${GROUND.joined}`);
}

const upright = (line) => {
  const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map((name) => Number(line.attrs.get(name)));
  return { straight: Math.abs(x1 - x2) <= NEAR, ends: [[x1, y1], [x2, y2]].sort((a, b) => b[1] - a[1]) };
};

const onAny = (point, polygons) => polygons.some((polygon) => within(point, polygon));
// A top the part gives for itself may be round.
const onTop = (point, polygons) => polygons.some((polygon) => inside(point, polygon));

/** One leg's strokes against the part it stands on and the plate it holds. The second stroke ends out of sight. */
function legFaults(leg, id, plate, part) {
  const named = `the leg from '${id}' to '${leg.attrs.get('data-to')}'`;
  const strokes = [...elements(leg)].filter((child) => child.name === 'line');
  return strokes.flatMap((stroke) => {
    const { straight, ends: [foot, head] } = upright(stroke);
    return [
      ...(straight ? [] : [`${named} ${GROUND.lean}`]),
      ...(onTop(foot, part?.tops ?? []) ? [] : [`${named} ${GROUND.foot}`]),
      ...(classes(stroke).includes('far') || onAny(head, plate.fronts) ? [] : [`${named} ${GROUND.head}`]),
    ];
  });
}

/** Each plate has one leg to each part it uses. A drawing that marks no line's ends is from before they were. */
function processFailures(all, parts) {
  const groups = all.filter((node) => node.name === 'g');
  if (!groups.some((node) => node.attrs.has('data-from'))) return [];
  const legs = groups.filter((node) => classes(node).includes('leg'));
  return [...parts].filter(([, plate]) => plate.uses && plate.tilted).flatMap(([id, plate]) => plate.uses.flatMap((used) => {
    const found = legs.filter((leg) => leg.attrs.get('data-from') === id && leg.attrs.get('data-to') === used);
    if (found.length !== 1) return [`'${id}' ${GROUND.noLeg} '${used}'`];
    return legFaults(found[0], id, plate, parts.get(used));
  }));
}

/** Settled and turned, an upright keeps its true length: a base's top is one edge, or two where it stands on legs. */
function turnedClimbs(parts) {
  const uprights = [...parts.values()].filter((part) => part.place === 'base')
    .flatMap((part) => part.fronts.map(([, a, b]) => Math.abs(a[1] - b[1])));
  return [...uprights, ...uprights.flatMap((a) => uprights.map((b) => a + b)), ...(uprights.length ? [] : [32])];
}

/** The heights a line on the floor may climb: each base's top, and the underside of a row part with no base. */
function climbs(parts) {
  const front = (part) => part.fronts.flat().map(([, y]) => y);
  return [...parts.values()].flatMap((part) => {
    if (!part.fronts.length) return [];
    if (part.place === 'base') return [-NEAR_EDGE * M - Math.min(...front(part))];
    return ['built', 'own'].includes(part.place) ? [-Math.max(...front(part))] : [];
  });
}

/** A person's line runs level, at the one slant, or upright by a base's height. */
function walkFailures(lines, parts, turned) {
  const heights = turned ? turnedClimbs(parts) : climbs(parts);
  const slopes = turned ? TURNED_SLOPES : SLOPES;
  const walks = lines.filter(({ from, to }) => {
    const places = [from, to].map((id) => parts.get(id)?.place);
    return places.includes('front') && places.some((place) => ROW.includes(place));
  });
  return walks.flatMap(({ from, to, path }) => {
    const bad = steps(path).filter((step) => !runs(step, slopes) && Math.abs(step[0]) > NEAR);
    if (bad.length) return [`the line ${from} to ${to} ${GROUND.leaves}`];
    const tall = path.slice(1).map(([x, y], i) => [Math.abs(x - path[i][0]), Math.abs(y - path[i][1])])
      .filter(([dx, dy]) => dx <= NEAR && dy > NEAR);
    return tall.every(([, dy]) => heights.some((h) => Math.abs(h - dy) <= 2 * NEAR))
      ? [] : [`the line ${from} to ${to} ${GROUND.climb}`];
  });
}

/** Is a point in a polygon that may have a bay, or on its edge? */
function inside([x, y], polygon) {
  let odd = false;
  for (let i = 0; i < polygon.length; i += 1) {
    const [[ax, ay], [bx, by]] = [polygon[i], polygon[(i + 1) % polygon.length]];
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = long ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
    if (Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y) <= NEAR) return true;
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) odd = !odd;
  }
  return odd;
}

/** {looked, failures} of a drawing's SVG. A flat drawing has nothing to look at. */
export function groundFaults(svg) {
  const root = parse(svg);
  const all = [...elements(root)];
  const parts = readParts(all);
  const lid = root.attrs.has('data-composition');
  const turned = classes(root).includes('perspective');
  const holds = turned ? inside : within;
  const standing = (places) => [...parts].filter(([, part]) => places.includes(part.place) && part.tilted);
  const back = standing(['behind']);
  const people = lid ? standing(['front']) : [];
  const plates = lid ? standing(['process']) : [];
  if (!back.length && !people.length && !plates.length) return { looked: 0, failures: [] };
  const floor = all.find((node) => node.name === 'polygon' && classes(node).includes('floor'));
  const edge = floor && points(floor.attrs.get('points'));
  const lines = readLines(all);
  const outer = lines.filter((line) => outside(line, parts));
  const past = (list) => list.filter(([, part]) => edge && !part.corners.every((corner) => holds(corner, edge)));
  return {
    looked: back.length + outer.length + people.length + plates.length,
    failures: [
      ...(edge || !(back.length || people.length) ? [] : [GROUND.noFloor]),
      ...past(back).map(([id]) => `'${id}' ${GROUND.past}`),
      // A placed design routes its lines from floor to floor, so they are not held to the floor's two slopes.
      ...(root.attrs.has('data-placed') ? [] : lineFailures(outer, turned ? TURNED_SLOPES : SLOPES)),
      ...past(people).map(([id]) => `'${id}' ${GROUND.off}`),
      ...(lid ? [...joinedFailures(all, parts), ...processFailures(all, parts), ...walkFailures(lines, parts, turned)] : []),
    ],
  };
}
