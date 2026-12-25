// `init`: the sample design and the README beside it. The engine itself is not copied.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { CallError, ENGINE_ROOT, FORMAT, VERSION } from './config.js';
import { LOOK } from './look.js';

const README = `# Designs

Each folder here is one design. \`page.html\` is made from the other files; open it in a browser.
The page is built with the technical design engine (Node 22, nothing to install). \`<engine>\` is the folder that holds it:

    node <engine>/technical-design-engine.js build .designs/<design>
    node <engine>/technical-design-engine.js check .designs/<design>

\`design.json\` names the engine version that last built the design (\`engine\`) and its file format (\`format\`).
Any engine of the same format builds it.
`;

/** The files git would leave out of the repository. Not a repository: none. */
function ignored(folder, paths) {
  let base = folder;
  while (!existsSync(base)) base = dirname(base);
  try {
    const out = execFileSync('git', ['-C', base, 'check-ignore', '--stdin'], {
      input: paths.join('\n'), encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'],
    });
    return out.split('\n').filter(Boolean);
  } catch (error) {
    if (error.status !== 1) process.stderr.write('warning: not checked against .gitignore (no git repository here)\n');
    return [];
  }
}

export function runInit(folder) {
  const designs = dirname(folder);
  if (basename(designs) !== '.designs') throw new CallError('a design folder sits in .designs/, as .designs/<design>');
  if (existsSync(join(folder, 'design.json'))) throw new CallError(`${folder} already holds a design`);
  const sample = join(ENGINE_ROOT, 'sample');
  const config = {
    engine: VERSION, format: FORMAT, ...JSON.parse(readFileSync(join(sample, 'design.json'), 'utf8')), look: LOOK,
  };
  const written = [
    [join(folder, 'design.json'), `${JSON.stringify(config, null, 2)}\n`],
    [join(folder, '.gitignore'), 'made/\n'],
    ...['text.json', 'scene.json'].map((name) => [join(folder, name), readFileSync(join(sample, name))]),
  ];
  if (!existsSync(join(designs, 'README.md'))) written.push([join(designs, 'README.md'), README]);
  const left = ignored(folder, [...written.map(([target]) => target), join(folder, 'page.html')]);
  if (left.length) throw new CallError(`git ignores these files, so nothing was written:\n${left.join('\n')}`);
  for (const [target, content] of written) {
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  process.stdout.write(`Wrote ${written.length} files. Next: build ${folder}\n`);
}
