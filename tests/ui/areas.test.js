const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const { load } = require('./load.js');

const NOTHING = () => {};
const read = path => readFileSync(join(__dirname, '../..', path), 'utf8');
const data = JSON.parse(read('ui/areas.json')), WORLD = 'vendor/pob/src/Data/WorldAreas.lua';
const answer = () => Promise.resolve({ json: async () => data });

test('every entry has a source that was read, a reason to be there and its own id', () => {
  assert.ok(data.version && data.checked);
  assert.equal(new Set(data.entries.map(e => e.id)).size, data.entries.length);
  data.entries.forEach(e => {
    assert.ok(['reward', 'rule'].includes(e.kind) && e.title && e.how && e.areas.length && e.sources.length, e.id);
    assert.equal(e.kind === 'reward', !!e.gives, e.id);
    e.sources.forEach(id => { const s = data.sources[id]; assert.ok(s?.checked === 'read' && s.site && s.title && s.date && s.patch, `${e.id}: ${id}`); assert.match(s.url, /^https:/); });
  });
});

test('every area is one the game writes in the log', { skip: !existsSync(join(__dirname, '../..', WORLD)) && 'no vendored data' }, () => {
  const known = new Set([...read(WORLD).matchAll(/worldAreas\["([^"]+)"\]/g)].map(m => m[1]));
  data.entries.forEach(e => e.areas.forEach(id => assert.ok(known.has(id), `${e.id}: ${id}`)));
});

/* o cartão sem janela, com o arquivo de áreas de verdade */
function overlay() {
  const events = {}, calls = [], part = { addEventListener: NOTHING, dataset: {} };
  const card = { matches: () => false, querySelector: () => part, getBoundingClientRect: () => ({ height: 0 }) }, failure = {};
  const invoke = async (name, args) => { calls.push([name, args]); if (failure[name]) throw failure[name]; };
  load(['util.js', 'strings.js', 'icons.js', 'item.js', 'craft-route.js', 'craft-steps.js', 'craft-diff.js', 'area-guide.js', 'recipe-follow.js', 'recipe-card.js', 'overlay.js'], [], {
    addEventListener: NOTHING,
    window: { __TAURI__: { core: { invoke, convertFileSrc: s => s }, event: { listen: (name, f) => { events[name] = f; } } } }, fetch: answer,
    matchMedia: () => ({ matches: true }), getComputedStyle: () => ({ marginTop: '0' }), setTimeout: NOTHING, document: { querySelector: s => s === '#card' ? card : part }
  });
  const show = (here, done = null) => events.measurement({ payload: { status: 'area', guide: { here, done, build: 'monk', notes: [] } } });
  const press = async v => { card.onclick({ target: { closest: () => ({ dataset: { do: 'area', v } }) } }); await new Promise(setImmediate); };
  return { card, calls, failure, show, press };
}
const at = (id, name) => ({ state: 'on', id, name });

test('the card shows what is left with source and version, and nothing that is done', async () => {
  const o = overlay();
  await o.show(at('G1_2', 'Clearfell'));
  assert.match(o.card.innerHTML, /Beira.*\+10% de resistência a frio.*Fontes: Maxroll/s);
  assert.match(o.card.innerHTML, new RegExp(`Versão ${data.version}`));
  await o.show(at('G1_2', 'Clearfell'), ['beira']);
  assert.doesNotMatch(o.card.innerHTML, /Beira/);
  assert.match(o.card.innerHTML, /já pegou tudo/);
  await o.show(at('MapNew', '<b>New'));
  assert.match(o.card.innerHTML, /Nada anotado sobre &lt;b&gt;New\./);
  await o.show({ state: 'off' });
  assert.match(o.card.innerHTML, /leitura do log está desligada.*Áreas e notas/);
});

test('a reward marked in the card can be undone there, and a failure marks nothing', async () => {
  const o = overlay(), sent = () => o.calls.filter(([name]) => name === 'area_guide').at(-1)[1].change;
  await o.show(at('G1_2', 'Clearfell'));
  await o.press('beira');
  assert.deepEqual({ ...sent() }, { kind: 'mark', build: 'monk', id: 'beira', done: true });
  assert.match(o.card.innerHTML, /Feita\. Desfazer/);
  await o.press('beira');
  assert.equal(sent().done, false);
  o.failure.area_guide = { code: 'file_invalid', params: { path: 'area-guide.json' } };
  await o.press('beira');
  assert.match(o.card.innerHTML, /com defeito.*Já fiz/s);
});

test('areas and notes are found by name, without the log', () => {
  const { GUIDE, AREAS, foundAreas } = load(['util.js', 'strings.js', 'area-guide.js', 'pages/areas.js'], ['GUIDE', 'AREAS', 'foundAreas'], {
    PAGES: {}, addEventListener: NOTHING, plainText: s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(),
    panel: (title, body) => `[${title}]${body}`, empty: title => title, button: (label, { data = '' } = {}) => `<${label} ${data}>`, tag: (_, text) => text
  });
  AREAS.data = data;
  Object.assign(GUIDE, { here: { state: 'off' }, done: ['silverfist'], names: { G2_8: 'Deshar', G2_8a: 'Deshar', G3_3: 'Jungle Ruins', MapX: 'Seepage' }, notes: [{ id: '1', name: 'Seepage', text: 'left side', tablets: ['Breach'] }] });
  assert.equal(foundAreas('deshar').match(/The Final Letter/g).length, 1);
  assert.match(foundAreas('seep'), /Suas notas.*left side.*Nada anotado sobre Seepage\./s);
  assert.match(foundAreas('jungle'), /já pegou tudo/);
  assert.equal(foundAreas('zzz'), 'Nada com esse nome');
});
