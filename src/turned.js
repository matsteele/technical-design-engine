// The turning view: a design with "look": "perspective", as a building seen in perspective from one place.
import { escape } from './kit.js';
import { layersStyle } from './look.js';
import { bounds } from './lines.js';
import { ART_STYLE } from './kit.js';
import {
  FLOOR_STYLE, PLATE_STYLE, STYLE, drawViews, frame,
} from './scene.js';
import { settle } from './turned-clear.js';
import { paint } from './turned-paint.js';
import { wordsOf } from './turned-words.js';
import { LOOK_STYLE, VIEW_STYLE } from './views.js';

/** The SVG text of a loaded scene under the turning view, at `strength` 1 (closed) or 0 (settled). */
export function renderTurned(scene, options, warnings) {
  const { asked = {}, lifts = [], faults = [], strength = 1 } = options;
  const found = settle(scene, lifts);
  const words = wordsOf(found);
  warnings.push(...found.warnings, ...words.warnings);
  const picture = paint(found, strength, words.at(strength));
  const { context, shown, floor, camera } = found;
  const project = (x, y, z = 0) => camera.at(x, y, z, strength);
  const views = drawViews(scene, context.nodes, picture, { asked, faults, flat: false, project });
  const sheetMarks = scene.views.some((view) => view.items.some((item) => [item, ...(item.inside ?? [])].some((s) => s.mark)));
  const art = shown.some((node) => node.mark) || (views.length && sheetMarks);
  const lid = shown.some((node) => node.place === 'process');
  const style = [STYLE, floor && FLOOR_STYLE, lid && PLATE_STYLE, shown.some((node) => node.view) && LOOK_STYLE,
    views.length && VIEW_STYLE, art && ART_STYLE, layersStyle()].filter(Boolean).join('\n');
  const composed = shown.some((node) => ['process', 'front'].includes(node.place));
  return frame({
    flat: false, step: 'processes', shown, shapes: picture.shapes, every: picture.every, below: [],
    out: [...picture.out, ...views], style, composed, look: 'perspective',
  });
}
