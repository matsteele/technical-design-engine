// The floating words of the turning view.
import { width } from './lines.js';
import { legsIn } from './turned-routes.js';

/** A place for each word, at each strength. Returns {at(s) → Map, warnings}. */
export function wordsOf(stage) {
  const { context, camera, routes, ground } = stage;
  const at = (s) => {
    const project = (p) => camera.at(...p, s);
    const found = new Map();
    const put = (key, text, [x, y]) => {
      const half = width(text, 13, false) / 2;
      found.set(key, { text, rect: [x - half, y - 8, x + half, y + 9] });
    };
    for (const route of Object.values(routes).flat()) {
      if (!route.verb) continue;
      const path = route.way(s).map(project);
      put(route, route.verb, [(path[0][0] + path[1][0]) / 2, (path[0][1] + path[1][1]) / 2 - 10]);
    }
    for (const leg of legsIn(context).filter((l) => l.word)) {
      const [x, y] = project(leg.foot);
      put(`${leg.plate.id} ${leg.part.id}`, leg.word, [x + 30, y - 20]);
    }
    for (const plate of context.plates.filter((p) => p.note)) {
      const [x, y] = project([plate.x0, plate.y0, (plate.z0 + plate.z1) / 2]);
      put(plate, plate.note, [x - 8 - width(plate.note, 13, false) / 2, y]);
    }
    if (ground) {
      const [x, y] = project([ground.corners[0][0], ground.corners[0][1], 0]);
      put(ground, ground.label, [x + 50, y - 10]);
    }
    return found;
  };
  return { at, warnings: [] };
}
