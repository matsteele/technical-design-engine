// Long rows for the turning view: a report export of 2 to 15 parts, each with a person, an outside system and a
// process. The outside system feeds the first part, the one furthest from the middle of the floor.
const NAMES = ['Intake', 'Checks', 'Cleaning', 'Joining', 'Totals', 'Layout', 'Render', 'Signing', 'Store', 'Send',
  'Notify', 'Archive', 'Audit', 'Purge', 'Summary'];
const VERBS = ['passes rows', 'queues', 'sends'];

function row(count, { feeders = 1 } = {}) {
  const parts = NAMES.slice(0, count).map((name, i) => ({
    id: name.toLowerCase(), name, place: 'built', order: i + 1, extends: ['worker'],
  }));
  const sources = [['source', 'Mail service', 'delivers'], ['ledger', 'Ledger service', 'posts']].slice(0, feeders)
    .map(([id, name, verb]) => ({ id, name, place: 'behind', feeds: 'intake', verb }));
  return {
    focus: parts[1].id,
    parts: [{ id: 'worker', name: 'Job worker', place: 'base' }, ...parts, ...sources,
      { id: 'analyst', name: 'Analyst', place: 'front', order: 1 }],
    flows: [{ from: 'analyst', to: 'intake', verb: 'asks' },
      ...parts.slice(1).map((p, i) => ({ from: parts[i].id, to: p.id, ...(i < 3 && { verb: VERBS[i] }) }))],
    processes: [{ id: 'export', name: 'Export a report', uses: parts.slice(0, 2).map((p) => p.id), in: 'a report id',
      by: 'analyst', hands_on: 'the file', to: parts.at(-1).id }],
  };
}

/** A flow that skips a part: a line along the row past what stands between. */
const skipping = () => {
  const scene = row(4);
  scene.flows.push({ from: 'intake', to: 'cleaning', verb: 'retries' });
  return scene;
};

export const ROWS = {
  skip: skipping(),
  row2: row(2), row6: row(6, { feeders: 2 }), row8: row(8), row12: row(12), row15: row(15),
};
