// A part behind the row, or a way in, must be seen: where the parts painted after it hide more than a third of
// its body it is moved back in depth, its place along the row kept. Bases, tablets and what stands on a base
// are left out of the rule.
import { bounds } from './lines.js';
import { bodiesOf } from './turned-paint.js';
import { cameraOf, floorOf } from './turned-world.js';

const HIDDEN = 1 / 3;
const STEP = 24;
const DEEPEST = 240;
const GRID = 40; // samples along each side of a part's outline

const inside = ([x, y], points) => points.reduce((within, a, i) => {
  const b = points[(i + 1) % points.length];
  return (a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) ? !within : within;
}, false);

const subject = (node) => ['behind', 'entry'].includes(node.place) && !(node.under ?? []).length;

/** The share of a part's body that others hide at one strength, and the one that hides most of it. */
function hiding(solids, id, bases) {
  const own = solids.filter((solid) => solid.id === id);
  const after = solids.filter((solid) => solid.id !== id && !bases.has(solid.id)
    && solid.order > own[0]?.order);
  const [x0, y0, x1, y1] = bounds(own.flatMap((solid) => solid.points));
  let [seen, covered] = [0, 0];
  const by = new Map();
  for (let i = 0; i < GRID; i += 1) {
    for (let j = 0; j < GRID; j += 1) {
      const p = [x0 + ((i + 0.5) / GRID) * (x1 - x0), y0 + ((j + 0.5) / GRID) * (y1 - y0)];
      if (!own.some((solid) => inside(p, solid.points))) continue;
      seen += 1;
      const over = after.find((solid) => inside(p, solid.points));
      if (!over) continue;
      covered += 1;
      by.set(over.id, (by.get(over.id) ?? 0) + 1);
    }
  }
  const [worst] = [...by].sort((a, b) => b[1] - a[1]);
  return { share: seen ? covered / seen : 0, by: worst?.[0] };
}

/** The worst of the strengths, for one part where the parts stand now. */
function worst(context, shown, id, keys) {
  const camera = cameraOf(floorOf(context, shown), shown);
  const bases = new Set(shown.filter((node) => node.place === 'base').map((node) => node.id));
  return keys.map((s) => hiding(bodiesOf({ context, shown, camera }, s), id, bases))
    .reduce((a, b) => (b.share > a.share ? b : a));
}

/** Whether two boxes would stand in each other. */
const meetsBox = (a, b) => ['x', 'y', 'z'].every((k) => a[`${k}0`] < b[`${k}1`] && b[`${k}0`] < a[`${k}1`]);

/**
 * Moves back the hidden parts. Returns what moved, as [id, how far, what hid it], and what no depth clears, as
 * [id, what hides it].
 */
export function clearBodies(context, shown, keys) {
  const moved = new Map();
  const stuck = new Map();
  for (let pass = 0; pass < 2; pass += 1) {
    for (const node of shown.filter(subject)) {
      const was = worst(context, shown, node.id, keys);
      if (was.share <= HIDDEN) continue;
      const [y0, y1] = [node.y0, node.y1];
      const before = moved.get(node.id)?.[0] ?? 0;
      let found = false;
      for (let d = STEP; before + d <= DEEPEST && !found; d += STEP) {
        [node.y0, node.y1] = [y0 + d, y1 + d];
        if (shown.some((other) => other !== node && meetsBox(node, other))) continue;
        if (worst(context, shown, node.id, keys).share > HIDDEN) continue;
        moved.set(node.id, [before + d, was.by]);
        stuck.delete(node.id);
        found = true;
      }
      if (!found) {
        [node.y0, node.y1] = [y0, y1];
        stuck.set(node.id, was.by);
      }
    }
  }
  return {
    moved: [...moved].map(([id, [far, by]]) => [id, far, by]),
    stuck: [...stuck],
  };
}
