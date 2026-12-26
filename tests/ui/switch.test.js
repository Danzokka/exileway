const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const plain = value => JSON.parse(JSON.stringify(value));
const NOTHING = () => {};
const person = (build, main = 1) => ({ build, modified: 1, main, base: {}, actions: [{ apply: { mods: `mod de ${build}` } }], gear: { 'Ring 1': {} }, char: { level: 80 }, groups: [1, 2].map(n => ({ gems: [{ name: `Skill ${n}`, level: 19 }] })) });
/* o app sem janela; cada pedido ao motor espera o teste responder */
function app(files, names) {
  const asked = [], told = [], page = load(['util.js', 'app.js', ...files], ['state', 'useCharacter', 'labKey', ...names], {
    window: { __TAURI__: { event: { listen: NOTHING }, core: { invoke: (name, args) => new Promise((answer, refuse) => asked.push({ name: args?.name || name, args: args?.args || args, answer, refuse })) } } },
    document: { addEventListener: NOTHING, querySelector: () => null, querySelectorAll: () => [] }, localStorage: { getItem: () => null, setItem: NOTHING }, structuredClone,
    keepStash: NOTHING, browserCopy: () => '{}', ROUTE: { id: '' }, SESSIONS: { list: [] }, glyph: () => '', say: msg => told.push(msg), complain: text => told.push({ text }), route: NOTHING, go: NOTHING, paintCards: NOTHING,
    coinPic: () => '', artOf: () => 'arte', LIVE_ENGINE: { collecting: false }, actionText: () => ({ title: '' }), slotName: s => s
  });
  page.useCharacter(person('A'));
  return { ...page, asked, told };
}
const settle = () => new Promise(done => setTimeout(done));
const rating = texts => ({ items: texts.map((title, index) => ({ index, title })) });

test('another main skill measures the copied items again', async () => {
  const p = app([], ['RATED', 'rateItems']); p.state.items = [{ text: 'ring', price: '' }];
  const measure = async () => { const done = p.rateItems(); p.asked.at(-1).answer(rating(['ring'])); await done; };
  await measure(); await p.rateItems(); assert.equal(p.asked.length, 1);
  p.useCharacter(person('A', 2)); assert.equal(p.RATED.items.length, 0);
  await measure(); assert.equal(p.asked.length, 2);
});

test('items measured for the previous character or list are measured again', async () => {
  const p = app([], ['RATED', 'rateItems']); p.state.items = [{ text: 'ring', price: '1' }];
  const done = p.rateItems(); p.useCharacter(person('B')); p.state.items = [{ text: 'boots', price: '7' }];
  p.asked[0].answer(rating(['do A'])); await settle(); assert.equal(p.RATED.items.length, 0);
  p.asked[1].answer(rating(['do B'])); await done;
  assert.deepEqual(plain(p.RATED.items.map(i => [i.title, i.text, i.price])), [['do B', 'boots', '7']]);
});

test('items measured with the previous main skill are measured again', async () => {
  const p = app([], ['RATED', 'rateItems']); p.state.items = [{ text: 'ring', price: '' }];
  const done = p.rateItems(); p.useCharacter(person('A', 2)); p.asked[0].answer(rating(['antes'])); await settle();
  p.asked[1].answer(rating(['agora'])); await done; assert.equal(p.RATED.items[0].title, 'agora');
});

test('a measure of What if on its way is dropped with the character', () => {
  const p = app(['pages/lab.js'], ['LAB']), seq = p.LAB.seq; p.LAB.result = {}; p.LAB.piece = {};
  p.useCharacter(person('B'));
  assert.ok(p.LAB.seq > seq); assert.deepEqual([p.LAB.result, p.LAB.piece], [null, null]);
});

test('Desfazer of a scenario does not put it on another character', () => {
  const p = app(['pages/lab.js'], ['startLab', 'freshLab', 'labChanges']), start = () => { p.state.lab = { ...p.freshLab(), on: [0] }; p.startLab({}); return p.told.at(-1); };
  start().run(); assert.equal(p.labChanges().length, 1);
  const undo = start(); p.useCharacter(person('B')); p.state.lab = p.freshLab(); undo.run();
  assert.equal(p.labChanges().length, 0); assert.match(p.told.at(-1).text, /outro personagem/);
});

test('the search and the set of the previous character leave the screen, answers on their way included', async () => {
  const p = app(['pages/upgrades.js'], ['FOUND', 'PIECE_SET', 'RATED', 'measureSet']);
  p.FOUND.answer = {}; const turn = p.FOUND.turn; p.RATED.items = [{ text: 'ring' }]; p.state.pieceSet.picked = ['ring'];
  const done = p.measureSet(); p.useCharacter(person('B')); p.asked[0].answer({ pieces: [] }); await done;
  assert.deepEqual([p.FOUND.answer, p.FOUND.turn > turn, p.PIECE_SET.answer, p.PIECE_SET.busy], [null, true, null, false]);
});

test('a hit on its way does not hold the next character', async () => {
  const p = app(['pages/death.js'], ['DEATH', 'deathState', 'askDeath']); p.deathState().hit = { Fire: '100' };
  const done = p.askDeath('hit'); assert.equal(p.DEATH.busy, 'hit');
  p.useCharacter(person('B')); assert.equal(p.DEATH.busy, '');
  p.asked[0].answer({}); await done; assert.equal(p.DEATH.found, null);
});

test('the conditions of the new character are measured while the old ones are on their way', async () => {
  const p = app(['pages/fight.js'], ['FIGHT', 'fightState', 'measureConditions', 'conditions', 'ROUTE']); p.ROUTE.id = 'fight';
  const start = () => { p.fightState().options = [{ id: 'x' }]; return p.measureConditions(); };
  const old = start(); p.useCharacter(person('B')); const now = start(), options = [{ id: 'x', gain: 5 }];
  p.asked[0].answer({ options }); await old; assert.ok(p.FIGHT.measuring);
  p.asked[1].answer({ options }); await now; assert.deepEqual([p.conditions()[0].gain, p.FIGHT.measuring], [5, null]);
});

test('an error of the previous build switch does not stop the one on screen', async () => {
  const p = app(['pages/respec.js'], ['RESPEC', 'measureRespec', 'ROUTE']); p.ROUTE.id = 'respec';
  const plan = () => Object.assign(p.RESPEC, { plan: { steps: [{ tree: 1 }] }, now: [] });
  plan(); const done = p.measureRespec(); plan(); p.asked[0].refuse({ message: 'do A' }); await settle();
  for (const i of [1, 2]) { p.asked[i].answer([{ CombinedDPS: 1 }]); await settle(); }
  await done;
  assert.deepEqual([p.RESPEC.failed, p.RESPEC.held, p.RESPEC.now.length], [null, false, 2]);
});

test('the question keeps the copied item and drops what the other build wore', () => {
  const p = app(['assistant/composer.js'], ['DRAFT']), chips = () => p.DRAFT.chips.map(c => c.kind);
  p.DRAFT.chips = [{ kind: 'gear' }, { kind: 'item' }];
  p.useCharacter(person('A', 2)); assert.equal(chips().length, 2);
  p.useCharacter(person('B')); assert.deepEqual([...chips()], ['item']);
});

test('a full storage says so once, and again only after it worked', () => {
  let full = true; const told = [];
  const { save } = load(['util.js', 'app.js'], ['save'], { window: {}, document: {}, localStorage: { getItem: () => null, setItem() { if (full) throw new Error('quota'); } }, keepStash: NOTHING, browserCopy: () => '', glyph: () => '', say: msg => told.push(msg.text) });
  save(); save(); assert.equal(told.length, 1); assert.match(told[0], /Apague conversas antigas/);
  full = false; save(); full = true; save(); assert.equal(told.length, 2);
});
