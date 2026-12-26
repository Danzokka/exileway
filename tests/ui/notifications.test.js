const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const NOTHING = () => {};
const NOON = new Date(2026, 11, 25, 12).getTime();

/* a ilha de verdade, com uma página de mentira e um relógio na mão */
function page(saved = {}) {
  const parts = {}, sent = [], sounds = [], clock = { now: NOON }, events = {}, went = [];
  const part = () => ({ classList: { add: NOTHING, remove: NOTHING, toggle: NOTHING, contains: () => true }, style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener: NOTHING, append: NOTHING, remove: NOTHING, querySelectorAll: () => [] });
  const window = { front: false };
  const document = { querySelector: s => s === '#quote-target' ? null : parts[s] ??= part(), querySelectorAll: () => [], createElement: part, addEventListener: NOTHING, hasFocus: () => window.front };
  const state = { favorites: ['Divine Orb'], ...saved }, MARKET = { data: { at: NOON / 1000, league: 'New', exalted: 300 } };
  const node = { gain: { setValueAtTime: NOTHING, linearRampToValueAtTime: NOTHING, exponentialRampToValueAtTime: NOTHING }, frequency: {}, connect: next => next, start: NOTHING, stop: NOTHING };
  const got = load(['util.js', 'icons.js', 'ui.js', 'notifications.js'], ['ISLAND', 'notify', 'checkTargets', 'setTarget', 'say', 'openLog', 'NOTICE_KINDS'], {
    document, state, MARKET, LOOK: { textSize: 100 }, openPatch: id => went.push(['patch', id]), matchMedia: () => ({ matches: true }), addEventListener: NOTHING, requestAnimationFrame: NOTHING, setTimeout: () => 0,
    Date: class extends Date { constructor(...a) { super(...a.length ? a : [clock.now]); } static now() { return clock.now; } },
    AudioContext: class { constructor() { sounds.push(clock.now); this.currentTime = 0; } createOscillator() { return { ...node }; } createGain() { return { ...node }; } },
    listen: (name, f) => { events[name] = f; }, api: { systemNotice: async (kind, text) => { sent.push(text); } }, save: NOTHING, go: (...to) => went.push(to), D: null,
    marketDay: () => new Date(MARKET.data.at * 1000).toLocaleDateString('sv'), exact: n => String(n), thin: () => false
  });
  const price = divine => { MARKET.byName = new Map([['Divine Orb', { name: 'Divine Orb', divine }]]); got.checkTargets(); };
  return { ...got, parts, sent, sounds, clock, events, went, window, state, MARKET, price };
}
const texts = p => p.ISLAND.log.map(m => m.text);
const list = value => JSON.parse(JSON.stringify(value));

test('five requests in a minute are one notice with the number, and one sound', () => {
  const p = page();
  for (let i = 0; i < 5; i++) { p.events['game-news']({ payload: { offer: 1, trade: 0 } }); p.clock.now += 10e3; }
  assert.deepEqual(list(texts(p)), ['5 pedidos de compra']);
  assert.equal(p.sent.at(-1), '5 pedidos de compra');
  assert.equal(p.sounds.length, 1);
  assert.equal(p.parts['#unseen'].textContent, 5);
  assert.equal(p.parts['#isl'].attrs['aria-label'], 'Avisos, 5 não vistos');
  p.openLog(true);
  assert.equal(p.parts['#unseen'].hidden, true);
  p.clock.now += 60e3; p.notify('offer');
  assert.deepEqual(list(texts(p)), ['Alguém quer comprar um item seu', '5 pedidos de compra']);
});

test('a notice goes to the island or to Windows, never to both', () => {
  const p = page(); p.window.front = true; p.notify('offer');
  assert.deepEqual([p.sent.length, p.sounds.length, p.ISLAND.now.text, p.parts['#unseen'].hidden], [0, 0, 'Alguém quer comprar um item seu', true]);
  const back = page(); back.notify('offer');
  assert.deepEqual([back.sent.length, back.sounds.length, back.ISLAND.now], [1, 1, null]);
});

test('Desfazer is not joined, and what was not seen does not leave the list', () => {
  const p = page(), undo = text => p.say({ text, value: 'Desfazer', run: NOTHING });
  p.notify('offer'); undo('A saiu'); undo('B saiu'); p.notify('offer');
  assert.deepEqual(list(texts(p)), ['2 pedidos de compra', 'B saiu', 'A saiu']);
  for (let i = 0; i < 30; i++) undo(`Item ${i}`);
  assert.equal(p.ISLAND.log.length, 21);
  assert.equal(p.ISLAND.log.at(-1).text, '2 pedidos de compra');
});

test('deaths, purchase requests, new versions, new patches and sold items start on, and silence keeps the list', () => {
  const p = page({ quietUntil: NOON + 1000 });
  assert.deepEqual(Object.keys(p.state.notices).filter(kind => p.state.notices[kind].on), ['death', 'offer', 'version', 'patch', 'sold']);
  p.notify('trade'); assert.equal(p.ISLAND.log.length, 0);
  p.notify('offer'); assert.deepEqual([p.sounds.length, p.ISLAND.log.length], [0, 1]);
  const kept = page({ notices: { offer: { on: false, volume: 10 } } });
  assert.deepEqual(list(kept.state.notices.offer), { on: false, volume: 10 });
});

test('a death is one quiet notice that opens that death', () => {
  const p = page(), die = (at, area) => p.events['game-news']({ payload: { offer: 0, trade: 0, deaths: 1, death: { at, area } } });
  die('2026/12/25 10:00:00', 'Alpha'); die('2026/12/25 10:00:30', 'Beta');
  assert.deepEqual([list(texts(p)), p.sounds.length], [['Você morreu 2 vezes, a última em Beta; veja por quê'], 0]);
  p.events['notice-opened']({ payload: 'death' });
  assert.deepEqual(list(p.went), [['death', '2026%2F12%2F25%2010%3A00%3A30']]);
  const off = page({ notices: { death: { on: false } } });
  off.events['game-news']({ payload: { offer: 0, trade: 0, deaths: 1, death: { area: 'Alpha' } } });
  assert.equal(off.sent.length, 0);
});

test('the click opens the screen of the notice', () => {
  const p = page({ notices: { price: { on: true } } });
  p.notify('price', 1, { name: 'Divine Orb', text: 'x' }); p.events['notice-opened']({ payload: 'price' });
  assert.deepEqual(list(p.went), [['market', 'Divine%20Orb']]);
  assert.equal(p.ISLAND.log[0].run, null);
  p.events['notice-opened']({ payload: 'offer' });
  assert.deepEqual(list(p.went.at(-1)), ['stash']);
});

test('only the first crossing of the day warns, also after the app is opened again', () => {
  const p = page({ notices: { price: { on: true } }, targets: { New: { 'Divine Orb': { price: 300, coin: 'exalted', side: -1 } } } });
  p.price(.9); assert.equal(p.sent.length, 0);
  p.price(1); assert.deepEqual(p.sent, ['Divine Orb no alvo: 300 exalted']);
  p.price(.9); p.price(1.2); assert.equal(p.sent.length, 1);
  const again = page(list(p.state)); again.price(.9); assert.equal(again.sent.length, 0);
  again.MARKET.data.at += 86400; again.price(.9); assert.equal(again.sent.length, 0);
  again.price(1.1); assert.equal(again.sent.length, 1);
  again.MARKET.data.league = 'Other'; again.MARKET.data.at += 86400; again.price(.5); assert.equal(again.sent.length, 1);
  again.MARKET.data.league = 'New'; again.state.favorites = []; again.price(.5); assert.equal(again.sent.length, 1);
});

test('two new patches are one notice, which opens the newest', () => {
  const p = page(); p.notify('patch', 1, { id: '8', text: 'Oito' }); assert.equal(p.sent.at(-1), 'Oito');
  p.notify('patch', 1, { id: '9', text: 'Nove' }); assert.equal(p.sent.at(-1), '2 patches novos'); assert.equal(p.sounds.length, 1);
  p.events['notice-opened']({ payload: 'patch' }); assert.deepEqual(list(p.went), [['patch', '9']]);
  const off = page({ notices: { patch: { on: false } } }); off.notify('patch', 1, { id: '9', text: 'Nove' }); assert.equal(off.sent.length, 0);
});
