const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const NOTHING = () => {};
const page = () => load(['util.js', 'icons.js', 'strings.js', 'ui.js', 'assistant/run.js', 'assistant/cards.js'], ['useLanguage', 'workSummary', 'stepText', 'settle', 'CARDS', 'CARD_OF', 'keptError', 'errorText'], {
  document: { querySelector: () => ({ addEventListener: NOTHING, classList: { contains: () => true } }), querySelectorAll: () => [], addEventListener: NOTHING }, matchMedia: () => ({ matches: true }), addEventListener: NOTHING, D: { gear: {} }, itemPic: () => '', tip: (...parts) => parts.join('|'), ATTR: () => [], ELEMENTS: () => []
});
/* o que sai do computador e volta é JSON */
const stored = value => JSON.parse(JSON.stringify(value));

test('a finished step follows the language, and keeps no item text', () => {
  const p = page(), msg = { parts: [{ kind: 'work', steps: [{ name: 'simulate', state: 'ok', input: { items: [{ slot: 'Boots', text: 'long item' }] } }, { name: 'stash', state: 'on', input: { text: 'Orb' } }, { name: 'rate_items', state: 'ok', input: { items: ['a', 'b'] } }, { name: 'constructor', state: 'ok', input: null }] }] };
  p.settle(msg); const { steps } = stored(msg).parts[0], texts = () => steps.map(s => p.stepText(s)[1]);
  assert.doesNotMatch(JSON.stringify(steps), /long item/); assert.equal(steps[1].state, 'cut');
  assert.deepEqual(texts(), ['Testou outro item em Botas', 'Procurou “Orb” no stash', 'Mediu 2 itens', 'Usou uma ferramenta']);
  p.useLanguage('en'); assert.deepEqual(texts(), ['Tested another item in Boots', 'Looked for “Orb” in the stash', 'Measured 2 items', 'Used a tool']);
  assert.equal(p.workSummary(steps), 'Tested 1 change, read the stash, and 2 more steps');
});

test('a talk saved in Portuguese stays as it was said, and its card still knows the unit', () => {
  const p = page(), old = { name: 'simulate', state: 'ok', doing: 'Testando B no lugar de A', done: 'Testou B no lugar de A' }; p.useLanguage('en');
  assert.equal(p.workSummary([old]), 'Testou B no lugar de A'); assert.equal(p.errorText('O agente parou com erro.'), 'O agente parou com erro.');
  const card = more => p.CARDS.ladder({ slot: 'Helmet', today: 1, steps: [{ mods: ['m'], gain: 3, lost: 0 }], ...more });
  assert.match(card({ unit: 'de vida efetiva' }), /\+3\.0% effective HP/); assert.match(card({ unit: 'DPS' }), /\+3\.0% DPS/);
  const { goal } = stored(p.CARD_OF.best_piece({}, { goal: 'defence', steps: [] })); assert.match(card({ goal }), /\+3\.0% effective HP/); assert.match(card({ goal: 'damage' }), /\+3\.0% DPS/);
});

test('an error is kept by its code', () => {
  const p = page(), kept = stored(p.keptError({ code: 'agent_stopped', params: { reason: 'x' }, message: 'm' }));
  assert.equal(p.errorText(kept), 'O agente parou: x'); p.useLanguage('en'); assert.equal(p.errorText(kept), 'The agent stopped: x');
  assert.equal(p.errorText(stored(p.keptError(new Error('plain')))), 'plain');
});
