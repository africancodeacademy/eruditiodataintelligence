const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../frontend/datasets.js'), 'utf8');
const monitor = source.slice(source.indexOf('  const monitorImport ='), source.indexOf('  let file = null'));

async function checkRecovery(first) {
  const timers = new Map();
  let nextTimer = 0, calls = 0, loads = 0, workerStarts = 0;
  const messages = [];
  const context = vm.createContext({
    progressVersion: 1, progressTimer: undefined,
    progressRetry: {}, progressClose: {},
    setProgress: (...args) => messages.push(args),
    startImportWorker: (id, datasetId) => {
      assert.equal(id, 'job');
      assert.equal(datasetId, 'dataset');
      workerStarts++;
    },
    console: {error() {}},
    setTimeout: callback => { timers.set(++nextTimer, callback); return nextTimer; },
    clearTimeout: id => timers.delete(id),
    window: {
      datasetRequest: async () => {
        calls++;
        if (calls === 1) {
          if (first instanceof Error) throw first;
          return first;
        }
        return {status: 'completed', valid_rows: 10, rejected_rows: 0};
      },
      selectedDataset: () => 'dataset',
      load: async () => { loads++; }
    }
  });
  const poll = vm.runInContext(`${monitor}\nmonitorImport`, context);
  await poll('job', 'dataset', 1);
  assert.equal(workerStarts, first.status === 'queued' ? 1 : 0);
  assert.equal(timers.size, 1, 'Missing progress or a network error must keep polling');
  const [id, retry] = [...timers][0];
  timers.delete(id);
  await retry();
  assert.equal(messages.at(-1)[0], 'Import complete');
  assert.equal(loads, 1);
  assert.equal(timers.size, 0, 'Terminal imports must stop polling');
  await poll('old-job', 'dataset', 0);
  assert.equal(calls, 2, 'Superseded monitors must not make requests');
}

Promise.resolve()
  .then(() => checkRecovery({status: 'processing', progress: null}))
  .then(() => checkRecovery(new Error('Temporary network failure')))
  .then(() => checkRecovery({status: 'queued', progress: {phase: 'queued'}}))
  .then(() => console.log('Import progress recovery tests passed.'))
  .catch(error => { console.error(error); process.exitCode = 1; });
