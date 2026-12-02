const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = vm.createContext({ window: {} });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'frontend', 'signature-background.js'), 'utf8'), context);
const remove = context.window.removeSignatureBackground;
const image = (background, ink) => {
  const width = 24, height = 16;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = x >= 5 && x <= 18 && y >= 5 && y <= 10 ? ink : background;
      data.set(color, (y * width + x) * 4);
    }
  }
  return { data, width, height };
};
for (const background of [[255, 255, 255, 255], [225, 220, 205, 255], [185, 190, 180, 255]]) {
  const sample = image(background, [25, 30, 55, 255]);
  const bounds = remove(sample, sample.width, sample.height);
  assert.equal(sample.data[3], 0);
  assert.ok(sample.data[(6 * sample.width + 6) * 4 + 3] > 240);
  assert.deepEqual({ ...bounds }, { left: 5, top: 5, width: 14, height: 6 });
}
const transparent = image([0, 0, 0, 0], [15, 20, 50, 180]);
remove(transparent, transparent.width, transparent.height);
assert.equal(transparent.data[(6 * transparent.width + 6) * 4 + 3], 180);
const blank = image([225, 220, 205, 255], [225, 220, 205, 255]);
assert.throws(() => remove(blank, blank.width, blank.height), /No visible signature/);
const dark = image([40, 40, 40, 255], [0, 0, 0, 255]);
assert.throws(() => remove(dark, dark.width, dark.height), /background is too dark/);
console.log('Signature background tests passed.');
