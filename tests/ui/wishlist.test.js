const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const plain = value => JSON.parse(JSON.stringify(value));
const DAY = 864e5, BASE = { CombinedDPS: 1000, TotalEHP: 5000, SpiritUnreserved: 0, Str: 50, ReqStr: 40 };
const text = by => `ring ${by}`, ring = by => ({ origin: 'compare', name: `Ring ${by}`, thing: { item: { text: text(by), base: '' } } });
const swap = (from, to) => ({ origin: 'queue', name: to, thing: { change: { swap: [from, to] } } });

/* o Rust e o motor de mentira: cada anel soma o dano do texto, só o do espaço em que está, e o Clarity soma 70 */
function wishlist(stored = {}) {
  const jobs = [], told = [], visited = [], disk = { wishes: [], broken: false };
  const fit = (slot, dps) => ({ slot, now: BASE, delta: { CombinedDPS: dps, TotalEHP: 0, SpiritUnreserved: 0 }, missing: {} });
  const commands = {
    wishlist({ change }) {
      if (disk.broken) throw { message: 'com defeito' };
      let kept = null;
      if (change?.kind === 'drop') disk.wishes = disk.wishes.filter(w => w.id !== change.id);
      if (change?.kind === 'put') {
        const same = disk.wishes.find(w => w.id !== change.wish.id && JSON.stringify(w.thing) === JSON.stringify(change.wish.thing));
        kept = same?.id ?? change.wish.id; if (!same) disk.wishes = [...disk.wishes.filter(w => w.id !== kept), change.wish];
      }
      return { wishes: disk.wishes, kept };
    },
    tool: ({ args }) => ({ items: args.items.map((t, index) => t.startsWith('ring') ? { index, title: t, base: 'Ring', rarity: 'RARE', ...fit('Ring 1', +t.split(' ')[1]), others: [fit('Ring 2', 1)] } : { index, error: { message: 'não cabe' } }) }),
    calc({ jobs: list }) { jobs.push(...list); return list.map(({ items = {}, skill = '' }) => ({ ...BASE, CombinedDPS: 1000 + Object.values(items).reduce((n, t) => n + +t.split(' ')[1], 0) + (skill.includes('Clarity') ? 70 : 0) })); }
  };
  const names = ['WISHES', 'state', 'MARKET', 'needWishes', 'needWishGains', 'saveWish', 'editWish', 'dropWish', 'paidWishes', 'paidText', 'wishCost', 'suggestedWish', 'wishRow', 'wishProblem', 'useLanguage', 'setD: next => { D = next; }'];
  const page = load(['util.js', 'strings.js', 'icons.js', 'item.js', 'app.js', 'pages/wishlist.js'], names, {
    window: { __TAURI__: { event: {}, core: { invoke: async (name, args) => plain(await commands[name](args) ?? null) } } },
    document: { addEventListener() {}, querySelector: () => ({ classList: { contains: () => true } }) }, localStorage: { getItem: () => JSON.stringify(stored), setItem() {} },
    STASH_FILE: { error: '' }, keepStash() {}, browserCopy: () => '{}', stashWorth: () => 5, savedOn: ms => `dia ${Math.floor(ms / DAY)}`, ROUTE: { id: '' }, CHAT_COVERS: { matches: false },
    tag: (_, label) => `[${label}]`, gainCell: (stat, by) => `{${stat} ${by}}`, gainText: String, itemPic: () => '', swapPic: () => '', gemPic: () => '',
    say: msg => told.push(msg), complain: e => told.push(e), go: (...to) => visited.push(to.join('/'))
  });
  const character = (change = {}) => page.setD({ build: 'Ana', modified: Date.now() - 1000, main: 1, base: BASE, char: { level: 90 }, art: {}, gear: {}, tree: { mine: [] }, groups: [{ gems: ['Spark', 'Heft'].map(name => ({ name, level: 19, quality: 0 })) }], ...change });
  character();
  /* os identificadores saem da hora, então cada desejo espera o relógio andar */
  const add = async draft => { await new Promise(done => setTimeout(done, 2)); await page.saveWish(draft); return page.WISHES.list.at(-1); };
  const gains = async () => { await page.needWishes(); await page.needWishGains(); return Object.fromEntries(page.WISHES.list.map(w => { const live = page.WISHES.now.get(w.id); return [w.name, live && (live.error ? page.wishProblem(live.error) : Math.round(live.dps * 10) / 10)]; })); };
  return { ...page, character, add, gains, jobs, told, visited, disk };
}

test('a wish is saved with its gain, and a repeated one opens the one that exists', async () => {
  const w = wishlist(), first = await w.add(ring(30));
  assert.deepEqual([Math.round(first.gain.dps), first.build, first.skill, first.thing.item.base], [3, 'Ana', 'Spark', 'Ring']);
  await w.add(ring(30));
  assert.deepEqual([w.disk.wishes.length, w.visited], [1, [`wishlist/${first.id}`]]);
  await w.add({ origin: 'assistant', thing: { item: { text: 'a password', base: '' } } });
  assert.equal(w.disk.wishes.length, 1);
  assert.equal(w.told.at(-1).message, 'não cabe');
});

test('what was bought goes under the others, in the free place, until the character is saved again', async () => {
  const w = wishlist(), bought = await w.add(ring(100)); await w.add(ring(30)); await w.add(swap('Heft', 'Clarity'));
  assert.deepEqual(await w.gains(), { 'Ring 100': 10, 'Ring 30': 3, Clarity: 7 });
  await w.editWish(bought.id, { bought: { at: Date.now(), build: 'Ana' } });
  const after = await w.gains();
  // 30 sobre 1100, com o comprado no outro dedo
  assert.deepEqual([after['Ring 100'], after['Ring 30'], after.Clarity], [undefined, 2.7, 6.4]);
  w.character({ modified: Date.now() + 1000 });
  assert.equal((await w.gains())['Ring 30'], 3);
});

test('another character or main skill is measured again, and what does not fit says so', async () => {
  const w = wishlist(), saved = await w.add(swap('Heft', 'Clarity')); await w.gains();
  w.character({ build: 'Bia', groups: [{ gems: [{ name: 'Bow Shot', level: 1, quality: 0 }] }] });
  assert.deepEqual(await w.gains(), { Clarity: 'Heft não está na skill principal' });
  assert.match(w.wishRow(saved, [], 1), /guardado com Ana.*Medido com Ana, Spark, em dia \d+: DPS 7/s);
  w.character({ groups: [{ gems: ['Spark', 'Clarity'].map(name => ({ name, level: 1, quality: 0 })) }] });
  assert.deepEqual(await w.gains(), { Clarity: 'Clarity já está na skill principal' });
  // o motivo já medido muda com o idioma, sem medir de novo
  w.useLanguage('en'); assert.match(w.wishRow(saved, [], 1), /Clarity is already in the main skill/);
});

test('only a known price gets the warning, which says how old the count is', async () => {
  const w = wishlist({ stash: { 'Divine Orb': 5 }, stashAt: Date.now() }), one = await w.add(ring(30)), gem = await w.add(swap('Heft', 'Clarity'));
  const paid = () => plain(w.paidWishes().map(x => x.name));
  Object.assign(w.MARKET, { data: { exalted: 100 }, byName: new Map() });
  assert.deepEqual(paid(), []);
  w.MARKET.byName.set('Clarity', { name: 'Clarity', divine: 4 }).set('Ring 30', { divine: 1 });
  assert.deepEqual(paid(), ['Clarity']);
  await w.editWish(gem.id, { price: 600 }); await w.editWish(one.id, { price: 500 });
  assert.deepEqual(paid(), ['Ring 30']);
  assert.equal(w.paidText(), 'dá para comprar com o stash');
  w.state.stashAt = Date.now() - 2 * DAY;
  assert.match(w.paidText(), /contagem de dia \d+$/);
  w.state.stashAt = null;
  assert.match(w.paidText(), /a contagem não tem data$/);
});

test('quick edits do not erase each other, and Desfazer brings the last version back', async () => {
  const w = wishlist(), { id } = await w.add(ring(30));
  await Promise.all([w.editWish(id, { price: 2 }), w.editWish(id, { reason: '<b>resist' })]);
  await w.dropWish(id);
  assert.equal(w.disk.wishes.length, 0);
  await w.told.at(-1).run();
  assert.deepEqual([w.disk.wishes[0].price, w.disk.wishes[0].reason], [2, '<b>resist']);
  assert.doesNotMatch(w.wishRow(w.WISHES.list[0], [], 1), /<b>resist/);
  w.disk.broken = true;
  assert.equal(await w.editWish(id, { price: 9 }), false);
  assert.equal(w.WISHES.list[0].price, 2);
});

test('a suggestion of one item is that item, and the others are changes', () => {
  const { suggestedWish } = wishlist(), item = { slot: 'Ring 1', text: 'ring 5' };
  assert.deepEqual(plain(suggestedWish({ title: 'Anel', input: { items: [item] } }).thing), { item: { text: 'ring 5', base: '' } });
  assert.deepEqual(plain(suggestedWish({ title: 'Os dois', input: { items: [item], swap_support: { from: 'Heft', to: 'Clarity' }, mods: ['a', 'b'] } }).thing), { change: { swap: ['Heft', 'Clarity'], mods: 'a\nb', items: { 'Ring 1': 'ring 5' } } });
});

test('a second wish is saved while the first is still being measured, and a repeated click is not', async () => {
  const w = wishlist(), first = ring(30);
  w.WISHES.turn = new Promise(done => setTimeout(done, 30));
  const saved = [w.saveWish(first), w.saveWish(first)]; saved.push(w.add(ring(40))); await Promise.all(saved);
  assert.deepEqual([w.disk.wishes.map(x => x.name), w.visited], [['Ring 30', 'Ring 40'], []]);
});
