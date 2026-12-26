const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const NOTHING = () => {};
function page(names) {
  const claims = [], said = [], state = {};
  let linked = null;
  const api = {
    gameClaim: async name => { claims.push(name); linked = name; },
    gameCheck: async () => linked ? { state: 'fresh', name: linked } : { state: 'pick', candidates: names.map(name => ({ name, class: 'Monk', level: 90 })) }
  };
  const got = load(['util.js', 'game.js'], ['GAME', 'checkGame'], { api, state, save: NOTHING, say: m => said.push(m), glyph: () => '', navIcon: () => '', button: () => '', D: { build: 'Mine' }, document: { querySelector: () => null, querySelectorAll: () => [] }, paintWho: NOTHING, paintNotices: NOTHING, complain: NOTHING });
  return { ...got, claims, said };
}

test('the only character of the class is linked once, and undoing sticks', async () => {
  const p = page(['Tester']);
  await p.checkGame();
  assert.deepEqual([p.claims, p.GAME.state, p.said.length], [['Tester'], 'fresh', 1]);
  await p.said[0].run(); await p.checkGame();
  assert.deepEqual([p.claims, p.GAME.state, p.said.length], [['Tester', null], 'pick', 1]);
});

test('with two characters of the class the person chooses', async () => {
  const p = page(['Tester', 'Friend']);
  await p.checkGame();
  assert.deepEqual([p.claims, p.GAME.state], [[], 'pick']);
});
