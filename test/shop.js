// The invented system of the tests: a bicycle repair shop.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FORMAT, VERSION } from '../src/config.js';

const part = (id, name, place, order, more = {}) => ({ id, name, place, order, ...(place === 'built' && { extends: ['shop'] }), ...more });
const outside = (id, name, more = {}) => ({ id, name, place: 'behind', ...more });

export const ROW = [
  { id: 'shop', name: 'Shop computer', place: 'base' },
  part('desk', 'Front desk', 'built', 1),
  part('job-sheet', 'Job sheet', 'built', 2, { state: 'in-progress' }),
  part('workshop', 'Workshop', 'built', 3),
  part('till', 'Till', 'own', 4),
  part('reminders', 'Reminders', 'own', 5, { state: 'not-started' }),
];
export const PEOPLE = [{ id: 'mechanic', name: 'Mechanic', place: 'front', order: 1 }];
export const FLOWS = [
  { from: 'desk', to: 'job-sheet', verb: 'books in' },
  { from: 'job-sheet', to: 'workshop', verb: 'queues' },
];
export const PROCESSES = [
  { id: 'fix', name: 'Fix a bike', uses: ['job-sheet', 'workshop'], in: 'a booking', by: 'mechanic', hands_on: 'a receipt', to: 'till' },
];

export const SUPPLIER = outside('supplier', 'Parts supplier', { feeds: 'workshop', verb: 'ships parts' });
export const CARDS = outside('cards', 'Card service', { feeds: 'till', verb: 'confirms' });
export const BANK = outside('bank', 'Bank', { feeds: 'till', verb: 'settles' });
export const TEXTS = outside('texts', 'Text message service', { feeds: 'reminders', verb: 'delivers' });
export const POWER = outside('power', 'Power supply', { feeds: 'desk', verb: 'powers' });
export const COURIER = outside('courier', 'Courier', { feeds: 'desk', verb: 'collects' });
export const ACCOUNTS = outside('accounts', 'Accounts service');
export const REGISTER = outside('register', 'Regional cycle frame registration and theft lookup service',
  { feeds: 'desk', verb: 'checks frames' });

/** The row with these outside systems behind it, and whatever else the scene is given. */
export function shopScene(behind, { flows = [], processes = PROCESSES } = {}) {
  return { focus: 'workshop', parts: [...ROW, ...structuredClone(behind), ...PEOPLE], flows: [...FLOWS, ...flows], processes };
}

/** A flow out of the row into an outside system. */
export const BOOKS = { from: 'till', to: 'accounts', verb: 'files sales' };
export const SCENES = {
  one: shopScene([SUPPLIER]),
  three: shopScene([SUPPLIER, CARDS, BANK]),
  four: shopScene([POWER, SUPPLIER, CARDS, BANK]),
  six: shopScene([POWER, COURIER, SUPPLIER, CARDS, BANK, TEXTS]),
  long: shopScene([REGISTER, SUPPLIER, CARDS]),
  into: shopScene([SUPPLIER, CARDS, ACCOUNTS], { flows: [BOOKS] }),
  handsOn: shopScene([SUPPLIER, ACCOUNTS], {
    processes: [...PROCESSES, { id: 'close', name: 'Close the books', uses: ['till'], hands_on: 'a return', to: 'accounts' }],
  }),
};

// The two opened views of the shop.
export const JOBS = {
  id: 'jobs', of: 'job-sheet', form: 'layers', items: [
    { id: 'today', name: "Today's jobs", mark: 'list',
      inside: [{ id: 'slots', name: 'Collection slots', mark: 'timeline' }, { id: 'notes', mark: 'card' }] },
    { id: 'regular', name: 'Regular customers', mark: 'cells' },
    { id: 'ordered', name: 'Parts on order', state: 'not-started', mark: 'card' },
  ],
};
export const REPAIR = {
  id: 'repair', of: 'workshop', form: 'steps', back: ['test', 'fit'], items: [
    { id: 'strip', name: 'Strip the bike' },
    { id: 'sort', name: 'Keep what is sound', keeps: 0.7 },
    { id: 'fit', name: 'Fit parts', mark: 'spokes' },
    { id: 'order', name: 'Order a part', beside: true },
    { id: 'test', name: 'Test ride', mark: 'tick' },
  ],
};
export const SHOP_MARKS = {
  spokes: [['poly', [[0.2, 0.3], [0.8, 0.2], [0.86, 0.66]], 'soft'], ['dot', 0.5, 0.5],
    ['line', [[0.5, 0.14], [0.44, 0.84]], 'thin'], ['rect', 0.1, 0.2, 0.4, 0.8]],
};

export const VISIT = {
  id: 'visit', of: 'fix', form: 'steps', items: [
    { id: 'book', name: 'Book in', mark: 'card' }, { id: 'mend', name: 'Repair' },
    { id: 'try', name: 'Test ride', mark: 'tick' }, { id: 'give', name: 'Hand back', state: 'not-started' },
  ],
};
export const NOTIFY = {
  id: 'notify', of: 'reminders', form: 'layers', items: [{ id: 'text', name: 'Text' }, { id: 'email', name: 'Email' }],
};

/** Boards on the till: two runs, one after the other, and two lines compared. */
export const BILL = {
  id: 'bill', of: 'till', form: 'boards', items: [
    { id: 'booked', name: 'Booked in', mark: 'card', out: 0.5 },
    { id: 'mended', name: 'Mended', mark: 'spokes', out: 0.47 },
    { id: 'billed', name: '', gap: { low: 'Quoted', high: 'Charged', name: 'Extra work' } },
  ],
};

/** Gates on the flow into the workshop. */
export const SAFETY = {
  id: 'safety', of: 'job-sheet>workshop', form: 'gates', items: [
    { id: 'brakes', name: 'Brakes hold', mark: 'tick' }, { id: 'lights', name: 'Lights work', mark: 'card' },
    { id: 'signed', name: 'Signed off', state: 'not-started' },
  ],
};

/** The shop with its supplier and its two services, and both views. */
export const opened = () => ({ ...shopScene([SUPPLIER, CARDS, BANK]), views: structuredClone([JOBS, REPAIR, VISIT]) });

const stop = (id, title, picture, text, about = []) => ({ id, title, picture, body: [{ text, about }] });
export const STOPS = [
  stop('overview', 'The shop', { lit: ['workshop', 'desk'] }, 'The workshop does the repair.', ['workshop', 'desk']),
  stop('sheet', 'The job sheet', { open: ['jobs'] }, 'The sheet holds three lists.', ['job-sheet']),
  stop('today', "Today's jobs", { open: ['jobs'], lit: ['jobs.today'] }, "The mechanic reads ((today's jobs|jobs.today)) first.",
    ['jobs.today']),
  stop('two', 'Two lists', { open: ['jobs'], lit: ['jobs.today', 'jobs.regular'] }, 'Both lists name a customer.', ['jobs.regular']),
  stop('repair', 'The repair', { open: ['repair'] }, 'A repair runs five steps.', ['workshop']),
  stop('parts', 'Keeping and fitting', { open: ['repair'], lit: ['repair.sort', 'repair.fit'] },
    'What is sound is kept, then parts are fitted.', ['repair.sort', 'repair.fit']),
  stop('notify', 'Reminders', { open: ['notify'], lit: ['notify.text'] }, 'A reminder goes by text first.', ['notify.text']),
  stop('visit', 'A visit', { open: ['visit'], lit: ['visit.mend'] }, 'A visit has four steps.', ['visit.mend']),
  stop('money', 'Payment', { lit: ['till', 'cards', 'bank'] }, 'The till asks the card service and the bank.',
    ['till', 'cards', 'bank']),
];

/** Writes the shop as a design folder. `change` may alter the scene and the sections before they are written. */
export function writeShop(folder, change = () => {}) {
  const scene = { ...opened(), layout: { notify: { at: 'right', why: 'the space past the last part is empty' } } };
  scene.views.push(structuredClone(NOTIFY));
  const sections = structuredClone(STOPS);
  change(scene, sections);
  const config = { engine: VERSION, format: FORMAT, title: 'Repair shop', lede: 'A bike comes in, is fixed and is collected.',
    text: ['text.json'], drawing: 'scene.json' };
  mkdirSync(folder, { recursive: true });
  const files = { 'design.json': config, 'scene.json': scene, 'marks.json': SHOP_MARKS, 'text.json': { sections } };
  for (const [name, data] of Object.entries(files)) writeFileSync(join(folder, name), `${JSON.stringify(data, null, 1)}
`);
  return folder;
}
