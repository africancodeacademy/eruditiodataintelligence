const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../frontend/datasets.js'), 'utf8');
const start = source.indexOf('  const readJSON =');
const end = source.indexOf('\n  window.selectedDataset', start);
const definition = source.slice(start, end);

async function createReader(response) {
  const context = vm.createContext({
    fetch: async () => response,
    URL,
    location: {origin: 'https://example.test'},
    window: {}
  });
  return vm.runInContext(`${definition}\nreadJSON`, context);
}

async function run() {
  const readJSON = await createReader({
    ok: false,
    status: 500,
    text: async () => 'Internal Server Error'
  });
  await assert.rejects(
    readJSON('/api/imports/upload-url', {method: 'POST'}),
    /\/api\/imports\/upload-url failed \(500\): Internal Server Error/
  );

  const readJSONDetail = await createReader({
    ok: false,
    status: 502,
    text: async () => JSON.stringify({detail: 'Storage unavailable'})
  });
  await assert.rejects(
    readJSONDetail('/api/imports/upload-url', {method: 'POST'}),
    /\/api\/imports\/upload-url failed \(502\): Storage unavailable/
  );
}

run().then(() => console.log('API error response tests passed.')).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
