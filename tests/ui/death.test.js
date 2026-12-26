const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const DAMAGES = () => [['Physical', 'Físico', 'phys'], ['Fire', 'Fogo', 'fire'], ['Chaos', 'Caos', 'chaos']];
const readNumber = t => t ? +String(t).replace(/\./g, '') : 0;
const page = (scope = {}) => load(['util.js', 'pages/death.js'], ['hitArgs', 'hitSteps', 'changesHtml', 'DEATH', 'DEATHS', 'deathState', 'weakHtml', 'deathsMissing', 'keepRecap', 'measureNewest'], { DAMAGES, readNumber, PAGES: {}, state: {}, listen() {}, SESSIONS: { list: [], told: { state: 'on', names: ['Tester'] } }, ...scope });
const death = page();
const plain = value => JSON.parse(JSON.stringify(value));

test('only the damage types with a valid number go to the engine', () => {
  assert.deepEqual(plain(death.hitArgs({ hit: { Fire: '2.300', Chaos: '' }, after: true, active: {} })), { hit: { Fire: 2300 }, after: true, active: {} });
  assert.equal(death.hitArgs({ hit: {}, after: true }), null);
  assert.equal(death.hitArgs({ hit: { Fire: 'abc', Chaos: '10' }, after: true }), null);
});

test('a defence that held nothing still shows, because it explains the death', () => {
  const steps = death.hitSteps({ type: 'Fire', resist: 0, steps: { resistance: 0, armour: 0, reduction: 0, taken: -50 } });
  assert.deepEqual(plain(steps.map(s => [s.id, s.by])), [['resistance', 0], ['armour', 0], ['taken', -50]]);
});

test('without a change that is enough, the screen says how much is missing', () => {
  const html = death.changesHtml({ alive: false, margin: -7908, changes: [{ id: 'life', limit: 250, missing: 7646 }, { id: 'resistance', kind: 'Fire', limit: 65, missing: 1408 }] });
  assert.match(html, /Nenhuma mudança sozinha.*7\.908/s);
  assert.ok(html.indexOf('resistência a fogo') < html.indexOf('vida máxima'));
  assert.match(death.changesHtml({ alive: false, margin: -78, changes: [{ id: 'resistance', kind: 'Fire', limit: 65, amount: 4 }] }), /\+4% de resistência a fogo/);
});

const ELEMENTS = () => DAMAGES().slice(1), found = { hits: { Physical: 1992, Fire: 2200, Chaos: 1900 }, weakest: 'Chaos', resists: { Fire: { now: 75, missing: 0 }, Chaos: { now: 0, missing: 75 } }, chances: { evade: 40, block: 0, deflect: 0, deflected: 0 }, changes: [{ id: 'resistance', kind: 'Chaos', amount: 75, most: 7600 }] };
const newest = { at: 2, id: '2026/12/25 10:00:00', who: 'Tester', name: 'Alpha', level: 80, reached: 90, stayed: 6e4 }, older = { ...newest, at: 1, id: '2026/12/24 10:00:00' };
const shown = (scope = {}) => {
  const calls = [], html = (...parts) => parts.flat().map(p => typeof p === 'object' ? JSON.stringify(p) : p).join(' ');
  const got = page({ ELEMENTS, TAURI: {}, ROUTE: { id: '' }, D: { build: 'Mine', char: { level: 85 }, modified: 1, main: 1 }, labKey: () => 'Mine', save() {}, plainNumber: String, busyMark: '', color: c => c, pct: (a, b) => (a / b - 1) * 100, ago: () => 'hoje', tinted: () => '', glyph: () => '', panel: html, empty: html, ranks: html, tag: (icon, text) => text, button: (label, o) => `${label} ${o.data}`, LOG_READS: () => '', GAME: { state: 'off' }, errorText: e => e.message, document: { querySelector: () => null },
    SESSIONS: { list: [{ deaths: [older, newest] }], told: { state: 'on', names: ['Tester'] } }, api: { deaths: async recap => { calls.push(recap); return { [newest.id]: { measured: { found }, recap: recap?.value } }; }, measureDeath: async () => { calls.push('measure'); } }, ...scope });
  return { ...got, calls };
};

test('the newest death shows the weak point, what raises it and that it is no proof', () => {
  const p = shown(); p.DEATHS.saved = { [newest.id]: { measured: { build: 'Mine', level: 85, modified: 1, found, monster: 333.8 } } };
  const html = p.weakHtml(newest, true);
  for (const text of [/1\.900.*maior golpe de caos/s, /não prova o que matou/, /nível 90, e o save medido é do nível 85/, /dano base de 334.*5,7 vezes/s, /caos em 0% \(faltam 75\)/, /\+75% de resistência a caos/, /de 1\.900 para 7\.600 \(\+300%\)/]) assert.match(html, text);
  p.DEATHS.saved[newest.id].measured.monster = null;
  assert.doesNotMatch(p.weakHtml(newest, true), /monstro comum de nível/);
  assert.match(p.weakHtml(older, false), /sem medida/);
});

test('a death that happened with the app closed is measured once when the screen opens', async () => {
  const p = shown(); assert.match(p.weakHtml(newest, true), /Medindo/);
  await p.measureNewest(); await p.measureNewest();
  assert.deepEqual(plain(p.calls), ['measure', null]);
  assert.ok(p.DEATHS.saved[newest.id].measured);
  const broken = shown({ api: { measureDeath: async () => { throw { message: 'sem build' }; } } });
  await broken.measureNewest(); assert.match(broken.weakHtml(newest, true), /sem build.*Tentar de novo/s);
});

test('a typed hit stays with its death, and comes back even with another character', async () => {
  const state = {}, p = shown({ state }); p.deathState(); state.death.hit = { Fire: '2300' };
  await p.keepRecap({ hit: { Fire: 2300 }, after: true, active: {} }, { alive: false });
  assert.deepEqual([p.calls[0].at, p.calls[0].value.build, p.calls[0].value.level], [newest.id, 'Mine', 85]);
  p.DEATHS.at = older.id; assert.deepEqual([plain(p.deathState().hit), p.DEATH.found], [{}, null]);
  p.DEATHS.at = ''; assert.equal(p.deathState().hit.Fire, '2300'); assert.equal(p.DEATH.found.alive, false);
  const next = shown({ state, labKey: () => 'Other' }); next.DEATHS.saved = p.DEATHS.saved;
  assert.equal(next.deathState().hit.Fire, '2300'); assert.equal(next.DEATH.by.build, 'Mine');
});

test('without the permission the screen offers it', () => {
  const told = state => shown({ SESSIONS: { list: [], told: { state, names: [] } } }).deathsMissing();
  for (const state of ['ask', 'off']) assert.match(told(state), /data-game="allow"/);
});
