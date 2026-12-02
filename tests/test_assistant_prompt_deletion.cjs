const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'assistant.js'), 'utf8');
const start = source.indexOf('  const reportsFor =');
const end = source.indexOf('  const chartColors =', start);
const storage = new Map();
const context = vm.createContext({
  window: { rows: [] },
  localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  },
  console,
});
vm.runInContext(`${source.slice(start, end)}\nthis.reportsFor = reportsFor; this.saveReportPrompt = saveReportPrompt; this.restoreReportPrompts = restoreReportPrompts;`, context);

const original = context.reportsFor({});
const title = original[0][0];
context.saveReportPrompt(title, 'Custom prompt');
assert.equal(context.reportsFor({})[0][1], 'Custom prompt');
context.saveReportPrompt(title, null);
assert.equal(context.reportsFor({}).some(([name]) => name === title), false);
assert.equal(context.reportsFor({}).length, original.length - 1);
assert.equal(JSON.parse(storage.get('eruditio-report-prompts-v1'))[title], null);
assert.equal(context.reportsFor({ sessions: 1 }).some(([name]) => name === title), false);

context.window.rows = [{ assessment: '80' }];
const stats = { sessions: 1, provinces: 1, average_age: 25 };
context.restoreReportPrompts();
const allReports = context.reportsFor(stats);
assert.equal(allReports.length, 8);
for (const [name] of allReports) {
  context.saveReportPrompt(name, null);
}
assert.equal(context.reportsFor(stats).length, 0);
context.restoreReportPrompts();
assert.deepEqual(context.reportsFor(stats), allReports);
context.saveReportPrompt('Executive summary', 'Keep my custom prompt');
context.saveReportPrompt('Geographic coverage report', null);
context.restoreReportPrompts();
assert.equal(context.reportsFor(stats).find(([name]) => name === 'Executive summary')[1], 'Keep my custom prompt');
assert.equal(context.reportsFor({}).some(([name]) => name === 'Geographic coverage report'), false);
assert.equal(Object.values(JSON.parse(storage.get('eruditio-report-prompts-v1'))).includes(null), false);

context.localStorage.setItem = () => { throw new Error('Storage unavailable'); };
context.console = { error() {} };
assert.throws(() => context.saveReportPrompt('Data quality review', null), /Could not save prompt changes/);
assert.throws(() => context.restoreReportPrompts(), /Could not restore report prompts/);
console.log('Assistant prompt deletion tests passed');
