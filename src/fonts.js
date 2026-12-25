// The design's own font: its faces are read from the design folder and embedded in the page.
import { existsSync, readFileSync } from 'node:fs';
import { DesignError, facesOf, inside } from './config.js';

export const MOST_BYTES = 400 * 1024; // in all: every reader of the page downloads them
const SIGNATURE = 'wOF2';

function readFace(folder, { file, name, weight }) {
  const path = inside(folder, file);
  if (!existsSync(path)) throw new DesignError(`design.json, 'font': no ${file} in the design folder`);
  const data = readFileSync(path);
  if (data.subarray(0, 4).toString('latin1') !== SIGNATURE) {
    throw new DesignError(`design.json, 'font': ${file} is not a WOFF2 font`);
  }
  return { name, weight, data };
}

/** The faces of a design, read: [{name, weight, data}]. Empty without `font`. */
export function loadFont(folder, config) {
  const faces = facesOf(config).map((face) => readFace(folder, face));
  const bytes = faces.reduce((sum, face) => sum + face.data.length, 0);
  if (bytes > MOST_BYTES) {
    throw new DesignError(`design.json, 'font': the files are ${Math.ceil(bytes / 1024)} KB, more than ${MOST_BYTES / 1024} KB `
      + 'in all: cut each to the letters the page needs (a Latin subset), or give fewer weights');
  }
  return faces;
}

/** The style a page with its own font adds: the faces, and the first name ahead of the usual fonts, drawing included. */
export function fontStyle(faces) {
  if (!faces.length) return '';
  const rules = faces.map(({ name, weight, data }) => `@font-face{font-family:"${name}";`
    + `src:url(data:font/woff2;base64,${data.toString('base64')}) format("woff2");`
    + `${weight ? `font-weight:${weight};` : ''}font-display:swap}`);
  const family = `"${faces[0].name}",Helvetica,Arial,sans-serif`;
  // The drawing carries its own style, further down the page: the longer selectors win over it.
  return `${rules.join('\n')}\nbody{font-family:${family}}\nhtml svg.drawing,:is(#stage,.still,.zoomed) > svg{font-family:${family}}\n`;
}
