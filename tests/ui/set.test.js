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
