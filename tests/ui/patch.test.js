const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const NOTHING = () => {};
const RESULT = { changes: { CombinedDPS: { before: 100, after: 120, percent: 20 } }, attributes: {}, required: {} };
const SUGGESTED = { id: 's', name: 'suggest_change', input: { title: 'Trocar', mods: ['x'] } };

function page(lists = {}) {
  const calls = [], notices = [], ROUTE = { id: '' }, part = () => ({ classList: { add: NOTHING, remove: NOTHING, contains: () => true }, style: {}, addEventListener: NOTHING });
  const WISHES = { list: lists.wishes || [], error: '' };
  const got = load(['util.js', 'icons.js', 'ui.js', 'assistant/run.js', 'assistant/cards.js', 'pages/patch.js'], ['PATCH', 'PAGES', 'CARDS', 'CARD_ACTIONS', 'CARD_OF', 'CHAT', 'onAnswer', 'engineNote', 'checkPatches', 'openPatch'], {
    document: { querySelector: part, querySelectorAll: () => [], addEventListener: NOTHING }, matchMedia: () => ({ matches: true }), addEventListener: NOTHING, requestAnimationFrame: NOTHING,
    TAURI: {}, PAGES: {}, D: { plan: { title: 'Guia Antigo' }, gear: {} }, state: { lab: { mods: '', swaps: {} }, items: [] }, WISHES, CHOICES: { settings: {} }, ELEMENTS: () => [], ATTR: () => [], ATTRIBUTE_NAMES: () => ({}), RARITIES: {},
    gemPic: NOTHING, itemPic: NOTHING, slotName: s => s, savedOn: () => 'hoje', hourOf: () => '14:00', ROUTE, route: async () => { calls.push(['route']); }, go: to => calls.push(['go', to]), complain: e => { throw e; }, notify: (...notice) => notices.push(notice), api: { patchNotes: async () => lists.board, checkPatches: async asked => { calls.push(['check', asked]); return lists.fresh ?? null; } }, paintRun: NOTHING, wishButton: () => '', needWishes: async () => {}, needChoices: async () => {},
    wishById: id => WISHES.list.find(w => w.id === id), dropWish: async id => { calls.push(['drop', id]); WISHES.list = WISHES.list.filter(w => w.id !== id); }, followReference: async id => { calls.push(['follow', id]); }
  });
  return { ...got, calls, notices, ROUTE, WISHES };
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

const point = kind => ({ section: 'skills', name: 'Spark', used_in: [{ kind, name: 'Teste' }], passages: ['Spark hums.'] });
const patch = (id, points = [], more = {}) => ({ id, title: `99.1.${id} Hotfix`, read: true, at: 1, version: `99.1.${id}`, link: `https://pathofexile2.com/community/post/${id}`, engine: '1.0', state: 'unsure', points, ...more });
const board = (patches, more = {}) => ({ off: false, checked: 1, problem: null, patches, ...more });

test('the list says what is new and what touches the player, and pasting stays folded', () => {
  const p = page(); p.PATCH.board = board([patch('9', [], { read: false }), patch('8', [point('character')]), patch('pasted', [], { title: null, version: null })]);
  const html = p.PAGES.patch.html(), rows = html.split('data-patch=').slice(1);
  assert.match(rows[0], /99\.1\.9 Hotfix[\s\S]*novo[\s\S]*nada seu/); assert.match(rows[1], /1 ponto/); assert.doesNotMatch(rows[1], /novo/); assert.match(rows[2], /Nota colada[\s\S]*colado em/);
  assert.match(html, /aria-expanded="false" aria-controls="patch-paste"[\s\S]*id="patch-paste" hidden/); assert.match(html, /Última busca/);
  p.PATCH.board = board([patch('9', [], { title: '<img src=x>' })]);
  assert.doesNotMatch(p.PAGES.patch.html(), /<img src=x>/);
});

test('each state of the search is said, and turned off offers no search', () => {
  const p = page(), shown = (more, patches = []) => { p.PATCH.board = board(patches, more); return p.PAGES.patch.html(); };
  assert.match(shown({ checked: null }), /ainda não buscou[\s\S]*id="patch-update"/);
  assert.match(shown({ problem: 'offline' }, [patch('1')]), /não respondeu[\s\S]*as que já vieram/);
  assert.match(shown({ problem: 'refused' }), /recusou/); assert.match(shown({ problem: 'changed' }), /mudou/);
  const off = shown({ off: true }); assert.match(off, /está desligada/); assert.doesNotMatch(off, /patch-update/);
});

test('only a patch that is new is announced, oldest first, with what it touches', async () => {
  const patches = [patch('9', [point('character'), point('character')]), patch('8', [point('build')]), patch('7')];
  const p = page({ board: board(patches), fresh: ['9', '8'] }); await p.checkPatches();
  assert.deepEqual(p.notices.map(([kind, n, { id, text }]) => [kind, n, id, text]), [['patch', 1, '8', '99.1.8 Hotfix: 1 ponto toca os seus builds guardados ou desejos'], ['patch', 1, '9', '99.1.9 Hotfix: 2 pontos tocam o seu personagem']]);
  const quiet = page({ board: board(patches), fresh: [] }); await quiet.checkPatches(); assert.deepEqual(quiet.notices, []);
  const early = page({ board: board(patches) }); await early.checkPatches(); assert.deepEqual([early.notices.length, early.PATCH.board], [0, null]);
  p.openPatch('8'); assert.equal(p.PATCH.picked, '8'); assert.deepEqual(p.calls.at(-1), ['go', 'patch']);
});
