// A lifted part: something new on something old. In the drawing its body is one group, which the page raises by a
// class at a stop that lifts it, beside the footprint it leaves and the dotted ties up to it.
import { f1 } from './fmt.js';
import { DROP, PARALLEL, pointList } from './kit.js';

const LEAST = 24;
const CLEARLY = 20;
const SHARE = 0.6; // of the drawn depth: raised by its whole depth a box reads as moved back, not up

/** Gives each part a stop lifts its rise and its base. Only a built part that extends a base can be lifted. */
export function raiseLifted({ nodes, scene, projection = PARALLEL, turned }, lifts) {
  const { M } = projection;
  for (const part of scene.parts) {
    if (!lifts.includes(part.id) || part.place !== 'built' || !part.extends?.length) continue;
    const node = nodes.get(part.id);
    const deep = node.y1 - node.y0;
    // The turning view's tops are flatter, so a box rises further before it reads as raised.
    const wanted = turned ? SHARE * DROP * deep + CLEARLY : SHARE * M * deep;
    const up = Math.round(Math.max(LEAST, Math.min(node.z1 - node.z0, wanted)));
    const bases = part.extends.map((id) => nodes.get(id)).filter(Boolean);
    node.lift = { up, on: bases.sort((a, b) => b.z1 - a.z1)[0]?.id ?? part.extends[0] };
  }
}

/** The footprint on the base, three upright ties from it, and the body they hold up. */
export function liftable({ x0, x1, y0, y1, z0, lift: { up } }, body, { project } = PARALLEL) {
  const corner = ([x, y]) => project(x, y, z0);
  const print = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(corner);
  const ties = [[x0, y0], [x1, y0], [x1, y1]].map(corner).map(([x, y]) => (
    `<line class="tie" x1="${f1(x)}" y1="${f1(y)}" x2="${f1(x)}" y2="${f1(y - up)}"/>`));
  return `<g class="lift"><polygon class="print" points="${pointList(print)}"/>${ties.join('')}</g>`
    + `<g class="body" style="--up:${-up}px">${body}</g>`;
}
