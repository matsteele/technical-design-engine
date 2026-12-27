// The turning view: a design with "look": "perspective", as a building seen in perspective from one place.
import { f1 } from './fmt.js';
import { levelNames } from './levels.js';
import { colouredState } from './opened.js';
import { turnedStyle } from './look.js';
import { artStyle } from './kit.js';
import {
  FLOOR_STYLE, PLATE_STYLE, STYLE, drawViews, frame, keyArt, keyed,
} from './scene.js';
import { carry } from './settled.js';
import { settle } from './turned-clear.js';
import { placed } from './placed.js';
import { paint } from './turned-paint.js';
import { LOOK_STYLE, VIEW_STYLE } from './views.js';
import { phaseStyle } from './phase-style.js';
import { everyPhaseHas } from './phases.js';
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
  options.blocked?.push(...new Set(found.blocked ?? []));
  const pictureAt = (s) => paint(found, s, words.at(paint(found, s).model));
  // An opened view is drawn settled, at today's size, on the place its part has in the picture at strength `s`.
  const viewsAt = (s, state, from = scene) => {
    const { context } = found;
    const projectFor = (node) => {
      const [x, y] = offsetOf(found.camera, node, s);
      return (px, py, pz = 0) => found.camera.at(px, py, pz, 0).map((value, i) => value + [x, y][i]);
    };
    return drawViews(from, context.nodes, pictureAt(s), {
      asked, faults: state === 'open' ? faults : [], flat: false, projectFor, camera: found.camera, state, signs: !colouredState(options.theme), turned: true,
    });
  };
  if (strength !== undefined) {
    return turnedSvg(scene, found, { s: strength, picture: pictureAt(strength), views: viewsAt(strength), levels });
  }
  // A view stands where its part ends up, in both drawings: shut in the closed one, carried there as the part moves.
  const [closed, settled] = [1, 0].map((s) => turnedSvg(scene, found, {
    s, picture: pictureAt(s), levels,
    views: carried(found, s ? onTheirWay(viewsAt(0, 'shut'), scene, viewsAt) : viewsAt(0, 'open'), s),
  }));
  return carry(closed, settled);
}

const posed = (view) => view.form === 'boards' || view.form === 'gates';

/** The closed views, those of boards and gates with their two places on the way from shut to open. */
function onTheirWay(views, scene, viewsAt) {
  const from = { ...scene, views: scene.views.filter(posed) };
  if (!from.views.length) return views;
  const [out, row] = ['out', 'row'].map((pose) => viewsAt(0, pose, from));
  let i = -1;
  return views.map((view) => {
    if (!/data-made="(boards|gates)"/.test(view)) return view;
    i += 1;
    return carry(carry(view, out[i], 'data-p1-'), row[i], 'data-p2-');
  });
}

/** How far a part stands from where it settles, on the screen, at strength `s`. */
function offsetOf(camera, node, s) {
  const middle = [(node.x0 + node.x1) / 2, (node.y0 + node.y1) / 2, node.z1];
  const [there, settled] = [s, 0].map((value) => camera.at(...middle, value));
  return there.map((value, i) => value - settled[i]);
}

/** The views, each moved as far as its part stands from where it settles at strength `s`. */
function carried({ camera, context }, views, s) {
  return views.map((view) => {
    if (/data-made="(boards|gates)"/.test(view)) return view; // drawn where the camera has them at each pose
    const [x, y] = offsetOf(camera, context.nodes.get(/data-part="([^"]*)"/.exec(view)[1]), s);
    return view.replace(' class="view"', ` class="view" transform="translate(${f1(x)} ${f1(y)})"`);
  });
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
  const phased = scene.phased;
  // Which lines are drawn is the drawing's own rule: a line that is left out does not fill its phase.
  if (phased) {
    const inDrawing = [...picture.out.join('').matchAll(/ data-phase="([^"]*)"/g)].flatMap((found) => found[1].split(' ').map(Number));
    everyPhaseHas(phased.names, inDrawing);
  }
  const style = [STYLE, floor && FLOOR_STYLE, lid && PLATE_STYLE, shown.some((node) => node.view) && LOOK_STYLE,
    views.length && VIEW_STYLE, art && artStyle([...picture.out, ...views].join('') + keyArt(marks)), turnedStyle(),
    shaped && SHAPE_STYLE, phased && phaseStyle(phased.names.length)].filter(Boolean).join('\n');
  // The names of the levels only where the design asks for them.
  const named = levels ? levelNames(shown, picture.every, { project }) : [];
  const composed = shown.some((node) => ['process', 'front'].includes(node.place));
  return frame({
    flat: false, step: 'processes', shown, states, marks, shapes: picture.shapes, every: picture.every, below: [],
    out: [...named, ...picture.out, ...views], style, composed: composed && !placed(scene), look: 'perspective',
    placed: placed(scene), phases: phased?.names,
  });
}
