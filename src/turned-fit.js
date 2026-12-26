// Where a name is covered and nothing may be pushed, the name moves on its own face, then takes a smaller size.
import { meets } from './lines.js';
import { paint } from './turned-paint.js';
import { PITCH, nameOf, sizeOf } from './turned-world.js';

const SMALLEST = 13; // the size of the words of the lines: a name goes no lower
const SHIFTS = [0, -0.5, 0.5, -1, 1]; // shares of the room left and right of the name
const EDGE = 4;

/** What lies over a name, or lies under it and should not: boxes and legs over it, figures under it. */
function over({ solids, strokes, names }, name) {
  const quad = name.points;
  const boxes = solids.filter((solid) => (solid.order > name.order || solid.figure) && meets(quad, solid.points));
  const legs = strokes.filter((stroke) => stroke.order > name.order && stroke.id.startsWith('leg ') && meets(quad, stroke.points));
  const others = names.filter((other) => other.id !== name.id && meets(quad, other.points));
  return [...boxes, ...legs, ...others];
}

/** A pipe across a name is worth a move too, though less than a box on it. */
const pipes = ({ strokes }, name) => strokes.filter((stroke) => stroke.from && !stroke.quiet && !stroke.id.startsWith('leg ')
  && stroke.order > name.order && meets(name.points, stroke.points)).length;

/** Every name of the pictures at these strengths that something covers, as [name, coverer]. */
export function hidden(found, keys) {
  return keys.flatMap((s) => {
    const { model } = paint(found, s);
    return model.names.flatMap((name) => over(model, name).map((by) => [name, by]));
  });
}

/** How badly the name of one part stands: 10 for each thing over it in any picture, 1 for each pipe. */
function score(found, keys, id) {
  return keys.reduce((sum, s) => {
    const { model } = paint(found, s);
    const name = model.names.find((entry) => entry.id === id);
    return sum + 10 * over(model, name).length + pipes(model, name);
  }, 0);
}

/** The stretch of height a name may stand in: its own front, or the foot of a casing under its window. */
function faceOf(node) {
  if (node.form === 'casing') return [node.z0, node.z0 + 40];
  if (node.form === 'cloud') return [node.z0, node.z0 + 0.85 * (node.z1 - node.z0)];
  return [node.z0, node.z1];
}

/** Places on the part's face, the usual size first and then smaller ones. */
function places(node) {
  const usual = sizeOf(node);
  return [usual, usual - 1, usual - 2, SMALLEST].filter((size, i, all) => size >= SMALLEST && all.indexOf(size) === i)
    .flatMap((size) => {
      node.fit = { size };
      const { from, to, z } = nameOf(node);
      const [low, high] = faceOf(node);
      const tall = size + PITCH * (node.lines.length - 1);
      const kept = node.shape === 'slab' && node.mark ? 20 : EDGE; // a base's mark stands after its name
      const room = [node.x0 + EDGE - from, node.x1 - kept - to];
      const rise = [...new Set([0, high - 1 - tall / 2 - z, low + 1 + tall / 2 - z].map(Math.round))];
      const across = [...new Set(SHIFTS.map((share) => Math.round(Math.abs(share) * (share < 0
        ? Math.min(0, room[0]) : Math.max(0, room[1])))))];
      return rise.flatMap((dz) => across.map((dx) => ({ size, dx, dz })));
    });
}

/** Move each covered name to the clearest place its face has. */
export function fitNames(found, keys) {
  for (let round = 0; round < 2; round += 1) {
    const bad = new Set(keys.flatMap((s) => {
      const { model } = paint(found, s);
      return model.names.filter((name) => over(model, name).length || pipes(model, name)).map((name) => name.id);
    }));
    for (const id of bad) {
      const node = found.context.nodes.get(id);
      let [best, least] = [node.fit, score(found, keys, id)];
      for (const fit of places(node)) {
        if (!least) break;
        node.fit = fit;
        const got = score(found, keys, id);
        if (got < least) [best, least] = [fit, got];
      }
      node.fit = best;
    }
  }
}

/** Whether the name of the leftmost base is covered: the one name a longer base can clear. */
export function firstHidden(found, keys) {
  const [first] = found.shown.filter((node) => node.shape === 'slab' && node.z0 === 0).sort((a, b) => a.x0 - b.x0);
  return Boolean(first) && hidden(found, keys).some(([name]) => name.id === first.id);
}
