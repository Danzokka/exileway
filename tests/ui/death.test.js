const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const DAMAGES = () => [['Physical', 'Físico', 'phys'], ['Fire', 'Fogo', 'fire'], ['Chaos', 'Caos', 'chaos']];
const readNumber = t => t ? +String(t).replace(/\./g, '') : 0;
const death = load(['util.js', 'pages/death.js'], ['hitArgs', 'hitSteps', 'changesHtml'], { DAMAGES, readNumber, PAGES: {}, state: {} });
const plain = value => JSON.parse(JSON.stringify(value));

test('only the damage types with a valid number go to the engine', () => {
  assert.deepEqual(plain(death.hitArgs({ hit: { Fire: '2.300', Chaos: '' }, after: true, active: {} })), { hit: { Fire: 2300 }, after: true, active: {} });
  assert.equal(death.hitArgs({ hit: {}, after: true }), null);
  assert.equal(death.hitArgs({ hit: { Fire: 'abc', Chaos: '10' }, after: true }), null);
});

test('a defence that held nothing still shows, because it explains the death', () => {
  const steps = death.hitSteps({ type: 'Fire', resist: 0, steps: { resistance: 0, armour: 0, reduction: 0, taken: -50 } });
  assert.deepEqual(plain(steps.map(s => [s.id, s.by])), [['resistance', 0], ['armour', 0], ['taken', -50]]);
});

test('without a change that is enough, the screen says how much is missing', () => {
  const html = death.changesHtml({ alive: false, margin: -7908, changes: [{ id: 'life', limit: 250, missing: 7646 }, { id: 'resistance', kind: 'Fire', limit: 65, missing: 1408 }] });
  assert.match(html, /Nenhuma mudança sozinha.*7\.908/s);
  assert.ok(html.indexOf('resistência a fogo') < html.indexOf('vida máxima'));
  assert.match(death.changesHtml({ alive: false, margin: -78, changes: [{ id: 'resistance', kind: 'Fire', limit: 65, amount: 4 }] }), /\+4% de resistência a fogo/);
});
