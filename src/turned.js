// The turning view: a design with "look": "perspective", as a building seen in perspective from one place.
import { escape } from './kit.js';
import { levelNames } from './levels.js';
import { turnedStyle } from './look.js';
import { bounds } from './lines.js';
import { artStyle } from './kit.js';
import {
  FLOOR_STYLE, PLATE_STYLE, STYLE, drawViews, frame, keyArt, keyed,
} from './scene.js';
import { carry } from './settled.js';
import { settle } from './turned-clear.js';
import { paint } from './turned-paint.js';
import { LOOK_STYLE, VIEW_STYLE } from './views.js';
import { SHAPE_STYLE } from './shapes.js';

/**
 * The SVG text of a loaded scene under the turning view: closed, with its settled numbers on the elements. A
 * `strength` asked for, from 1 (closed) to 0 (settled), gives the one drawing at it instead.
 */
export function renderTurned(scene, options, warnings) {
  const { asked = {}, lifts = [], faults = [], strength, levels = false } = options;
  const found = settle(scene, lifts);
  const { words } = found;
  warnings.push(...found.warnings, ...words.warnings);
  const pictureAt = (s) => paint(found, s, words.at(paint(found, s).model));
  // An opened view is drawn settled, at today's size, on the place its part has in the picture at strength `s`.
  const viewsAt = (s) => {
    const { context, camera } = found;
    const projectFor = (node) => {
      const middle = [(node.x0 + node.x1) / 2, (node.y0 + node.y1) / 2, node.z1];
      const [there, settled] = [s, 0].map((value) => camera.at(...middle, value));
      return (x, y, z = 0) => camera.at(x, y, z, 0).map((value, i) => value + there[i] - settled[i]);
    };
    return drawViews(scene, context.nodes, pictureAt(s), { asked, faults, flat: false, projectFor });
  };
  if (strength !== undefined) return turnedSvg(scene, found, { s: strength, picture: pictureAt(strength), views: viewsAt(strength), levels });
  // A view is only ever seen at a stop that opens it, so it stands where its part ends up, in both drawings.
  const views = viewsAt(0);
  const [closed, settled] = [1, 0].map((s) => turnedSvg(scene, found, { s, picture: pictureAt(s), views, levels }));
  return carry(closed, settled);
}

/** One drawing of the stage `found`: its picture at one strength, under its opened views. */
function turnedSvg(scene, found, { s, picture, views, levels }) {
  const { shown, floor, camera } = found;
  const sheetMarks = scene.views.some((view) => view.items.some((item) => [item, ...(item.inside ?? [])].some((sheet) => sheet.mark)));
  const shaped = shown.some((node) => node.form || node.file);
  const art = shaped || shown.some((node) => node.mark) || (views.length && sheetMarks);
  const lid = shown.some((node) => node.place === 'process');
  const project = (x, y, z = 0) => camera.at(x, y, z, s);
  const { states, marks } = keyed(scene, shown, picture.shapes, false);
  const style = [STYLE, floor && FLOOR_STYLE, lid && PLATE_STYLE, shown.some((node) => node.view) && LOOK_STYLE,
    views.length && VIEW_STYLE, art && artStyle([...picture.out, ...views].join('') + keyArt(marks)), turnedStyle(),
    shaped && SHAPE_STYLE].filter(Boolean).join('\n');
  // The names of the levels only where the design asks for them.
  const named = levels ? levelNames(shown, picture.every, { project }) : [];
  const composed = shown.some((node) => ['process', 'front'].includes(node.place));
  return frame({
    flat: false, step: 'processes', shown, states, marks, shapes: picture.shapes, every: picture.every, below: [],
    out: [...named, ...picture.out, ...views], style, composed, look: 'perspective',
  });
}
