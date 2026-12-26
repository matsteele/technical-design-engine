// The layout of the turning view, clear at both strengths. What the parallel layout clears, the settled view
// clears too; the camera then makes the near things larger, so boxes are moved apart until no name is covered
// there either.
import { meets } from './lines.js';
import { clearBodies } from './turned-bodies.js';
import { firstHidden, fitNames, fitRound, hidden, spilling } from './turned-fit.js';
import { pair } from './roles.js';
import { layout } from './scene.js';
import { paint, shownIn } from './turned-paint.js';
import { routesOf } from './turned-routes.js';
import { wordsOf } from './turned-words.js';
import { placed, placedRoutes } from './placed.js';
import { cameraOf, floorOf } from './turned-world.js';
import { raiseLifted } from './lift.js';

export const KEYS = [1, 0];
const ROUNDS = 10;
const PUSH = { back: 60, front: 24, gap: 24 };
const REACH = [0, 40, 80, 120, 160, 0]; // the last: nothing helped, so nothing is changed
const SLACK = 6; // a cut that has moved no further than this needs no new lanes

/** Each name that a box or a figure painted after it covers: [the name's part, the coverer], and legs over names. */
export function covered({ solids, names, strokes }) {
  return names.flatMap((name) => {
    const quad = name.points; // the whole box of the name, and a leg over it covers it
    const boxes = solids.filter((solid) => solid.order > name.order && meets(quad, solid.points));
    const legs = strokes.filter((stroke) => stroke.id.startsWith('leg ') && stroke.order > name.order && meets(quad, stroke.points));
    return [...boxes, ...legs].map((by) => [name, by]);
  });
}

/** Everything about one layout that does not depend on the strength. */
export function stage(scene, lifts, push) {
  const warnings = [];
  const context = layout(scene, false, warnings, true, push);
  raiseLifted(context, lifts);
  context.between = [];
  const shown = shownIn(context);
  const { moved, stuck } = clearBodies(context, shown, KEYS);
  if (scene.layout?.level) { // places a decider gave: say which were not kept
    for (const [id, far, by] of moved) {
      warnings.push(`'${id}' moved ${far} units back from its given place: '${by}' hid more than a third of it`);
    }
  }
  const hiddenBodies = stuck.map(([id, by]) => `'${by}' hides more than a third of '${id}', `
    + 'and no depth within 240 units clears it: move one of them along the row');
  warnings.push(...hiddenBodies);
  if (context.far !== undefined) context.far = Math.max(context.far, ...shown.map((node) => node.y1 + 40));
  const floor = floorOf(context, shown);
  const camera = cameraOf(floor, shown);
  const { routes, reach } = placed(scene) ? { routes: placedRoutes(context), reach: new Map() }
    : routesOf(context, shown, camera, warnings);
  const own = shown.filter((node) => node.place === 'own');
  const ground = own.length ? groundOf(own) : null;
  return { context, shown, floor, camera, routes, reach, ground, warnings, hiddenBodies };
}

/** The open ground under wholly new parts, and its label. */
function groundOf(own) {
  const x0 = Math.min(...own.map((n) => n.x0)) - 14;
  const x1 = Math.max(...own.map((n) => n.x1)) + 14;
  const [near, far] = [-48, Math.max(...own.map((n) => n.y1)) + 14];
  return { corners: [[x0, near], [x1, near], [x1, far], [x0, far]], label: 'New, on its own' };
}

/** Notes how far each line's end moves, and says whether the layout has yet to make room for it. */
function widen(known, found) {
  let more = false;
  for (const [line, { low, high, step }] of found) {
    const was = known.get(line);
    const wider = !was || low < was.low - SLACK || high > was.high + SLACK || (step && !was.step);
    if (!wider) continue;
    known.set(line, {
      low: Math.min(low, was?.low ?? low), high: Math.max(high, was?.high ?? high), step: step || Boolean(was?.step),
    });
    more = true;
  }
  return more;
}

/** The first of at most five rounds in which no name is covered at either strength. */
export function settle(scene, lifts) {
  const push = { back: 0, front: 0, reach: new Map(), gaps: new Map() };
  if (placed(scene)) { // its places are solved or given: nothing is pushed about
    let found;
    for (const first of REACH) {
      found = stage(scene, lifts, { ...push, first });
      fitNames(found, KEYS);
      if (!firstHidden(found, KEYS)) break;
    }
    const names = hidden(found, KEYS).map(([name, by]) => `the name of '${name.id}' is covered by '${by.id}'`);
    found.warnings.splice(0, found.warnings.length, ...new Set([...found.warnings, ...names]));
    found.warnings.push(...spilling(found, KEYS));
    const words = wordsOf(found);
    // Places a decider gave are never pushed about, so what is still covered in them is a fault, not a warning.
    const blocked = [...found.hiddenBodies, ...(scene.layout?.level ? [...names, ...words.warnings] : [])];
    return { ...found, words, blocked };
  }
  for (let round = 0; ; round += 1) {
    const found = stage(scene, lifts, push);
    fitRound(found, KEYS);
    const clashes = KEYS.flatMap((s) => covered(paint(found, s).model));
    const back = clashes.some(([name]) => name.place === 'behind');
    const front = clashes.some(([name, by]) => name.place !== 'behind' && by.place === 'front');
    const lanes = widen(push.reach, found.reach);
    // Words are tried once the boxes stand: a person's line with no room for its word sends the people forward.
    const settled = round === ROUNDS || !(back || front || lanes);
    const words = settled ? wordsOf(found) : null;
    const short = [...words?.short ?? []];
    const forward = round < ROUNDS && short.some((key) => key.kind === 'walk');
    const apart = round < ROUNDS ? short.filter((key) => key.kind === 'between') : [];
    for (const { from, to } of apart) push.gaps.set(pair(from, to), (push.gaps.get(pair(from, to)) ?? 0) + PUSH.gap);
    const away = round < ROUNDS && short.some((key) => key.kind === 'floor'); // an outside system's line too short
    if (settled && !forward && !apart.length && !away) {
      for (const [name, by] of clashes) found.warnings.push(`the name of '${name.id}' is covered by '${by.id}'`);
      found.warnings.push(...spilling(found, KEYS));
      return { ...found, words, blocked: found.hiddenBodies };
    }
    if (back || away) push.back += PUSH.back;
    if (front || forward) push.front += PUSH.front;
  }
}
