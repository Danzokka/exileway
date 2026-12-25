const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const today = new Date().toLocaleDateString('sv');
const told = [], plain = value => JSON.parse(JSON.stringify(value ?? null));
const same = (got, want) => assert.deepEqual(plain(got), want);
const page = load(['util.js', 'pages/ledger.js', 'pages/sales.js'], ['LEDGER', 'pendingIn', 'earningsIn', 'saleItem', 'coinRate', 'paymentsFor', 'soldEnd', 'changeSale'], {
  PAGES: {}, ROUTE: { id: '' }, coinPic: () => '', navIcon: () => '', glyph: () => '', document: { activeElement: null }, marketDay: () => today, say: m => told.push(m), complain: e => told.push(e),
  MARKET: { data: { league: 'Test' }, byName: new Map([['Exalted Orb', { divine: .01 }]]), log: { Test: { 'Exalted Orb': { '2026-01-02': .02 } } } },
  /* o Rust de mentira guarda só as vendas */
  api: { ledger: async change => { const sales = page.LEDGER.data.sales.filter(s => s.id !== (change.id ?? change.sale.id)); return plain({ ...page.LEDGER.data, sales: change.sale ? [...sales, change.sale] : sales }); } }
});
const orbs = (count, currency = 'Exalted Orb') => ({ count, currency });
const sale = (id, end = null, more = {}) => ({ id, at: 1, league: 'Test', name: 'Loop', base: '', rarity: '', text: '', price: orbs(5), end, ...more });
const paid = (at, count) => ({ id: 'sale-a', at, league: 'Test', item: 'Exalted Orb', count, divine: 1, category: 'sale' });

test('a marked sale leaves the question about the stash, counted before or after the mark', () => {
  const ask = (after, entries) => {
    const counts = [[2, 10], [6, after]].map(([at, n]) => ({ at, tab: 7, league: 'Test', priced: at, items: { 'Exalted Orb': n }, unread: [] }));
    return plain(page.pendingIn(page.earningsIn({ counts, prices: { Test: { 6: { 'Exalted Orb': 1 } } } }, [0, 99], 'Test'), entries, [0, 99], 'Test').map(l => l.count));
  };
  same(ask(15, []), [5]);
  same(ask(15, [paid(4, 5)]), []);
  same(ask(18, [paid(4, 5)]), [3]);
  // o que entrou e já saiu continua perguntado
  same(ask(10, [paid(4, 5)]), [-5]);
  // marcada depois da última contagem: já estava nela, ou ainda não
  same(ask(15, [paid(9, 5)]), []);
  same(ask(10, [paid(9, 5)]), []);
});

test('a copied item or a name is accepted, and the message of a buyer is not', () => {
  same(page.saleItem('Item Class: Rings\nRarity: Rare\nTest Loop\nRuby Ring\n--------\nItem Level: 80'), { name: 'Test Loop', base: 'Ruby Ring', rarity: 'Rare', text: 'Item Class: Rings\nRarity: Rare\nTest Loop\nRuby Ring\n--------\nItem Level: 80' });
  same(['name', 'base'].map(k => page.saleItem('Rarity: Magic\nHeavy Ruby Ring\n--------\nx')[k]), ['Heavy Ruby Ring', '']);
  same(page.saleItem('  Ruby Ring '), { name: 'Ruby Ring', base: '', rarity: '', text: '' });
  for (const text of ['', '@From Someone: Hi, I would like to buy your Ruby Ring', 'one\ntwo', 'Rarity: Rare', 'Rarity: Rare\nA\nB\nRarity: Rare\nC\nD']) same(page.saleItem(text), null);
});

test('the value uses the price of the day of the sale and is never invented', () => {
  const now = Date.now(), old = new Date(2026, 0, 2, 12).getTime();
  same([page.coinRate('Exalted Orb', now, 'Test'), page.coinRate('Exalted Orb', old, 'Test'), page.coinRate('Exalted Orb', now, 'Other'), page.coinRate('Chaos Orb', now, 'Test'), page.coinRate('Divine Orb', old, 'Other')], [.01, .02, null, null, 1]);
  const first = sale('a', { sold: { at: old, price: orbs(5), divine: .5, entry: null } });
  same(page.soldEnd(first, orbs(4), ''), { sold: { at: old, price: orbs(4), divine: .5, entry: null } });
});

test('a payment the ledger already has can take the sale, but not more than it holds', () => {
  const entry = { id: 'x', at: 1, league: 'Test', item: 'Exalted Orb', count: 8, category: 'sale' };
  page.LEDGER.data = { counts: [], entries: [entry, { ...entry, id: 'farm', category: 'farm' }, { ...entry, id: 'sale-b' }, { ...entry, id: 'old', league: 'Old' }], sales: [sale('b', { sold: { at: 1, price: orbs(5), entry: 'x' } })] };
  same([orbs(3), orbs(4), orbs(3, 'Chaos Orb')].map(price => page.paymentsFor(sale('a'), price).map(e => e.id)), [['x'], [], []]);
});

test('undo brings back what was there, and refuses when the sale changed since', async () => {
  page.LEDGER.data = { counts: [], entries: [], sales: [sale('a')] };
  await page.changeSale('a', sale('a', null, { price: orbs(9) }), 'fixed'); const fix = told.at(-1);
  await page.changeSale('a', null, 'gone');
  await told.at(-1).run(); assert.equal(page.LEDGER.data.sales[0].price.count, 9);
  await page.changeSale('a', sale('a', { withdrawn: { at: 2 } }), 'out');
  await fix.run(); assert.match(told.at(-1), /mudou depois/); assert.ok(page.LEDGER.data.sales[0].end);
});
