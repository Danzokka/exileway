const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const NOON = new Date(2026, 11, 25, 12).getTime() / 1000;
const quote = (name, divine, volume, week = 0) => ({ name, divine, volume, trend: [week], kind: 'Currency', icon: null });
const MARKET = { data: { at: NOON, league: 'New', exalted: 300 }, log: {} };
const state = { favorites: [], stash: {}, convert: {} };
const market = load(['util.js', 'pages/market.js'], ['conversion', 'movers', 'thinTag', 'tracked', 'pastOf'], {
  PAGES: {}, needMarket: null, state, MARKET, glyph: () => '', tag: (icon, text) => text,
  readNumber: text => text === '' ? 0 : Number(text)
});
const plain = html => html.replace(/<[^>]+>/g, '');
const same = (got, want) => assert.deepEqual(JSON.parse(JSON.stringify(got)), want);

test('the converter shows the total, the price of each one and the hour', () => {
  const gem = quote('Uncut Skill Gem (Level 18)', .0006, 1.9), divine = quote('Divine Orb', 1, 5000), text = plain(market.conversion('20', gem, divine));
  assert.match(text, /^0,012 Divine Orb/);
  assert.match(text, /Cada Uncut Skill Gem \(Level 18\) vale 0,0006 Divine Orb/);
  assert.match(text, /às 12:00/);
  assert.match(text, /pouca negociação em Uncut Skill Gem/);
  assert.match(plain(market.conversion('2', divine, gem)), /^3\.333 Uncut/);
  assert.match(plain(market.conversion('dez', gem, divine)), /Digite uma quantidade/);
  assert.match(plain(market.conversion('1', divine, quote('Broken', 0, 9))), /sem preço/);
  assert.ok(!market.conversion('1', quote('<b>q</b>', 1, 9), divine).includes('<b>q'));
});

test('an item with little volume that doubled is not a highlight', () => {
  const { up, down } = market.movers([quote('Rare', 1, 1.9, 100), quote('Solid', 1, 2, 30), quote('Down', 1, 50, -20), quote('Worst', 1, 50, -40), quote('Flat', 1, 50, 0)]);
  same(up.map(q => q.name), ['Solid']);
  same(down.map(q => q.name), ['Worst', 'Down']);
  assert.equal(market.thinTag(quote('Solid', 1, 2)), '');
});

test('the history follows favorites and the stash, and each league has its own', () => {
  same(market.tracked(), []);
  state.favorites = ['Chaos Orb']; state.stash = { 'Chaos Orb': 3, 'Orb of Alchemy': 1 };
  same(market.tracked(), ['Chaos Orb', 'Orb of Alchemy', 'Exalted Orb']);
  MARKET.log = { Old: { 'Chaos Orb': { '2026-08-01': .05 }, 'Exalted Orb': { '2026-08-01': .01 } }, New: { 'Chaos Orb': { '2026-12-25': 2 } } };
  same(market.pastOf('Chaos Orb', 'Old'), { unit: 'exalted', days: [{ day: '01/08/2026', value: 5 }] });
  same(market.pastOf('Chaos Orb', 'New'), { unit: 'divine', days: [{ day: '25/12/2026', value: 2 }] });
});
