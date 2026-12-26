const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const { pastNumbers, pastPoints } = load(['util.js', 'pages/history.js'], ['pastNumbers', 'pastPoints'], {
  PAGES: {}, DAMAGES: () => [], ELEMENTS: () => [['Fire', 'Fogo']], TAURI: null, tag: (icon, text) => `<i>${text}</i>`, signed: (n, d, unit = '') => `[${n.toFixed(d)}${unit}]`
});
const version = (at, dps, comparable) => ({ at, level: 80 + at, comparable, stats: { CombinedDPS: dps, FireResist: 70 + at } });

test('numbers of the same engine show the difference', () => {
  const html = pastNumbers({ from: version(1, 100, true), to: version(3, 150, true) });
  assert.match(html, /\[50\.0%\]/);
  assert.match(html, /\[2%\]/);
});

test('numbers of another engine are marked and never compared', () => {
  const list = [version(1, 100, false), version(2, 150, true)], html = pastNumbers({ from: list[0], to: list[1] });
  assert.match(html, /versões diferentes do motor/);
  assert.doesNotMatch(html, /\[|Diferença<\/th>/);
  assert.equal(pastPoints(list, 'CombinedDPS').length, 1);
  assert.equal(pastPoints(list, 'level').length, 2);
});
