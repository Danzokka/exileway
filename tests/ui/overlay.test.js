const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const NOTHING = () => {};
const ITEM = 'Item Class: Boots\nRarity: Rare\nTest\nWrapped Sandals';

/* o campo de pergunta sem tela */
function composer(written = '') {
  const box = { value: written, style: {}, focus: NOTHING }, openButton = { classList: { toggle: NOTHING }, setAttribute: NOTHING };
  const page = load(['util.js', 'assistant/composer.js'], ['DRAFT', 'attachItems'], {
    document: { querySelector: s => ({ '#ask': box, '#chat-open': openButton })[s] || null }, itemPic: () => '',
    running: () => null, CHAT: {}, TALK: {},
    splitItems: text => [text], sendAsk: () => assert.fail('nothing is sent'), putAsk: () => assert.fail('nothing is sent')
  });
  return { ...page, box };
}

test('the item arrives with the question ready and not sent', () => {
  const c = composer();
  assert.equal(c.attachItems(ITEM), true);
  assert.equal(c.box.value, 'Esse item vale a pena para mim?');
  assert.match(c.DRAFT.chips[0].body, /Wrapped Sandals/);
  assert.equal(c.attachItems('some text'), false);
});

test('what the person was writing stays, and the last item with a name wins', () => {
  const c = composer('my question');
  c.attachItems(ITEM); c.attachItems(`${ITEM}\n+90 to maximum Life`);
  assert.equal(c.box.value, 'my question');
  assert.equal(c.DRAFT.chips.length, 1);
  assert.match(c.DRAFT.chips[0].body, /maximum Life/);
});

const RECIPE = { id: 'ring', title: '<b>Ring', stop: 'Pare com dois danos.', steps: [{ use: ['Chaos Orb'], text: 'Troque um mod.', expect: 'Outro mod.', fail: 'Repita.', risk: 'Tira um mod.' }, { use: ['Divine Orb'], text: 'Suba os valores.', expect: 'Valores novos.', risk: 'Pode cair.' }] };
/* o cartão sem janela: os eventos entram à mão */
function overlay(kept = {}) {
  const events = {}, parts = {}, part = s => parts[s] ??= { addEventListener: NOTHING, dataset: { to: 0 } };
  const card = { matches: () => false, querySelector: s => part(s), getBoundingClientRect: () => ({ height: 0 }) };
  const calls = [], answers = {}, invoke = (name, args) => { calls.push([name, args]); return answers[name]; };
  const window = { __TAURI__: { core: { invoke, convertFileSrc: s => s }, event: { listen: (name, f) => { events[name] = f; } } } };
  const { needRecipeCard: reload, useLanguage, repaint } = load(['util.js', 'strings.js', 'icons.js', 'item.js', 'craft-route.js', 'craft-steps.js', 'craft-diff.js', 'recipe-follow.js', 'recipe-card.js', 'overlay.js'], ['needRecipeCard', 'useLanguage', 'repaint'], {
    addEventListener: NOTHING, fetch: async () => ({ json: async () => ({ crafts: [RECIPE] }) }),
    localStorage: { getItem: k => kept[k] ?? null, setItem: (k, v) => { if (kept.full) throw new Error('full'); kept[k] = v; }, removeItem: k => { delete kept[k]; } },
    window, matchMedia: () => ({ matches: true }), getComputedStyle: () => ({ marginTop: '0' }), setTimeout: NOTHING,
    document: { querySelector: s => s === '#card' ? card : part(s) }
  });
  const press = (what, v = '') => card.onclick({ target: { closest: () => ({ dataset: { do: what, v: String(v) } }) } });
  return { card, press, calls, answers, reload, speak: language => { useLanguage(language); repaint(); }, rows: part('#others'), send: (name, payload) => events[name]({ payload }) };
}
const stats = value => Object.fromEntries(['CombinedDPS', 'TotalEHP', 'Life', 'EnergyShield', 'FireResist', 'ColdResist', 'LightningResist', 'ChaosResist'].map(k => [k, value]));
const measured = dps => ({ title: 'Test', slot: 'Boots', dps: 100, now: stats(100), delta: { ...stats(0), CombinedDPS: dps }, missing: {} });

test('the card shows the active character first and the others as they arrive', () => {
  const o = overlay();
  o.send('measurement', { status: 'rated', item: measured(-5), icons: {}, text: 'one', others: ['<b>Ana'] });
  assert.match(o.card.innerHTML, /Pior que a sua/);
  assert.match(o.card.innerHTML, /&lt;b&gt;Ana.*Medindo…/);
  o.send('other', { text: 'older', name: '<b>Ana', item: measured(99) });
  assert.equal(o.rows.innerHTML, undefined);
  o.send('other', { text: 'one', name: '<b>Ana', item: measured(12) });
  assert.match(o.rows.innerHTML, /\+12,0%<\/span> DPS/);
});

test('an open card changes with the language, and a card that was never shown stays empty', () => {
  const o = overlay(); o.speak('en'); assert.equal(o.card.innerHTML, undefined); o.speak('pt');
  o.send('measurement', { status: 'failed', item: null, error: { code: 'no_item' }, icons: {}, text: 'one', others: [] });
  assert.match(o.card.innerHTML, /O jogo não copiou nada/); o.speak('en'); assert.match(o.card.innerHTML, /The game copied nothing/);
});

test('a number half typed on the card keeps its value when the language changes', () => {
  const o = craftCard(NO_PIN); o.press('pad', 'price'); type(o, '2,'); o.speak('en'); type(o, '5'); o.press('done');
  assert.match(o.card.innerHTML, /To buy: 2\.50 div/); assert.match(o.card.innerHTML, /After 5 attempts, buying is cheaper/);
  o.speak('pt'); assert.match(o.card.innerHTML, /Pronto: 2,50 div.*Buscar pronto/s);
});

test('a step says the affix, the amount and the omen in each language', () => {
  const o = overlay(), steps = [step('exalt', 'Exalted Orb', .1, { side: 'Prefix', times: 2, omen: '<i>' }), step('augment', 'Orb', .1, { side: 'Suffix' }), step('rune', 'Rune', .1)];
  o.send('measurement', { status: 'crafted', item: { ...toCraft, routes: [{ ...chaos, steps }] }, icons: {}, text: 'one', pin: NO_PIN });
  assert.match(o.card.innerHTML, /Soma até 2 prefixos, com &lt;i&gt; ativo\..*Põe o segundo mod, um sufixo\..*Entra no soquete livre\./s);
  o.speak('en'); assert.match(o.card.innerHTML, /Adds up to 2 prefixes, with &lt;i&gt; active\..*Adds the second mod, a suffix\..*Goes in the free socket\./s);
});

test('an item that does not fit the active character still shows the others', () => {
  const o = overlay();
  o.send('measurement', { status: 'rated', item: { error: { code: 'does_not_fit' } }, icons: {}, text: 'one', others: ['Ana'] });
  assert.match(o.card.innerHTML, /Não cabe em nenhum espaço.*Ana.*Perguntar/s);
});

test('the card shows the tags of what was measured and nothing to press', () => {
  const o = overlay(), rated = { status: 'rated', item: measured(5), icons: {}, text: 'one', others: [] };
  o.send('measurement', { ...rated, tags: [] });
  const without = o.card.innerHTML;
  o.send('measurement', { ...rated, tags: ['keep', '<b>Ana'] });
  assert.match(o.card.innerHTML, /Etiquetas: Guardar e &lt;b&gt;Ana/);
  assert.equal(o.card.innerHTML.split('<button').length, without.split('<button').length);
  o.send('measurement', { status: 'counted', tags: ['sell'], pile: { stack: { count: 2, piled: true }, quote: { name: 'Divine Orb', divine: 1, trend: [] }, exalted: 300 } });
  assert.match(o.card.innerHTML, /Etiquetas: Vender/);
});

/* craft */
const step = (action, currency, price, more = {}) => ({ action, currency, price, times: 1, aims: [], certain: false, loses: [], ...more });
const chaos = { kind: 'best', steps: [step('chaos', 'Chaos Orb', .5, { loses: [{ line: '<b>+90 to maximum Life', keeps: { dps: 0, ehp: 7 } }] })], cost: { once: 0, attempt: .5, complete: true }, stop: 'hit', lucky: true };
const cheap = { ...chaos, kind: 'cost', steps: [step('chaos', 'Chaos Orb', .1)], cost: { once: 0, attempt: .1, complete: true } };
const toCraft = { title: 'Test Track', base: 'Wrapped Sandals', rarity: 'RARE', level: 80, slot: 'Boots', limit: 3, count: { Prefix: 3, Suffix: 3 }, now: { dps: 0, ehp: 0 }, verdict: 'gamble', prices: { at: 0, exalted: 300, league: 'Test' }, routes: [chaos, cheap] };
const NO_PIN = { pinned: null, match: null, progress: null };
const craftCard = pin => { const o = overlay(); o.send('measurement', { status: 'crafted', item: toCraft, icons: {}, text: 'one', pin }); return o; };
const pinned = { item: { name: 'Test <Track>', base: 'Wrapped Sandals' }, budget: { attempts: 4, price: [1, 'divine'] } };
const type = (o, keys) => [...keys].forEach(k => o.press('key', k));

test('a risky step warns before the currency and says what is lost', () => {
  const { card } = craftCard(NO_PIN);
  assert.match(card.innerHTML, /Antes de usar: pode tirar um mod bom.*&lt;b&gt;\+90 to maximum Life.*Troca um mod ao acaso/s);
  assert.match(card.innerHTML, /Quando parar.*sair um mod bom.*O passo 1 pode tirar um mod bom/s);
  assert.doesNotMatch(card.innerHTML, /<input/);
});

test('the person says the attempts and the price, and the card compares', () => {
  const o = craftCard(NO_PIN);
  o.press('pad', 'attempts'); type(o, '6'); o.press('done');
  assert.match(o.card.innerHTML, /Cada tentativa.*150 ex.*6 tentativas.*3,0 div/s);
  o.press('pad', 'price'); type(o, '2,5'); o.press('done');
  assert.match(o.card.innerHTML, /Depois de 5 tentativas, comprar sai mais barato/);
  assert.match(o.card.innerHTML, /Comprar pronto custa 150 ex a menos/);
  o.press('route', 1);
  assert.match(o.card.innerHTML, /Craftar custa .* a menos, se der certo até aí/);
  // voltar do trade e medir o mesmo item não apaga o que foi digitado
  o.send('measurement', { status: 'crafted', item: toCraft, icons: {}, text: 'one', pin: NO_PIN });
  assert.match(o.card.innerHTML, /Tentativas: 6.*Pronto: 2,50 div/s);
  assert.deepEqual(o.calls.filter(([name]) => name !== 'fit_overlay'), []);
});

test('without the price of a currency crafting is never called cheaper', () => {
  const o = overlay(), route = { ...chaos, cost: { once: 0, attempt: .5, complete: false } };
  o.send('measurement', { status: 'crafted', item: { ...toCraft, routes: [route] }, icons: {}, text: 'one', pin: NO_PIN });
  o.press('pad', 'price'); type(o, '9'); o.press('done');
  assert.match(o.card.innerHTML, /não dá para comparar/);
  assert.doesNotMatch(o.card.innerHTML, /Craftar custa/);
});

test('the pinned route shows its item, asks in doubt and says when the item left', () => {
  const progress = { route: chaos, done: [false], at: 0, left: null, lost: [] };
  assert.match(craftCard({ pinned, match: 'same', progress }).card.innerHTML, /Rota fixada em <b>Test &lt;Track&gt;<\/b>, Wrapped Sandals\. Passo 1 de 1/);
  assert.match(craftCard({ pinned, match: 'maybe', progress: null }).card.innerHTML, /É o mesmo\?.*Não é/s);
  assert.match(craftCard({ pinned, match: 'other', progress: null }).card.innerHTML, /Este não é o item da rota/);
  const left = craftCard({ pinned, match: 'same', progress: { ...progress, left: 'lost', lost: ['+9 to <Mana>'] } }).card.innerHTML;
  assert.match(left, /Saiu da rota.*perdeu “\+9 to &lt;Mana&gt;”.*Fixe outra rota abaixo ou pare aqui.*Fixar rota/s);
  assert.match(craftCard({ error: { code: 'file_invalid', params: { path: 'x' } } }).card.innerHTML, /está com defeito.*Quando parar/s);
});

test('releasing a route can be undone', async () => {
  const o = craftCard({ pinned, match: 'same', progress: { route: chaos, done: [false], at: 0, left: null, lost: [] } });
  o.answers.pinned_route = NO_PIN;
  await o.press('release'); await new Promise(setImmediate);
  assert.match(o.card.innerHTML, /foi solta.*Desfazer/s);
  o.press('undo');
  assert.equal(JSON.stringify(o.calls.filter(([name]) => name === 'pinned_route').map(([, args]) => args.change)), JSON.stringify([{ restore: null }, { restore: pinned }]));
});

/* o que mudou desde a leitura anterior */
const coinOf = (name, divine) => ({ name, count: 1, divine, priced: divine == null ? null : 1 });
const NO_DIFF = { gone: [], came: [], changed: [], fractured: [], rarity: null, sockets: null };
const swapped = { ...NO_DIFF, gone: ['+9 to <Mana>'], came: ['+20% to Fire Resistance'] };
const stepOf = more => ({ at: 7, effect: { dps: 0, ehp: 3, level: [48, 60] }, options: [], used: [], guessed: false, ...more });
const trackOf = (steps, diffs) => ({ ask: [], track: { id: 5, start: {}, steps, diffs }, items: [] });
const withTrack = (track, pin = NO_PIN) => { const o = overlay(); o.send('measurement', { status: 'crafted', item: toCraft, icons: {}, text: 'one', pin, track }); return o; };
const sent = o => JSON.parse(JSON.stringify(o.calls.filter(([name]) => name === 'craft_history').map(([, { change }]) => change)));
const settled = () => new Promise(setImmediate);

test('what left and what came are told in words, with the new level and the effect', () => {
  const { innerHTML } = withTrack(trackOf([stepOf()], [swapped])).card;
  assert.match(innerHTML, /\+3,0%<\/span> vida ef\..*Nível exigido: 48 → 60/s);
  assert.match(innerHTML, /<b>saiu<\/b><span>\+9 to &lt;Mana&gt;.*<b>entrou<\/b><span>\+20% to Fire/s);
  assert.match(innerHTML, /Nenhuma moeda sozinha explica.*Gasto em 1 passo: <b>—<\/b>\. Falta: 1 passo sem moeda informada/s);
});

test('the card asks which currency it was and the total names what has no price', async () => {
  const options = [coinOf('Chaos Orb', .1), coinOf("Test's Orb", null)], o = withTrack(trackOf([stepOf({ options })], [swapped]));
  assert.match(o.card.innerHTML, /Qual moeda você usou\?.*data-do="coin" data-v="Chaos Orb".*data-v="Test&#39;s Orb"/s);
  o.answers.craft_history = trackOf([stepOf({ options, used: [options[0]] }), stepOf({ used: [options[1]], guessed: true })], [swapped, swapped]);
  o.press('coin', "Test's Orb"); await settled();
  assert.deepEqual(sent(o), [{ use: { id: 5, at: 7, coins: [["Test's Orb", 1]] } }]);
  assert.match(o.card.innerHTML, /Orb<\/b>, sem preço\. Pela mudança, só ela explica.*Gasto em 2 passos: <b>30 ex<\/b>\. Falta: Test&#39;s Orb sem preço/s);
});

test('a wrong link is split and can be undone', async () => {
  const o = withTrack(trackOf([stepOf()], [swapped]));
  o.answers.craft_history = trackOf([], []);
  o.press('split'); await settled();
  assert.match(o.card.innerHTML, /agora tem a própria sequência.*Desfazer/s);
  o.press('rejoin'); await settled();
  const [split, undo] = sent(o);
  assert.deepEqual([split, undo.restore.from, undo.restore.track.id], [{ split: { id: 5, at: 7 } }, 7, 5]);
});

test('in doubt the card asks once, even with a pinned route', async () => {
  const like = { name: 'Hale <Sandals>', base: 'Wrapped Sandals', level: '80', rarity: 'magic', mods: ['a'] }, doubt = { ask: [{ id: 5, at: 7, item: like }], track: null, items: [] };
  assert.match(withTrack(doubt).card.innerHTML, /já leu: <b>Hale &lt;Sandals&gt;<\/b>.*É o mesmo\?.*Não é/s);
  const o = withTrack(doubt, { pinned: { ...pinned, item: like }, match: 'maybe', progress: null });
  assert.equal(o.card.innerHTML.split('É o mesmo?').length, 2);
  o.answers.pinned_route = { ...NO_PIN }; o.answers.craft_history = trackOf([stepOf()], [swapped]);
  o.press('same'); await settled();
  assert.deepEqual(sent(o), [{ link: 5 }]);
});

test('the change and the cost of the route take turns, so the steps stay on the card', () => {
  const o = withTrack(trackOf([stepOf()], [swapped]));
  assert.match(o.card.innerHTML, /Desde a leitura anterior.*Quando parar e quanto custa/s);
  assert.doesNotMatch(o.card.innerHTML, /class="cmp"/);
  o.press('fold');
  assert.match(o.card.innerHTML, /O que mudou no item.*class="cmp"/s);
  assert.doesNotMatch(o.card.innerHTML, /Desde a leitura anterior/);
});

/* craft da liga seguido no cartão */
const FOLLOW = 'exileway-recipe';
async function following(kept) { const o = overlay(kept); await settled(); o.send('measurement', { status: 'crafted', item: toCraft, icons: {}, text: 'one', pin: NO_PIN }); return o; }

test('the card shows the step of the followed craft, and only the player moves it', async () => {
  const kept = { [FOLLOW]: '{"id":"ring","at":0}' }, o = await following(kept), html = () => o.card.innerHTML;
  assert.match(html(), /&lt;b&gt;Ring<\/b>, passo 1 de 2.*Chaos Orb.*Troque um mod.*Repita.*Tira um mod.*Pare com dois danos/s);
  assert.match(html(), /Rotas sugeridas pelo app/); assert.doesNotMatch(html(), /class="steps"/);
  o.press('routes'); assert.match(html(), /class="steps"/);
  o.press('recipe', 1); assert.match(html(), /passo 2 de 2.*Divine Orb.*Concluir.*Passo anterior/s);
  o.press('recipe', 2); assert.match(html(), /passos concluídos.*Pare com dois danos/s);
  assert.equal(kept[FOLLOW], '{"id":"ring","at":2}');
  o.press('unfollow'); assert.equal(kept[FOLLOW], undefined); assert.match(html(), /parou de seguir.*Desfazer/s);
  o.press('refollow'); assert.match(html(), /passos concluídos/);
});

test('a step that was not kept is said, and a damaged or unknown craft shows nothing', async () => {
  const kept = { [FOLLOW]: '{"id":"ring","at":0}', full: true }, o = await following(kept);
  o.press('recipe', 1); assert.match(o.card.innerHTML, /Não deu para guardar o passo.*passo 1 de 2/s);
  for (const text of ['{ half', '{"id":"gone","at":0}', '{"id":"ring","at":-1}']) {
    const { card } = await following({ [FOLLOW]: text });
    assert.doesNotMatch(card.innerHTML, /passo \d de|Rotas sugeridas/); assert.match(card.innerHTML, /class="steps"/);
  }
});

test('a guide of the player is followed on the same card, with its unknown names marked', async () => {
  const kept = { [FOLLOW]: '{"id":"mine-1","at":0}' }, o = overlay(kept);
  const mine = { ...RECIPE, id: 'mine-1', title: 'My ring', names: { 'Chaos Orb': 'unrecognized', 'Divine Orb': 'both' } };
  o.answers.craft_guides = [mine]; await o.reload();
  o.send('measurement', { status: 'crafted', item: toCraft, icons: {}, text: 'one', pin: NO_PIN });
  assert.match(o.card.innerHTML, /My ring<\/b>, passo 1 de 2.*Nome não reconhecido: Chaos Orb.*Troque um mod/s);
  o.press('recipe', 1); assert.match(o.card.innerHTML, /passo 2 de 2/); assert.doesNotMatch(o.card.innerHTML, /Nome não reconhecido/);
});
