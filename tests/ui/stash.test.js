const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const plain = value => JSON.parse(JSON.stringify(value));
const OLD = { stash: { 'Divine Orb': 3 }, tabs: [{ 'Divine Orb': 3 }], stashLog: [{ day: '2026-12-01', worth: 3 }], slim: true };
/* o navegador e o arquivo do Rust, que sobrevivem a cada abertura do app */
function machine(browser, file = null) {
  const disk = { browser: JSON.stringify(browser), file, broken: false, told: [], writes: 0 };
  disk.start = () => load(['util.js', 'app.js', 'stash-file.js'], ['state', 'save', 'loadStash', 'STASH_FILE'], {
    document: { addEventListener() {} }, localStorage: { getItem: () => disk.browser, setItem: (_, text) => { disk.browser = text; } },
    complain: e => disk.told.push(e), errorText: e => e.message,
    window: { __TAURI__: { event: {}, core: { invoke: async (name, { new: next }) => {
      if (disk.broken) throw { message: 'com defeito' };
      if (next) { disk.file = plain(next); disk.writes++; }
      return plain(disk.file || { at: null, piles: {}, tabs: [], log: [] });
    } } } }
  });
  disk.kept = () => JSON.parse(disk.browser);
  return disk;
}

test('what was counted moves once, and the browser forgets it only after that', async () => {
  const disk = machine(OLD), app = disk.start();
  await app.loadStash();
  assert.deepEqual(disk.file, { at: null, piles: OLD.stash, tabs: OLD.tabs, log: OLD.stashLog });
  assert.deepEqual([disk.kept().stash, disk.kept().stashLog, disk.kept().slim], [undefined, undefined, true]);
  const again = disk.start(); await again.loadStash(); await again.STASH_FILE.turn;
  assert.deepEqual([plain(again.state.stash), disk.writes], [OLD.stash, 1]);
});

test('a move that fails keeps the old copy, with what was counted since, and tries again', async () => {
  const disk = machine(OLD); disk.broken = true;
  const app = disk.start(); await app.loadStash();
  assert.equal(disk.told.length, 1);
  app.state.stash['Chaos Orb'] = 5; app.save();
  assert.deepEqual(disk.kept().stash, { 'Divine Orb': 3, 'Chaos Orb': 5 });
  disk.broken = false;
  await disk.start().loadStash();
  assert.deepEqual(disk.file.piles, { 'Divine Orb': 3, 'Chaos Orb': 5 });
  assert.equal(disk.kept().stash, undefined);
});

test('a move cut after the write finishes on the next start', async () => {
  const disk = machine(OLD, { at: null, piles: OLD.stash, tabs: OLD.tabs, log: OLD.stashLog });
  const app = disk.start(); await app.loadStash();
  assert.deepEqual([plain(app.state.stash), disk.file.piles, disk.kept().stash], [OLD.stash, OLD.stash, undefined]);
});

test('without reading the file nothing is written over it', async () => {
  const file = { at: 5, piles: { 'Divine Orb': 9 }, tabs: [], log: [] }, disk = machine({ slim: true }, file); disk.broken = true;
  const app = disk.start(); await app.loadStash();
  assert.equal(app.STASH_FILE.error, 'com defeito');
  disk.broken = false;
  app.state.stash['Chaos Orb'] = 1; app.save();
  assert.deepEqual([disk.writes, disk.file, disk.kept().stash], [0, file, undefined]);
  await app.loadStash();
  assert.deepEqual([plain(app.state.stash), app.state.stashAt, app.STASH_FILE.error], [file.piles, 5, '']);
});

test('changes in a row leave the last one in the file', async () => {
  const disk = machine({}), app = disk.start(); await app.loadStash();
  for (const n of [1, 2, 3]) { app.state.stash.Orb = n; app.save(); }
  await app.STASH_FILE.turn;
  assert.deepEqual([disk.file.piles, disk.writes], [{ Orb: 3 }, 1]);
});

test('an answer says which data it used and when it was counted', () => {
  const { usedData } = load(['util.js', 'assistant/shared-data.js'], ['usedData']);
  const step = (name, state, date) => ({ name, state, date }), msg = { parts: [{ kind: 'text' }, { steps: [step('stash', 'ok', '2026-12-20T12:00Z'), step('character', 'ok'), step('saved_builds', 'no')] }, { steps: [step('stash', 'ok', '2026-12-20T12:00Z'), step('followed_build', 'ok')] }] };
  const used = usedData(msg);
  assert.equal(used.length, 2);
  assert.match(used[0], /^Stash de 20 de dez/);
  assert.equal(used[1], 'Build que você segue');
});
