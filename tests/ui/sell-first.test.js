const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const { sellFirst, wishedPiles, thinTag } = load(['util.js', 'pages/market.js', 'sell-first.js'], ['sellFirst', 'wishedPiles', 'thinTag'], { PAGES: {}, needMarket: null, state: {}, MARKET: {}, tag: (icon, text) => text });
const pile = (name, count, divine, volume, week = 0) => ({ name, count, q: divine == null ? undefined : { name, divine, volume, trend: [week], kind: 'Runes' } });
const stage = (more = {}) => ({ skills: [], slots: [], ...more });
const same = (got, want) => assert.deepEqual(JSON.parse(JSON.stringify(got)), want);
const names = list => list.map(p => p.name);

test('falling piles come first, then the ones in demand, and each says why', () => {
  const { rows } = sellFirst([pile('Steady', 10, 2, 500), pile('Drop small', 1, 1, 90, -10), pile('Drop big', 5, 1, 90, -22), pile('Rise', 1, 30, 400, 12)]);
  same(names(rows), ['Drop big', 'Drop small', 'Rise', 'Steady']);
  assert.equal(rows[0].why, 'Caiu 22% em 7 dias, com 90 div negociados no dia.');
  assert.match(rows[2].why, /^Subiu 12%/);
  assert.match(rows[3].why, /^Preço estável/);
});

test('an expensive pile that barely trades goes down with the reason', () => {
  const { rows } = sellFirst([pile('Dear', 1, 90, 1.9, -40), pile('Too many', 50, 1, 20), pile('Cheap', 1, .1, 300)]);
  same(names(rows), ['Cheap', 'Dear', 'Too many']);
  assert.match(rows[1].why, /Quase não é negociado: 1,9 div no dia/);
  assert.equal(thinTag(rows[1].q), 'pouca negociação');
  assert.match(rows[2].why, /vale mais do que tudo o que foi negociado no dia, 20 div/);
});

test('what the person keeps, wants or prices with stays out, with the reason', () => {
  const wished = wishedPiles([{ thing: { change: { swap: ['Old', 'New support'] } } }, { thing: { named: { name: 'Bought' } }, bought: { at: 1 } }, { thing: { item: { text: '' } } }]);
  const { rows, out } = sellFirst([pile('Kept', 3, 1, 90), pile('New support', 1, 5, 90), pile('Bought', 1, 5, 90), pile('Divine Orb', 9, 1, 9000)], { wished, kept: name => name === 'Kept' });
  same(names(rows), ['Bought']);
  same(out.map(p => [p.name, p.held, p.why]), [['Kept', 3, 'keep'], ['New support', 1, 'wish'], ['Divine Orb', 9, 'coin']]);
});

test('only what the followed build does not need is for sale, counted in its hungriest stage', () => {
  const stages = [stage({ runes: ['Iron Rune'] }), stage({ runes: ['Iron Rune', 'Iron Rune'], skills: [{ name: 'Spark', supports: ['Lineage'] }] })];
  const { rows, out } = sellFirst([pile('Iron Rune', 5, 2, 90), pile('Lineage', 1, 5, 90)], { stages });
  same(rows.map(p => [p.name, p.sell, p.worth]), [['Iron Rune', 3, 6]]);
  assert.match(rows[0].why, /O build pede 2\.$/);
  same(out.map(p => [p.name, p.held, p.need]), [['Iron Rune', 2, 2], ['Lineage', 1, 1]]);
});

test('a rune the guide only mentions stays out whole, and a longer name does not count as it', () => {
  const stages = [stage({ slots: [{ additional_text: 'Plain Cap\nSocket a Greater Iron Rune here' }] })], market = ['Iron Rune', 'Greater Iron Rune'];
  const { rows, out } = sellFirst([pile('Iron Rune', 5, 2, 90), pile('Greater Iron Rune', 5, 2, 90)], { stages, names: market });
  same(names(rows), ['Iron Rune']);
  same(out.map(p => [p.name, p.held, p.need, p.why]), [['Greater Iron Rune', 5, null, 'cited']]);
});

test('a pile without a price is apart and never worth zero', () => {
  const { rows, unpriced } = sellFirst([pile('Unknown', 4), pile('Zero', 2, 0, 90), pile('Known', 1, 1, 90)]);
  same([names(rows), names(unpriced)], [['Known'], ['Unknown', 'Zero']]);
});
