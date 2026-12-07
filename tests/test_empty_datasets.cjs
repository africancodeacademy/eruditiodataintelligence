const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../frontend/datasets.js'), 'utf8');
const change = source.slice(source.indexOf('  const changeDataset ='), source.indexOf('  window.datasetReady ='));
const deletion = source.slice(source.indexOf('  deleteDatasetButton.onclick ='), source.indexOf('  const splitNamesButton ='));

async function deleteDataset(ids, accepted = true) {
  const stored = new Map([['eruditio.dataset', ids[0]]]);
  const events = [];
  const requests = [];
  const dropdown = {id: 'importDataset', value: ids[0], querySelectorAll: () => [{remove() {}}]};
  const label = {hidden: true};
  const button = {classList: {add() {}, remove() {}}};
  const context = vm.createContext({
    ids, deleteDatasetButton: button, renderSelector() {},
    localStorage: {setItem: (key, value) => stored.set(key, value), removeItem: key => stored.delete(key)},
    CSS: {escape: value => value}, CustomEvent: class {constructor(type) {this.type = type;}},
    window: {datasetReady: Promise.resolve(), confirmActionInPage: async () => accepted, load: async () => {}},
    document: {
      getElementById: id => id === 'importDataset' ? dropdown : id === 'newDatasetLabel' ? label : {textContent: ''},
      querySelectorAll: () => [dropdown], dispatchEvent: event => events.push(event.type),
    },
    readJSON: async (url, options) => {requests.push([url, options.method]); return {status: 'deleted'};},
  });
  vm.runInContext(`let selected = ids[0]; let datasets = ids.map(id => ({id, name:id}));\n${change}\n${deletion}`, context);
  await button.onclick();
  return {selected: vm.runInContext('selected', context), count: vm.runInContext('datasets.length', context),
    stored, events, requests, dropdown, label, button};
}

async function emptyDashboard() {
  const app = fs.readFileSync(path.join(__dirname, '../frontend/app.js'), 'utf8');
  const loader = app.slice(app.indexOf('let dashboardLoadVersion='), app.indexOf('function renderQuality('));
  const elements = new Map();
  const rendered = {};
  const context = vm.createContext({
    console, datasetReady: Promise.resolve(), selectedDataset: () => '',
    $: id => {if (!elements.has(id)) elements.set(id, {}); return elements.get(id);},
    stats: value => {rendered.stats = value;}, renderAnalytics: value => {rendered.analytics = value;},
    imports: value => {rendered.imports = value;}, records: value => {rendered.records = value;}, renderQuality() {},
    api: () => {throw Error('An empty workspace must not request deleted dataset data');},
    window: {rows: [{id: 'deleted'}], dashboardStats: {records: 99}, showDatasetLoading: value => {rendered.progress = value;}},
    document: {dispatchEvent() {}}, CustomEvent: class {},
  });
  await vm.runInContext(`${loader}\nload()`, context);
  assert.equal(rendered.stats.records, 0);
  assert.equal(rendered.analytics.records, 0);
  assert.equal(rendered.imports.length, 0);
  assert.equal(rendered.records.length, 0);
  assert.equal(context.window.rows.length, 0);
  assert.equal(context.window.dashboardStats.dataset_id, '');
  assert.equal(rendered.progress, 100);
  assert.match(elements.get('#datasetStatus').textContent, /Create a dataset/);
}

(async () => {
  const empty = await deleteDataset(['last']);
  assert.equal(empty.count, 0);
  assert.equal(empty.selected, '');
  assert.equal(empty.stored.has('eruditio.dataset'), false);
  assert.deepEqual(empty.requests, [['/api/datasets/last', 'DELETE']]);
  assert.deepEqual(empty.events, ['datasetchange']);
  assert.equal(empty.dropdown.value, '__new__');
  assert.equal(empty.label.hidden, false);
  assert.equal(empty.button.disabled, false);

  const remaining = await deleteDataset(['first', 'second']);
  assert.equal(remaining.selected, 'second');
  assert.equal(remaining.stored.get('eruditio.dataset'), 'second');
  assert.equal(remaining.label.hidden, true);

  const cancelled = await deleteDataset(['last'], false);
  assert.equal(cancelled.count, 1);
  assert.equal(cancelled.requests.length, 0);
  await emptyDashboard();
  console.log('Empty workspace deletion and dashboard tests passed.');
})().catch(error => {console.error(error); process.exitCode = 1;});
