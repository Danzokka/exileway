const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

function lab() {
  const state = {}, D = { build: 'A', actions: [{ apply: { mods: '+1 to Strength' } }], char: { level: 80 }, gear: { 'Ring 1': {} }, base: {} };
  const app = load(['util.js', 'pages/lab.js'], ['triedTests', 'keepTest', 'testName', 'freshLab', 'TRIED_MAX'], {
    PAGES: {}, state, D, structuredClone, ELEMENTS: () => [], rateItems: null, COINS: [], slotName: slot => slot, labKey: () => D.build,
    mainGem: () => ({ name: 'Skill', level: 19 }), actionText: () => ({ title: 'Ação' }), modLines: text => text.split('\n').filter(Boolean)
  });
  state.lab = app.freshLab();
  return { ...app, state, D };
}
const result = dps => ({ CombinedDPS: dps, TotalEHP: 5 });

test('each scenario is kept once, the newest first, as it was when measured', () => {
  const { state, triedTests, keepTest } = lab();
  state.lab.mods = 'one'; keepTest(result(10)); state.lab.swaps.a = 'b'; keepTest(result(20));
  state.lab.swaps = {}; keepTest(result(11));
  assert.deepEqual([...triedTests().map(t => t.dps)], [20, 11]);
  assert.deepEqual([...triedTests().map(t => Object.keys(t.lab.swaps).length)], [1, 0]);
});

test('the list has a limit and belongs to one character', () => {
  const { state, D, triedTests, keepTest, TRIED_MAX } = lab();
  for (let i = 0; i < TRIED_MAX + 3; i++) { state.lab.mods = `mod ${i}`; keepTest(result(i)); }
  assert.deepEqual([triedTests().length, triedTests()[0].dps], [TRIED_MAX, TRIED_MAX + 2]);
  D.build = 'B'; assert.equal(triedTests().length, 0);
});

test('a test says every change it had', () => {
  const { freshLab, testName } = lab();
  const names = testName({ ...freshLab(), on: [0], swaps: { Old: 'New' }, mods: 'mod', slot: 'Ring 1', item: 'Item Class: Rings\nRarity: Rare\nLoop\nBase', gem: 20, level: 90 });
  assert.deepEqual([...names], ['Ação', 'New no lugar de Old', 'Ring 1: Loop', 'mod', 'Skill no nível 20', 'Personagem no nível 90']);
});
