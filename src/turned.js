// The turning view: a design with "look": "perspective", as a building seen in perspective from one place.
import { escape } from './kit.js';
import { levelNames } from './levels.js';
import { colouredState } from './opened.js';
import { turnedStyle } from './look.js';
import { bounds } from './lines.js';
import { artStyle } from './kit.js';
import {
  FLOOR_STYLE, PLATE_STYLE, STYLE, drawViews, frame, keyArt, keyed,
} from './scene.js';
import { settle } from './turned-clear.js';
import { placed } from './placed.js';
import { paint } from './turned-paint.js';
import { LOOK_STYLE, VIEW_STYLE } from './views.js';
import { SHAPE_STYLE } from './shapes.js';

/** The SVG text of a loaded scene under the turning view, at `strength` 1 (closed) or 0 (settled). */
export function renderTurned(scene, options, warnings) {
  const { asked = {}, lifts = [], faults = [], strength = 1, levels = false } = options;
  const found = settle(scene, lifts);
  const { words } = found;
  warnings.push(...found.warnings, ...words.warnings);
  const picture = paint(found, strength, words.at(paint(found, strength).model));
  const { context, shown, floor, camera } = found;
  // An opened view is drawn settled, at today's size, on the place its part has in this picture.
  const projectFor = (node) => {
    const middle = [(node.x0 + node.x1) / 2, (node.y0 + node.y1) / 2, node.z1];
    const [there, settled] = [strength, 0].map((s) => camera.at(...middle, s));
    return (x, y, z = 0) => camera.at(x, y, z, 0).map((value, i) => value + there[i] - settled[i]);
  };
  const views = drawViews(scene, context.nodes, picture, {
    asked, faults, flat: false, projectFor, signs: !colouredState(options.theme), turned: true,
  });
  const sheetMarks = scene.views.some((view) => view.items.some((item) => [item, ...(item.inside ?? [])].some((s) => s.mark)));
  const shaped = shown.some((node) => node.form || node.file);
  const art = shaped || shown.some((node) => node.mark) || (views.length && sheetMarks);
  const lid = shown.some((node) => node.place === 'process');
  const project = (x, y, z = 0) => camera.at(x, y, z, strength);
  const { states, marks } = keyed(scene, shown, picture.shapes, false);
  const style = [STYLE, floor && FLOOR_STYLE, lid && PLATE_STYLE, shown.some((node) => node.view) && LOOK_STYLE,
    views.length && VIEW_STYLE, art && artStyle([...picture.out, ...views].join('') + keyArt(marks)), turnedStyle(),
    shaped && SHAPE_STYLE].filter(Boolean).join('\n');
  // The names of the levels only where the design asks for them.
  const named = levels ? levelNames(shown, picture.every, { project }) : [];
  const composed = shown.some((node) => ['process', 'front'].includes(node.place));
  return frame({
    flat: false, step: 'processes', shown, states, marks, shapes: picture.shapes, every: picture.every, below: [],
    out: [...named, ...picture.out, ...views], style, composed: composed && !placed(scene), look: 'perspective',
    placed: placed(scene),
  });
}
