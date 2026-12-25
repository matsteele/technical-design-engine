// A headless Chrome driven over its debugging pipe: no port, no network, no dependency.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CallError } from './config.js';

const USUAL_PLACES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];
const ANSWER_WITHIN = 30_000;
const PHONE_BELOW = 768;

/** CHROME_PATH, then the usual places. Null when there is none. */
export function findChrome(env = process.env, places = USUAL_PLACES) {
  return [env.CHROME_PATH, ...places].find((path) => path && existsSync(path)) ?? null;
}

const FLAGS = [
  '--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', '--host-resolver-rules=MAP * ~NOTFOUND',
];

const within = (promise, what, limit = ANSWER_WITHIN) => {
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new CallError(`Chrome did not answer (${what})`)), limit);
  });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};

/** Messages on the pipe are JSON, each ended by a zero byte. */
function connect(child) {
  const [, , , input, output] = child.stdio;
  const waiting = new Map();
  const listeners = new Map();
  let id = 0;
  let rest = '';
  const receive = (message) => {
    if (!message.id) return listeners.get(message.sessionId)?.(message);
    const call = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error) return call?.reject(new CallError(`Chrome refused: ${message.error.message}`));
    return call?.resolve(message.result);
  };
  output.setEncoding('utf8');
  output.on('data', (data) => {
    const messages = (rest + data).split('\0');
    rest = messages.pop();
    messages.forEach((message) => receive(JSON.parse(message)));
  });
  const gone = () => waiting.forEach((call) => call.reject(new CallError('Chrome stopped')));
  child.on('exit', gone);
  child.on('error', gone);
  input.on('error', gone);
  const send = (method, params = {}, sessionId, limit) => within(new Promise((resolve, reject) => {
    id += 1;
    waiting.set(id, { resolve, reject });
    input.write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
  }), method, limit);
  return { send, listeners };
}

/** A tab of one size. `errors` collects what the console and the content policy report. */
async function openPage({ send, listeners }, { width, height, reducedMotion = false }) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params, limit) => send(method, params, sessionId, limit);
  const errors = [];
  let loaded = () => {};
  listeners.set(sessionId, ({ method, params }) => {
    if (method === 'Page.loadEventFired') loaded();
    const found = errorIn(method, params);
    if (found) errors.push(found);
  });
  for (const domain of ['Page', 'Runtime', 'Log']) await call(`${domain}.enable`);
  await call('Emulation.setDeviceMetricsOverride', {
    width, height, deviceScaleFactor: 1, mobile: width < PHONE_BELOW,
  });
  await call('Emulation.setEmulatedMedia', {
    features: [
      { name: 'prefers-color-scheme', value: 'light' },
      { name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' },
    ],
  });
  const evaluate = async (expression, limit) => {
    const { result, exceptionDetails } = await call('Runtime.evaluate', {
      expression, returnByValue: true, awaitPromise: true,
    }, limit);
    if (exceptionDetails) {
      throw new CallError(`in the page: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`);
    }
    return result.value;
  };
  const goto = async (path, hash = '') => {
    const load = new Promise((resolve) => { loaded = resolve; });
    await call('Page.navigate', { url: `${pathToFileURL(path).href}${hash}` });
    await within(load, `loading ${path}`);
  };
  const press = async (key, code, windowsVirtualKeyCode, text) => {
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, text });
    await call('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode });
  };
  const close = () => send('Target.closeTarget', { targetId });
  return { goto, evaluate, press, close, errors, call };
}

function errorIn(method, params) {
  if (method === 'Runtime.exceptionThrown') {
    return params.exceptionDetails.exception?.description?.split('\n')[0] ?? params.exceptionDetails.text;
  }
  if (method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(params.type)) {
    return params.args.map((arg) => arg.value ?? arg.description).join(' ');
  }
  if (method === 'Log.entryAdded' && params.entry.level === 'error') return params.entry.text;
  return null;
}

/** Run `work(newPage)` with a Chrome that is stopped and cleared away afterwards. */
export async function withChrome(work, chrome = findChrome()) {
  if (!chrome) throw new CallError('no Chrome found: set CHROME_PATH to its program');
  const profile = mkdtempSync(join(tmpdir(), 'technical-design-engine-chrome-'));
  const child = spawn(chrome, [...FLAGS, `--user-data-dir=${profile}`, 'about:blank'], {
    stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
  });
  const exited = new Promise((resolve) => { child.on('exit', resolve); child.on('error', resolve); });
  try {
    const browser = connect(child);
    return await work((options) => openPage(browser, options));
  } finally {
    child.kill();
    await exited;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
