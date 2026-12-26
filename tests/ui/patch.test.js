const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const NOTHING = () => {};
const RESULT = { changes: { CombinedDPS: { before: 100, after: 120, percent: 20 } }, attributes: {}, required: {} };
const SUGGESTED = { id: 's', name: 'suggest_change', input: { title: 'Trocar', mods: ['x'] } };

function page(lists = {}) {
  const calls = [], part = () => ({ classList: { add: NOTHING, remove: NOTHING, contains: () => true }, style: {}, addEventListener: NOTHING });
  const WISHES = { list: lists.wishes || [], error: '' };
  const got = load(['util.js', 'icons.js', 'ui.js', 'assistant/run.js', 'assistant/cards.js', 'pages/patch.js'], ['PATCH', 'PAGES', 'CARDS', 'CARD_ACTIONS', 'CARD_OF', 'CHAT', 'onAnswer', 'engineNote'], {
    document: { querySelector: part, querySelectorAll: () => [], addEventListener: NOTHING }, matchMedia: () => ({ matches: true }), addEventListener: NOTHING, requestAnimationFrame: NOTHING,
    TAURI: {}, PAGES: {}, D: { plan: { title: 'Guia Antigo' }, gear: {} }, state: { lab: { mods: '', swaps: {} }, items: [] }, WISHES, CHOICES: { settings: {} }, ELEMENTS: () => [], ATTR: () => [], ATTRIBUTE_NAMES: () => ({}), RARITIES: {},
    gemPic: NOTHING, itemPic: NOTHING, slotName: s => s, savedOn: () => 'hoje', paintRun: NOTHING, wishButton: () => '', needWishes: async () => {}, needChoices: async () => {},
    wishById: id => WISHES.list.find(w => w.id === id), dropWish: async id => { calls.push(['drop', id]); WISHES.list = WISHES.list.filter(w => w.id !== id); }, followReference: async id => { calls.push(['follow', id]); }
  });
  return { ...got, calls, WISHES };
}
const card = more => ({ type: 'patch', section: 'items', name: 'Blood Price', meaning: 'Vale menos', passage: 'Blood <b>Price</b> is cheaper.', link: 'https://store.steampowered.com/news/app/1', used_in: [{ kind: 'wish', id: 'w1', name: 'Elmo' }], proposal: null, ...more });

test('the original passage is shown as text, next to the explanation and the link', () => {
  const html = page().CARDS.patch(card());
  assert.match(html, /Vale menos/); assert.match(html, /Blood &lt;b&gt;Price&lt;\/b&gt; is cheaper\./); assert.match(html, /href="https:\/\/store\.steampowered\.com/);
  assert.doesNotMatch(html, /Aprovar/);
});

test('a proposal shows before and after, and only the approval changes something', async () => {
  const p = page({ wishes: [{ id: 'w1', name: 'Elmo' }] }), c = card({ proposal: { kind: 'wish', id: 'w1', name: 'Elmo' } });
  assert.match(p.CARDS.patch(c), /Antes[\s\S]*Elmo nos desejos[\s\S]*Depois[\s\S]*Elmo fora dos desejos[\s\S]*Aprovar[\s\S]*Descartar/);
  p.CARD_ACTIONS.drop(c); assert.deepEqual(p.calls, []); assert.match(p.CARDS.patch(c), /Descartado/);
  p.CARD_ACTIONS.reopen(c); await p.CARD_ACTIONS.approve(c);
  assert.deepEqual(p.calls, [['drop', 'w1']]); assert.match(p.CARDS.patch(c), /Aprovado/);
  p.WISHES.list = [{ id: 'w1', name: 'Elmo' }]; assert.match(p.CARDS.patch(c), /Aprovar/);
});

test('without the patch in the engine no number is shown', () => {
  const answer = unmeasured => {
    const p = page(), msg = { parts: [] }; p.CHAT.run = { talk: { patch: { unmeasured } }, msg };
    p.onAnswer({ payload: { kind: 'tool', value: SUGGESTED } }); p.onAnswer({ payload: { kind: 'tool_end', value: { id: 's', failed: false, result: RESULT } } });
    return p.CARDS.change(msg.parts.find(x => x.kind === 'card'));
  };
  assert.match(answer(false), /120/);
  assert.match(answer(true), /ainda não tem este patch/); assert.doesNotMatch(answer(true), /120|20,0%/);
  const { engineNote } = page();
  assert.match(engineNote({ state: 'behind', engine: '1.0', version: '99.1.0' }), /atrás do patch 99\.1\.0[\s\S]*ainda não dá para medir/);
  assert.match(engineNote({ state: 'ready', engine: '1.0' }), /dá para medir/);
});

test('notes that touch nothing of the player say so, and offer no analysis', () => {
  const p = page(); p.PATCH.view = { at: 1, version: '99.1.0', link: 'https://store.steampowered.com/news/app/1', engine: '1.0', state: 'behind', points: [] };
  const html = p.PAGES.patch.html();
  assert.match(html, /Nada do que é seu aparece nestas notas/); assert.doesNotMatch(html, /Analisar com a minha conta/);
});
