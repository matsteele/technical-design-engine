// The scripts added to the shell. A design that uses no optional one has none of their code.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Script } from 'node:vm';
import { DesignError, ENGINE_ROOT, readSource } from './config.js';

const shipped = (...names) => readFileSync(join(ENGINE_ROOT, ...names), 'utf8').replaceAll('\r\n', '\n');

/** The source that defines liveStates: the design's own file, or an add-on of the package. Null without "live". */
export function loadLive(folder, { live }) {
  if (live === undefined) return null;
  const file = typeof live === 'string' ? live : live.file;
  const own = file !== undefined;
  const name = own ? file : `addons/${live.addon}.js`;
  if (!own && !existsSync(join(ENGINE_ROOT, name))) throw new DesignError(`design.json: no add-on '${live.addon}'`);
  const source = own ? readSource(folder, file).replaceAll('\r\n', '\n') : shipped(name);
  if (/<\/script|<!--/i.test(source)) throw new DesignError(`${name}: '</script' and '<!--' are not allowed`);
  const server = own ? '' : `const LIVE_SERVER = ${JSON.stringify(live.server).replaceAll('<', '\\u003c')};\n`;
  const defined = `const liveStates = (() => {\n${server}${source}\nreturn liveStates;\n})();`;
  try {
    new Script(defined);
  } catch (error) {
    throw new DesignError(`${name}: ${error.message}`);
  }
  return defined;
}

/** {script, style} to add to the shell's own: for every page, and for a design that has `live` or uses what needs more. */
export function extras(live, { framesUsed, stated, trailed }) {
  const script = ['crop.js', 'reading.js', 'contents.js'].map((name) => shipped('page', name));
  if (live) script.push(`{\n${live}\n${shipped('page', 'live.js')}}`);
  if (framesUsed) script.push(shipped('page', 'frame.js'));
  const optional = [framesUsed && 'frame.css', stated && 'state-signs.css', trailed && 'trail.css'].filter(Boolean);
  return { script: script.join('\n'), style: ['reading.css', 'contents.css', ...optional].map((name) => shipped('page', name)).join('') };
}
