const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'frontend', 'assistant.js'), 'utf8');
const start = source.indexOf('  const isDatasetSummary =');
const end = source.indexOf('  const summaryTable =', start);
assert.ok(start !== -1 && end > start);
const context = vm.createContext({});
vm.runInContext(`${source.slice(start, end)}\nthis.isDatasetSummary = isDatasetSummary;`, context);

for (const prompt of ['Summary', 'Give me a brief overview of the selected dataset', 'Summarize the data']) {
  assert.equal(context.isDatasetSummary(prompt), true, prompt);
}
for (const prompt of ['Summarize the dataset by gender', 'Create a demographic summary of the dataset', 'Summarize records by province', 'Explain that summary']) {
  assert.equal(context.isDatasetSummary(prompt), false, prompt);
}
console.log('Assistant summary classification tests passed');
