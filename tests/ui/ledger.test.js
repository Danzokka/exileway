const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const { earningsIn, pendingIn, totalsIn, ledgerCsv, tabIdOf, balanceByDay } = load(['util.js', 'pages/ledger.js'], ['earningsIn', 'pendingIn', 'totalsIn', 'ledgerCsv', 'tabIdOf', 'balanceByDay'], { PAGES: {} });
const ALL = [0, Infinity], same = (got, want) => assert.deepEqual(JSON.parse(JSON.stringify(got)), want);
const count = (at, tab, items, more = {}) => ({ at, tab, league: 'Test', priced: at, items, unread: [], ...more });
const book = (counts, prices) => ({ counts, prices: { Test: prices }, entries: [] });
const line = (found, item) => found.lines.find(l => l.item === item);

test('what was earned is apart from the change of price', () => {
  const found = earningsIn(book([count(1, 7, { Orb: 10, Rune: 4 }), count(2, 7, { Orb: 13, Rune: 1 })], { 1: { Orb: 1, Rune: 2 }, 2: { Orb: 1.5, Rune: 2 } }), ALL, 'Test');
  same([found.came, found.went, found.moved], [4.5, -6, 5]);
});

test('a tab counted once stays out, and so does what is not in the session or the league', () => {
  const counts = [count(1, 7, { Orb: 1 }), count(5, 7, { Orb: 2 }), count(5, 8, { Orb: 90 }), count(6, 7, { Orb: 50 }, { league: 'Old' }), count(20, 7, { Orb: 70 })];
  const found = earningsIn(book(counts, { 1: { Orb: 1 }, 5: { Orb: 1 } }), [0, 10], 'Test');
  same([found.pairs.length, found.alone.map(c => c.tab), found.came], [1, [8], 1]);
  assert.equal(earningsIn(book([counts[2]], {}), ALL, 'Test').lines.length, 0);
});

test('moving a pile between two counted tabs is not a gain', () => {
  const found = earningsIn(book([count(1, 7, { Orb: 5 }), count(2, 8, {}), count(3, 7, {}), count(4, 8, { Orb: 5 })], { 3: { Orb: 1 }, 4: { Orb: 2 } }), ALL, 'Test');
  same([found.came, found.went, line(found, 'Orb').by], [0, 0, 0]);
});

test('an item without a price is listed and never priced; a reading in doubt is not a loss', () => {
  const found = earningsIn(book([count(1, 7, { Odd: 1, Gem: 3 }), count(2, 7, { Odd: 4 }, { unread: ['Gem'] })], { 1: { Odd: 9, Gem: 1 }, 2: {} }), ALL, 'Test');
  same([found.came, found.went, found.unpriced, found.unmoved, line(found, 'Odd').value], [0, 0, 1, 1, null]);
  same([line(found, 'Gem') ?? null, found.doubt], [null, ['Gem']]);
});

test('what has a category leaves the question, and a later count asks only for the rest', () => {
  const data = book([count(1, 7, { Orb: 0 }), count(2, 7, { Orb: 3 })], { 2: { Orb: 1 } }), entry = by => ({ item: 'Orb', league: 'Test', at: 2, count: by, divine: 1 });
  const ask = entries => pendingIn(earningsIn(data, ALL, 'Test'), entries, ALL, 'Test');
  same(ask([]), [entry(3)]);
  same(ask([entry(3)]), []);
  data.counts.push(count(4, 7, { Orb: 1 })); data.prices.Test[4] = { Orb: 1 };
  same(ask([entry(3)]), [{ ...entry(-2), at: 4 }]);
});

test('totals leave out what has no price', () => {
  const entry = (category, by, divine) => ({ category, count: by, divine });
  const t = totalsIn([entry('farm', 3, 1), entry('purchase', -2, 1), entry('purchase', 1, 1.5), entry('farm', 9, null)]);
  same([t.came, t.went, t.unpriced], [4.5, -2, 1]);
  same(t.by, [{ name: 'Farm', times: 2, came: 3, went: 0 }, { name: 'Compra', times: 2, came: 1.5, went: -2 }]);
});

test('the sheet keeps text as text and numbers as numbers', () => {
  const at = new Date(2026, 11, 25, 9, 5).getTime(), entry = (item, by, divine) => ({ at, league: 'Test', item, count: by, divine, category: 'sale' });
  const lines = ledgerCsv([entry('=1+1', -3, .5), entry('Say "hi"; ok', 1200, null), entry(' @x', 1, 1)]).split('\r\n');
  assert.match(lines[0], /^\ufeffData;Hora;/);
  assert.equal(lines[1], `2026-12-25;09:05:00;"Test";"'=1+1";-3;0,5;-1,5;Venda`);
  assert.equal(lines[2], '2026-12-25;09:05:00;"Test";"Say ""hi""; ok";1200;;;Venda');
  assert.match(lines[3], /"' @x"/);
});

test('a tab is known by what its last count had', () => {
  const counts = [count(1, 7, { Orb: 1 }), count(2, 8, { Rune: 1 }), count(3, 7, { Orb: 2, Rune: 1 })];
  assert.equal(tabIdOf(counts, { Rune: 1, Orb: 2 }), 7);
  assert.equal(tabIdOf(counts, { Orb: 1 }), undefined);
  assert.equal(tabIdOf(counts, undefined), undefined);
});

test('the balance adds up day by day, and what has no price does not count', () => {
  const at = day => new Date(2026, 0, day, 12).getTime(), entry = (day, count, divine) => ({ at: at(day), count, divine });
  same(balanceByDay([entry(3, -1, 2), entry(1, 2, 3), entry(1, 1, 1), entry(4, 5, null)]), [{ day: '01/01', value: 7 }, { day: '03/01', value: 5 }, { day: '04/01', value: 5 }]);
});

test('the same day of two years is two points', () => {
  const at = year => ({ at: +new Date(year, 4, 3), count: 1, divine: 2, category: 'farm' });
  same(balanceByDay([at(2025), at(2026)]), [{ day: '03/05', value: 2 }, { day: '03/05', value: 4 }]);
});
