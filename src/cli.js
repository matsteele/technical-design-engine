// The commands and their exit codes: 0 done, 1 the design is wrong, 2 the call is wrong.
import { resolve } from 'node:path';
import { CallError, DesignError, VERSION } from './config.js';
import { runCheck } from './checks.js';
import { runBuild, runDraw } from './page.js';
import { runInit } from './init.js';
import { runSheet } from './sheet.js';

const STEPS = ['boxes', 'layers', 'processes'];
const COMMANDS = {
  init: { flags: {}, run: runInit },
  draw: { flags: { '--step': STEPS, '--flat': null }, run: runDraw },
  build: { flags: {}, run: runBuild },
  check: { flags: { '--full': null, '--publish': null }, run: runCheck },
  sheet: { flags: {}, run: runSheet },
};
const HELP = `technical-design-engine ${VERSION}
Usage: node technical-design-engine.js <command> <design folder>

  init   write a sample design into a repository's .designs/ folder
  draw   draw scene.json to made/drawing.svg  [--step ${STEPS.join('|')}] [--flat]
  build  write page.html
  check  check the design and report  [--full: the checks in headless Chrome too]
         [--publish: --full, then the guards of .designs/house.md, then made/publish.json]
  sheet  write made/sheet.html, every stop as a small picture, and print its warnings
`;

export async function run(args) {
  const [name, ...rest] = args;
  if (name === undefined || name === 'help') {
    process.stdout.write(HELP);
    return name ? 0 : 2;
  }
  try {
    if (!Object.hasOwn(COMMANDS, name)) throw new CallError(`unknown command '${name}'`);
    const command = COMMANDS[name];
    const { folder, options } = parseArgs(command.flags, rest);
    return (await command.run(folder, options)) ?? 0;
  } catch (error) {
    if (!(error instanceof DesignError || error instanceof CallError)) throw error;
    process.stderr.write(`technical-design-engine: ${error.message}\n`);
    return error.exitCode;
  }
}

function parseArgs(flags, args) {
  const options = {};
  const folders = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (!arg.startsWith('-')) {
      folders.push(arg);
    } else if (!Object.hasOwn(flags, arg)) {
      throw new CallError(`unknown flag '${arg}'`);
    } else if (flags[arg] === null) {
      options[arg.slice(2)] = true;
    } else {
      i += 1;
      if (!flags[arg].includes(args[i])) throw new CallError(`${arg} takes one of ${flags[arg].join(', ')}`);
      options[arg.slice(2)] = args[i];
    }
  }
  if (folders.length !== 1) throw new CallError('name exactly one design folder');
  return { folder: resolve(folders[0]), options };
}
