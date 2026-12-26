const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const plain = value => JSON.parse(JSON.stringify(value));
const NOTHING = () => {};
/* o app sem janela, com o motor respondendo quando o teste deixa */
function app(files, names, scope = {}) {
  const told = [], waiting = [];
  const page = load(['util.js', 'app.js', ...files], ['state', 'useCharacter', ...names], {
    window: { __TAURI__: { event: {}, core: { invoke: (_, { args: { items } }) => new Promise(done => waiting.push(() => done({ items: items.map((title, index) => ({ index, title })) }))) } } },
    document: { addEventListener: NOTHING, querySelector: () => null, querySelectorAll: () => [] }, localStorage: { getItem: () => null, setItem: NOTHING },
    keepStash: NOTHING, browserCopy: () => '{}', ROUTE: { id: '' }, glyph: () => '', say: msg => told.push(msg), complain: assert.fail, route: NOTHING, coinPic: () => '', artOf: () => 'arte', ...scope
  });
  page.useCharacter({ build: 'A', groups: [] });
  const answer = async done => { while (waiting.length) { waiting.shift()(); await new Promise(next => setTimeout(next)); } return done; };
  return { ...page, told, answer };
}

test('undoing a saved tab keeps what was counted after it', async () => {
  const names = ['TAB', 'saveTab', 'putPile'], p = app(['pages/market.js', 'pages/tab.js'], names, { closeSide: NOTHING, keepCount: async () => null });
  const read = (name, count, renew = false) => { Object.assign(p.TAB, { rows: [{ name, count, names: [name] }], renew }); p.saveTab(); return p.told.at(-1); };
  p.state.stash = { Chaos: 24, Divine: 2 }; p.state.stashAt = 5;
  read('Divine', 50).run(); assert.deepEqual(plain([p.state.stash, p.state.tabs, p.state.stashAt]), [{ Chaos: 24, Divine: 2 }, [], 5]);
  const first = read('Divine', 50); p.putPile('Chaos', 999); p.putPile('Orb', 7); read('Divine', 3);
  assert.equal(p.state.stash.Divine, 53);
  first.run(); assert.deepEqual(plain([p.state.stash, p.state.tabs]), [{ Chaos: 999, Orb: 7, Divine: 5 }, [{ Divine: 3 }]]);
  // a pilha contada de novo depois da aba fica com a contagem mais nova
  const last = read('Gem', 4); p.putPile('Gem', 9); last.run(); assert.equal(p.state.stash.Gem, 9);
});

test('undoing a reading of a tab that was read again changes nothing', () => {
  const p = app(['pages/market.js', 'pages/tab.js'], ['TAB', 'saveTab'], { closeSide: NOTHING, keepCount: async () => null });
  const read = count => { Object.assign(p.TAB, { rows: [{ name: 'Divine', count, names: ['Divine'] }], renew: true }); p.saveTab(); return p.told.at(-1); };
  const first = read(5), second = read(8); first.run();
  assert.deepEqual(plain([p.state.stash, p.state.tabs]), [{ Divine: 8 }, [{ Divine: 8 }]]);
  second.run(); assert.deepEqual(plain(p.state.stash), { Divine: 5 });
});

async function list() {
  const p = app([], ['RATED', 'rateItems', 'dropItem', 'listedItem']); p.state.items = ['a', 'b', 'c'].map(text => ({ text, price: '' }));
  await p.answer(p.rateItems()); return { ...p, shown: () => p.state.items.map(i => i.text).join('') };
}
test('a second click on an item that is leaving drops nothing else, and the screen keeps finding the others', async () => {
  const p = await list(), [a, , c] = p.RATED.items, first = p.dropItem(a), again = p.dropItem(a);
  assert.equal(p.shown(), 'bc'); assert.equal(p.listedItem(c), p.state.items[1]);
  await p.answer(Promise.all([first, again])); assert.equal(p.told.length, 1);
  assert.equal(p.RATED.items.at(-1).id, c.id);
});

test('Desfazer brings back only the item it names', async () => {
  const p = await list(), [a, b] = p.RATED.items;
  await p.answer(p.dropItem(a)); await p.answer(p.dropItem(b)); assert.equal(p.shown(), 'c');
  await p.answer(p.told[0].run()); assert.equal(p.shown(), 'ac');
  await p.answer(p.told[1].run()); assert.equal(p.shown().length, 3);
});

test('steps cut from a guide come back in the order of the video', () => {
  const cuts = [0, 1, 2].map(cut => ({ dataset: { cut } })), told = [];
  const box = { querySelectorAll: s => s === '[data-cut]' ? cuts : [], querySelector: () => null }, part = { focus: NOTHING, setAttribute: NOTHING, classList: { contains: () => false }, dataset: {} };
  const page = load(['util.js', 'my-guides.js'], ['openReview'], {
    document: { querySelector: s => s === '#side' ? box : s === '#guide-ok' ? part : part, querySelectorAll: () => [], addEventListener: NOTHING }, sourceAt: () => '', unknownTag: () => '', CARD_OF: {}, CARDS: {}, CARD_ACTIONS: {}, listen: NOTHING, save: NOTHING, say: msg => told.push(msg),
    glyph: () => '', area: () => '', onArea: NOTHING, button: () => '', tag: () => '', openSide: NOTHING, RECIPE_RARITY: () => ({}), RECIPE_BUDGETS: () => ({})
  });
  const step = text => ({ use: [], text, expect: '', risk: '', quote: '', sources: [{ at: '0:01' }] });
  const guide = { title: '', goal: '', slots: [], base: { names: [], needs: '' }, materials: [], mods: [], risks: [], stop: '', steps: ['A', 'B', 'C'].map(step), names: {}, unheard: [], source: { title: '', author: '', url: '' } }, card = { guide }, order = () => guide.steps.map(s => s.text).join('');
  const cut = i => { cuts[i].onclick(); return told.at(-1); };
  page.openReview(card);
  for (const [i, j, reverse] of [[0, 0], [0, 0, true], [1, 0], [2, 0]]) {
    const undo = [cut(i), cut(j)]; assert.equal(order().length, 1);
    (reverse ? undo.reverse() : undo).forEach(u => u.run()); assert.equal(order(), 'ABC');
  }
});
