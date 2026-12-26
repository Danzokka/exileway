const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const list = value => JSON.parse(JSON.stringify(value));

function look(asked) {
  const page = { dataset: {} }, window = {}, document = { documentElement: page, querySelectorAll: () => [] };
  return { page, ...load(['util.js', 'look.js'], ['applyLook', 'highContrast', 'tr'], { window, document, matchMedia: () => ({ matches: asked, addEventListener() {} }) }) };
}

test('contrast follows the system until the person chooses', () => {
  for (const [asked, contrast, wanted] of [[false, 'system', 'normal'], [true, 'system', 'high'], [false, 'on', 'high'], [true, 'off', 'off']]) {
    const { page, applyLook } = look(asked); applyLook({ contrast });
    assert.equal(page.dataset.contrast, wanted, `${asked} ${contrast}`);
  }
});

test('the keyboard reaches every passive once, starting from what is allocated', () => {
  const { walkOrder } = load(['tree.js'], ['walkOrder']);
  const [a, b, c, d, alone] = ['a', 'b', 'c', 'd', 'alone'].map(id => ({ id, on: id === 'b' || id === 'c', mark: id === 'd' ? 'plan' : null }));
  // a, b, c e d fecham um ciclo; a última não tem ligação
  const order = walkOrder([a, b, c, d, alone], [{ a, b }, { a: b, b: c }, { a: c, b: d }, { a: d, b: a }]);
  assert.deepEqual(list(order.map(n => n.id)), ['b', 'c', 'd', 'a', 'alone']);
});
