const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const readNumber = text => +text || 0;
const page = market => load(['util.js', 'pages/upgrades.js'], ['worthOf', 'budgetInExalted', 'foundMods'], {
  PAGES: {}, coinPic: () => '', glyph: () => '', rateItems: null, MARKET: { data: market }, readNumber, priceOf: item => item.price,
  state: { pieceSet: { budget: '2', coin: 'divine' }, search: { must: [] } }
});
const item = price => ({ price, now: { CombinedDPS: 100, TotalEHP: 100 }, delta: { CombinedDPS: 10, TotalEHP: -5 } });

test('the gain per divine uses the exchange and skips what has no price', () => {
  assert.equal(page({ exalted: 300 }).worthOf(item(150)), 10);
  assert.equal(page({ exalted: 300 }).worthOf(item(0)), 0);
});

test('a budget in divine needs the exchange', () => {
  assert.equal(page({ exalted: 300 }).budgetInExalted(), 600);
  assert.ok(Number.isNaN(page(null).budgetInExalted()));
});

test('boots always offer movement speed as a required mod', () => {
  const found = page(null).foundMods({ slot: 'Boots', best_mods: [{ id: 'a' }] });
  assert.equal(found.at(-1).id, 'explicit.stat_2250533757');
  assert.equal(page(null).foundMods({ slot: 'Gloves', best_mods: [{ id: 'a' }] }).length, 1);
});

test('the budget starts with the coins of the stash until the person types', () => {
  const byName = new Map([['Divine Orb', { divine: 1 }], ['Exalted Orb', { divine: 1 / 300 }]]);
  const start = (pieceSet, stash) => {
    const state = { pieceSet, stash, search: { must: [] } };
    load(['util.js', 'pages/upgrades.js'], ['budgetFromStash'], { PAGES: {}, coinPic: () => '', glyph: () => '', rateItems: null, MARKET: { data: { exalted: 300 }, byName }, state }).budgetFromStash();
    return state.pieceSet.budget;
  };
  const stash = { 'Divine Orb': 2, 'Exalted Orb': 100, 'Rune of Test': 9 };
  assert.equal(start({ budget: '', coin: 'divine' }, stash), '2,3');
  assert.equal(start({ budget: '1', held: true, coin: 'exalted' }, stash), '700');
  assert.equal(start({ budget: '', typed: true, coin: 'divine' }, stash), '');
  assert.equal(start({ budget: '5', coin: 'divine' }, stash), '5');
  assert.equal(start({ budget: '', coin: 'divine' }, {}), '');
});
