const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const NOTHING = () => {};
/* guia inventado, como o motor devolve */
const guide = () => ({
  id: 'mine-1', title: '<b>Ring', goal: 'Dano', slots: [{ slot: 'Ring' }], base: { names: ['Sapphire Ring'], rarity: 'rare', itemLevel: null, needs: 'Qualquer' }, budget: 'unknown', mods: ['+# to Wishes'],
  materials: [{ name: 'Caos Orb', quantity: '1' }], steps: [{ use: ['Caos Orb'], text: 'Use', expect: 'Um mod', risk: 'Tira um mod', quote: 'use it', sources: [{ id: 'mine-1', at: '1:05' }] }], stop: 'Pare', risks: ['Gasto'], date: '',
  source: { title: 'T', author: 'Alguém', url: 'https://video.example/v', date: '', language: 'en', captions: 'auto', duration: 65 }, names: { 'Caos Orb': 'unrecognized', '+# to Wishes': 'unrecognized', 'Sapphire Ring': 'pob' }, unheard: []
});
function page(answers = {}) {
  const calls = [], said = [], parts = {}, kept = {};
  const part = s => parts[s] ??= { classList: { add: NOTHING, remove: NOTHING, contains: () => true }, style: {}, addEventListener: NOTHING, contains: () => false, focus: NOTHING, append: NOTHING, setAttribute: NOTHING, querySelector: part, querySelectorAll: () => [] };
  const api = new Proxy({}, { get: (_, name) => async arg => { calls.push([name, arg]); if (answers[name] instanceof Error) throw answers[name]; return answers[name]; } });
  const got = load(['util.js', 'icons.js', 'strings.js', 'ui.js', 'assistant/run.js', 'assistant/cards.js', 'recipe-follow.js', 'pages/recipes.js', 'my-guides.js'],
    ['MY_GUIDES', 'GUIDE_MAKER', 'CARDS', 'CARD_ACTIONS', 'CARD_OF', 'CHAT', 'mergeGuides', 'dropGuide', 'renameIn', 'usedNames', 'guideProblem', 'approveGuide', 'askForGuide', 'recipesFor', 'makerHtml', 'readCaptions', 'sourceAt', 'readFollow', 'writeFollow'], {
      document: { querySelector: part, querySelectorAll: () => [], addEventListener: NOTHING, createElement: () => ({ ...part('new'), append: NOTHING }) }, matchMedia: () => ({ matches: true }), addEventListener: NOTHING, requestAnimationFrame: NOTHING,
      localStorage: { getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; }, removeItem: k => { delete kept[k]; } },
      TAURI: {}, LOOK: { textSize: 100 }, PAGES: {}, ROUTE: { id: 'stash' }, api, save: NOTHING, paintCards: NOTHING, contextChanged: NOTHING, openChat: async () => {}, showTalk: NOTHING, newTalk: () => ({ msgs: [] }), TALK: {}, ELEMENTS: () => [], ATTR: () => [], draftOf: text => ({ text, chips: [], talk: {} })
    });
  // a base pública já aberta
  return { ...got, calls, said, parts };
}

test('the card says that nothing was saved, and a discarded guide leaves it', () => {
  const p = page(), card = p.CARD_OF.craft_guide({}, guide());
  assert.match(p.CARDS.guide(card), /&lt;b&gt;Ring[\s\S]*Nada foi guardado ainda[\s\S]*2 nomes não reconhecidos[\s\S]*Revisar[\s\S]*Descartar/);
  p.CARD_ACTIONS.discard(card);
  assert.deepEqual([card.guide, card.state, p.calls.length], [undefined, 'dropped', 0]);
  assert.match(p.CARDS.guide(card), /descartado/);
});

test('a corrected name changes in the materials and in the steps', () => {
  const p = page(), g = guide(); p.renameIn(g, 'Caos Orb', 'Chaos Orb');
  assert.deepEqual([...p.usedNames(g)], ['Sapphire Ring', 'Chaos Orb', '+# to Wishes']);
});

test('a refused approval keeps the guide open, and says which part is wrong', async () => {
  const wrong = Object.assign(new Error('x'), { code: 'invalid_argument', params: { name: 'at' } }), p = page({ craftGuides: wrong }), card = { type: 'guide', guide: guide() };
  await p.approveGuide(card);
  assert.equal(card.state, undefined); assert.equal(card.guide.steps.length, 1);
  assert.match(p.parts['#guide-note'].textContent, /termina em 1:05/);
});

test('without captions the screen says what is missing, and a running guide is not disturbed', async () => {
  const p = page({ readCraftVideo: Object.assign(new Error('x'), { code: 'video_no_captions' }) });
  await p.readCaptions({ kind: 'link', url: 'https://video.example/v' });
  assert.equal(p.GUIDE_MAKER.reading, false); assert.match(p.makerHtml(), /Não há legenda, e sem ela o app não monta os passos/);
  p.CHAT.run = { talk: { scope: 'craft_video' } }; p.calls.length = 0;
  await p.readCaptions({ kind: 'link', url: 'https://video.example/v' }); await p.askForGuide();
  assert.deepEqual(p.calls, []);
});

test('the captions preview shows what is sent and only starts on a click', () => {
  const p = page(); p.GUIDE_MAKER.seen = { characters: 1200, source: { ...guide().source, title: '<i>x', captions: 'translated' } };
  assert.match(p.makerHtml(), /&lt;i&gt;x[\s\S]*A tradução costuma trocar[\s\S]*1\.200 letras[\s\S]*Só começa quando você clica[\s\S]*Montar com a minha conta/);
});

test('the minute opens in links with and without a query, and a file has no link', () => {
  const { sourceAt } = page();
  assert.equal(sourceAt({ url: 'https://video.example/1' }, '1:05'), 'https://video.example/1?t=65s');
  assert.equal(sourceAt({ url: '' }, '1:05'), '');
});
