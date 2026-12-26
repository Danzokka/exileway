const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const store = (kept = {}) => ({ kept, getItem: k => kept[k] ?? null, setItem: (k, v) => { kept[k] = `${v}`; }, removeItem: k => { delete kept[k]; }, clear: () => { for (const k in kept) delete kept[k]; } });
const action = stat => ({ apply: {}, effects: [{ stat, from: 1, to: 2 }] });
const DEFENCE = action('TotalEHP'), DAMAGE = action('CombinedDPS');

/* a página inteira resumida: `els` guarda cada elemento pedido */
function first({ local = store(), example = false, actions = [DEFENCE, DAMAGE], used = false, native = async () => {} } = {}) {
  const els = {}, on = new Set(), LAB = { result: null }, ROUTE = { id: '' }, calls = [];
  const el = () => ({ hidden: true, innerHTML: '', classList: { add() {}, remove() {} }, setAttribute() {}, contains: () => false, focus() {}, scrollIntoView() {}, offsetHeight: 1, clientHeight: 2 });
  const app = load(['util.js', 'first-minutes.js'], ['TOUR', 'tourId', 'tourDue', 'startTour', 'endTour', 'syncTour', 'nextTour', 'enterExample', 'leaveExample'], {
    localStorage: local, sessionStorage: store(), IN_EXAMPLE: example, EXAMPLE_KEY: 'exileway-example', LAB, ROUTE, LIVE_ENGINE: {}, requestAnimationFrame: run => run(), state: used ? { labOf: 'x' } : {},
    D: { path: actions.map((_, i) => ({ action: i })), actions, base: { CombinedDPS: 100, TotalEHP: 500 } }, actionOn: i => on.has(i), measureName: () => 'DPS', glyph: () => '', button: (label, { id }) => `[${id}:${label}]`,
    document: { activeElement: null, querySelectorAll: () => [], querySelector: s => /data-a="(\d+)"/.test(s) ? { click: () => on.add(+s.match(/data-a="(\d+)"/)[1]) } : els[s] ??= el() },
    go: id => { ROUTE.id = id; app.syncTour(); }, api: { useExample: async name => { calls.push(name); await native(); } }, complain: e => calls.push(e.message), history: { replaceState() {} }, location: { pathname: '/', reload: () => calls.push('reload') }
  });
  const measured = result => { LAB.result = result; app.syncTour(); };
  return { ...app, els, on, ROUTE, calls, measured, press: () => app.nextTour(ROUTE.id === { limits: 'character', defence: 'character', change: 'lab', result: 'lab' }[app.tourId()] || app.tourId() === 'own') };
}

test('the guide shows by itself only to who came from the welcome screen and never measured a character', () => {
  const fresh = first(); assert.equal(fresh.tourDue(), false);
  fresh.TOUR.welcomed = true; assert.equal(fresh.tourDue(), true);
  const old = first({ used: true }); old.TOUR.welcomed = true; assert.equal(old.tourDue(), false);
});

test('a skipped guide does not come back, and Settings opens it again', () => {
  const local = store(), page = first({ local }); page.TOUR.welcomed = true;
  page.startTour(); assert.equal(page.els['#tour'].hidden, false);
  page.endTour(); assert.equal(page.els['#tour'].hidden, true);
  const next = first({ local }); next.TOUR.welcomed = true; assert.equal(next.tourDue(), false);
  next.startTour(); assert.equal(next.tourId(), 'limits');
});

test('it goes from what holds the character back to a measured number, and to the own character', async () => {
  const page = first({ example: true }); page.startTour();
  assert.deepEqual([...page.TOUR.steps], ['limits', 'change', 'result', 'own']);
  page.press(); assert.deepEqual([page.tourId(), page.ROUTE.id], ['change', 'lab']);
  page.press(); assert.deepEqual([...page.on], [1], 'the change that moves the DPS comes first'); assert.equal(page.tourId(), 'change');
  page.measured({ CombinedDPS: 150, TotalEHP: 500 }); assert.equal(page.tourId(), 'result');
  assert.match(page.els['#tour'].innerHTML, /DPS foi de 100 para 150 \(\+50,0%\)/);
  page.measured(null); assert.equal(page.tourId(), 'change', 'turned off, there is no result to show');
  page.measured({ CombinedDPS: 100, TotalEHP: 600 }); assert.match(page.els['#tour'].innerHTML, /Vida efetiva foi de 500 para 600/);
  page.press(); assert.equal(page.tourId(), 'own');
  page.press(); await new Promise(setImmediate); assert.deepEqual(page.calls, [null, 'reload']);
});

test('no step that does not apply, and another screen offers the way back', () => {
  const page = first({ actions: [] }); page.startTour(); assert.deepEqual([...page.TOUR.steps], ['defence']);
  page.ROUTE.id = 'market'; page.syncTour(); assert.match(page.els['#tour'].innerHTML, /Voltar para Personagem/);
  page.press(); assert.equal(page.ROUTE.id, 'character');
  page.press(); assert.equal(page.TOUR.at, -1);
  const own = first(); own.startTour(); assert.deepEqual([...own.TOUR.steps], ['limits', 'change', 'result']);
});

test('the page only changes sides after the native side did', async () => {
  const page = first(); await page.enterExample(); assert.deepEqual(page.calls, ['Personagem de exemplo', 'reload']);
  const busy = first({ example: true, native: async () => { throw new Error('busy'); } }); await busy.leaveExample();
  assert.deepEqual(busy.calls, [null, 'busy']);
});

test('what is done with the example stays out of the state of the person', () => {
  const local = store({ exileway: '{"favorites":["Mine"]}' }), session = store({ 'exileway-example': '1' });
  const open = scope => load(['util.js', 'app.js', 'stash-file.js'], ['state', 'save'], { window: {}, document: { addEventListener() {} }, localStorage: local, ...scope });
  const example = open({ sessionStorage: session }); assert.equal(example.state.favorites.length, 0);
  example.state.favorites.push('Other'); example.save();
  assert.equal(local.kept.exileway, '{"favorites":["Mine"]}'); assert.match(session.kept.exileway, /Other/);
  assert.deepEqual([...open({ sessionStorage: store() }).state.favorites], ['Mine']);
});
