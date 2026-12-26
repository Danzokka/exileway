const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const today = new Date().toLocaleDateString('sv');
const HOUR = 36e5, DAY = 24 * HOUR;
const told = [], heard = {}, plain = value => JSON.parse(JSON.stringify(value ?? null));
const same = (got, want) => assert.deepEqual(plain(got), want);
const page = load(['util.js', 'pages/ledger.js', 'pages/sales.js', 'shop.js'], ['LEDGER', 'pendingIn', 'earningsIn', 'saleItem', 'coinRate', 'paymentsFor', 'soldEnd', 'changeSale', 'tookOff', 'saleRow', 'openTotal', 'saleWindow', 'SHOP', 'isAccount', 'shopState'], {
  IN_EXAMPLE: false, CHOICES: { settings: { shopWatch: true, shopAccount: 'Example#0000' } }, TAURI: true, D: { char: { league: 'Test' } }, listen: (name, hear) => { heard[name] = hear; }, notify: (...n) => told.push(n), savedOn: at => `dia ${Math.floor(at / DAY)}`, hourOf: at => `${Math.floor(at / HOUR) % 24}h`, ago: () => 'hoje', itemPic: () => '', tag: (_, text) => `[${text}]`, button: (label, { data }) => `<button ${data}>${label}</button>`,
  PAGES: {}, ROUTE: { id: '' }, coinPic: () => '', navIcon: () => '', glyph: () => '', document: { activeElement: null }, marketDay: () => today, say: m => told.push(m), complain: e => told.push(e),
  MARKET: { data: { league: 'Test' }, byName: new Map([['Exalted Orb', { divine: .01 }]]), log: { Test: { 'Exalted Orb': { '2026-01-02': .02 } } } },
  /* o Rust de mentira guarda só as vendas */
  api: { ledger: async change => { if (!change) return page.LEDGER.data; const sales = page.LEDGER.data.sales.filter(s => s.id !== (change.id ?? change.sale.id)); return plain({ ...page.LEDGER.data, sales: change.sale ? [...sales, change.sale] : sales }); } }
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

/* uma venda que o app concluiu entre 10h e 11h do primeiro dia */
const listing = (more = {}) => ({ account: 'example#0000', mark: 'm', seen: 1, missed: null, back: null, ...more });
const guess = (more = {}) => ({ sold: { at: 11 * HOUR, since: 10 * HOUR, price: orbs(5), divine: .05, entry: null, confirmed: false, ...more } });

test('a sale the app concluded says when it left and never becomes a payment that is missing', () => {
  const ask = (after, sales) => {
    page.LEDGER.data = { counts: [], entries: [], sales };
    const counts = [[2, 10], [6, after]].map(([at, n]) => ({ at, tab: 7, league: 'Test', priced: at, items: { 'Exalted Orb': n }, unread: [] }));
    return plain(page.pendingIn(page.earningsIn({ counts, prices: {} }, [0, 99], 'Test'), [paid(4, 5)], [0, 99], 'Test').map(l => l.count));
  };
  // vendido entre as duas contagens, mas o pagamento pode não ter sido recolhido ainda
  same(ask(10, [sale('a', guess())]), []);
  same(ask(15, [sale('a', guess())]), []);
  same(ask(10, [sale('a', { sold: { at: 4, price: orbs(5), entry: null } })]), [-5]);
  assert.equal(page.saleWindow({ since: 10 * HOUR, at: 11 * HOUR }), 'dia 0, entre 10h e 11h');
  assert.equal(page.saleWindow({ since: 10 * HOUR, at: 26 * HOUR }), 'entre dia 0, 10h e dia 1, 2h');
});

test('one click says the player took it off, and Desfazer brings the sale back after another reading', async () => {
  page.LEDGER.data = { counts: [], entries: [], sales: [sale('a', guess(), { shop: listing({ missed: 11 * HOUR }) })] };
  assert.match(page.saleRow(page.LEDGER.data.sales[0]), /data-took="a">Eu tirei</);
  await page.tookOff('a'); const undo = told.at(-1);
  assert.ok(page.LEDGER.data.sales[0].end.withdrawn);
  page.LEDGER.data.sales[0].shop.seen = 99;
  await undo.run(); same(page.LEDGER.data.sales[0].end, guess());
});

test('a sale corrected by the player is hers, and one that waits for an answer says so', () => {
  const s = sale('a', guess({ entry: '?' }), { shop: listing() });
  page.LEDGER.data = { counts: [], entries: [], sales: [s] };
  assert.match(page.saleRow(s), /confira o Livro-caixa/); assert.doesNotMatch(page.saleRow(s), /fora do livro-caixa/);
  const fixed = page.soldEnd(s, orbs(4), '');
  same([fixed.sold.since, fixed.sold.confirmed, fixed.sold.entry], [10 * HOUR, true, null]);
  assert.doesNotMatch(page.saleRow({ ...s, end: fixed }), /data-took/);
});

test('the total uses the price of today and tells what has none', () => {
  same(page.openTotal([sale('a'), sale('b', null, { price: orbs(2, 'Divine Orb') }), sale('c', null, { price: orbs(1, 'Mark of Silas') }), sale('d', null, { league: 'Old' })]), { worth: 2.05, known: 2, unpriced: 1 });
});

test('what the reading did not see is said, and text from outside is escaped', () => {
  const shop = (state, more) => { page.LEDGER.data = { sales: [], entries: [], shop: { account: 'example#0000', league: 'Test', tried: 1, read: null, state, total: 90, seen: 50, unpriced: 0, until: null, ...more } }; return page.shopState(); };
  assert.match(shop('partial'), /50 de 90/); assert.match(shop('partial'), /Nada foi dado como vendido/);
  assert.match(shop('limited', { until: Date.now() + HOUR }), /tenta de novo/);
  for (const state of ['offline', 'refused', 'strange']) assert.match(shop(state), /Ainda não houve uma leitura completa/);
  // de outra conta ou de outra liga, não diz nada sobre esta
  assert.match(shop('complete', { account: 'other#0000' }), /ainda não foi lida/); assert.match(shop('complete', { league: 'Old' }), /ainda não foi lida/);
  shop('complete', { read: 1 }); page.LEDGER.data.sales = [sale('a', null, { shop: listing({ missed: 1 }) })]; assert.match(page.shopState(), /Tudo sumiu/);
  assert.match(page.saleRow(sale('<b>', null, { name: '<img src=x>', shop: listing() })), /&lt;img src=x&gt;/); assert.doesNotMatch(page.saleRow(sale('a', null, { name: '<img src=x>' })), /<img/);
});

test('only a full account name is accepted, and each sale is told once', async () => {
  same(['Example#0000', 'Nome com espaço#12345', 'Example', '#0000', ' #0000', 'A#B#0000', 'Example#12'].map(page.isAccount), [true, true, false, false, false, false, false]);
  await heard['shop-read']({ payload: [{ name: 'Loop', price: orbs(5) }] });
  same(told.at(-1), ['sold', 1, 'Vendido: Loop por 5 Exalted Orb']);
});
