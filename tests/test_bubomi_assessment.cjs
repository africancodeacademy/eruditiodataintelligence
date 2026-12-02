const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.style = {};
    this.attributes = {};
    this.listeners = {};
  }
  append(child) { this.children.push(child); }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, handler) { this.listeners[type] = handler; }
  matches(selector) { return selector === '.bubomi-choice' && this.className === 'bubomi-choice'; }
  querySelectorAll(selector) {
    return this.children.flatMap(child => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector)
    ]);
  }
  dispatchEvent(event) {
    const handler = this.parentForm.listeners[event.type];
    if (handler) handler({ target: this });
  }
}

const context = vm.createContext({
  window: {},
  Event: class { constructor(type) { this.type = type; } },
  document: { createElement: tag => new Element(tag) }
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'frontend', 'bubomi-assessment.js'), 'utf8'), context);
const form = context.window.createBubomiAssessment();
assert.equal(form.children.length, 2);
const fields = form.children.flatMap(page => page.children.filter(child => child.tag === 'input' || child.tag === 'textarea'));
const choices = fields.filter(field => field.type === 'radio');
assert.equal(fields.filter(field => field.type === 'text').length, 4);
assert.equal(fields.find(field => field.name === 'date').type, 'date');
assert.equal(fields.filter(field => field.tag === 'textarea').length, 5);
assert.equal(choices.length, 89);
const registration = ['name', 'surname', 'id-number'].map(name => fields.find(field => field.name === name));
const gaps = registration.slice(1).map((field, index) =>
  Number.parseFloat(field.style.top) - Number.parseFloat(registration[index].style.top) - Number.parseFloat(registration[index].style.height));
assert.ok(Math.abs(gaps[0] - gaps[1]) < 0.00001);
assert.ok(choices.every(field => !field.checked && field.attributes['aria-label']));
for (const [prefix, count, options] of [['preMoney', 10, 2], ['preCredit', 6, 2], ['postMoney', 10, 2], ['postCredit', 6, 2], ['ratings', 5, 5]]) {
  for (let row = 1; row <= count; row++) {
    assert.equal(choices.filter(field => field.name === `${prefix}-${row}`).length, options);
  }
}
assert.ok(fields.every(field => ['left', 'top', 'width', 'height'].every(key => {
  const value = Number.parseFloat(field.style[key]);
  return Number.isFinite(value) && value >= 0 && value <= 100;
})));
choices.forEach(choice => { choice.parentForm = form; });
const choice = choices[0];
choice.checked = true;
form.listeners.change({ target: choice });
form.listeners.click({ target: choice });
assert.equal(choice.checked, false);
choice.checked = true;
form.listeners.change({ target: choice });
let prevented = false;
form.listeners.keydown({ key: ' ', repeat: false, target: choice, preventDefault: () => { prevented = true; } });
assert.equal(choice.checked, false);
assert.equal(prevented, true);
console.log('Bubomi assessment field tests passed.');
