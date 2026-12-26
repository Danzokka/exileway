const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const NOTHING = () => {};

/* the assistant without a screen: each question waits until the test ends its answer */
function assistant() {
  const answers = [], asked = [], api = { ask: (_, text) => { asked.push(text); return new Promise((done, fail) => answers.push({ done, fail })); }, stop: () => answers.at(-1).done() };
  const chat = load(['util.js', 'assistant/threads.js', 'assistant/run.js'], ['CHAT', 'TALK', 'state', 'putAsk', 'sendNow', 'stopAsk', 'dropTalk', 'newTalk', 'talkById'], {
    state: {}, D: null, document: { hasFocus: () => true }, window: {},
    save: NOTHING, drawTalk: NOTHING, paintRun: NOTHING, paintQueue: NOTHING, paintBusy: NOTHING, say: NOTHING, glyph: NOTHING,
    chatOpen: () => true, modelOf: () => '', listen: async () => {}, errorText: e => String(e), stepText: () => [], api
  });
  const talk = id => ({ ...chat.newTalk(), id }), ask = (owner, text) => ({ text, prompt: text, chips: [], talk: owner, agent: 'claude' });
  const settled = () => new Promise(done => setTimeout(done, 5));
  const waiting = () => Array.from(chat.CHAT.queue, a => [a.text, !!a.held]);
  return { ...chat, api, talk, ask, answers, asked, settled, waiting };
}

test('a conversation about patch notes stays without the web, also when it was started before', async () => {
  const a = assistant(), scopes = []; a.api.ask = async (...sent) => { scopes.push(sent.at(-1)); };
  for (const more of [{}, { patch: { unmeasured: true } }, { scope: 'craft_video' }]) { a.putAsk(a.ask({ ...a.talk('1'), ...more }, 'hi')); await a.settled(); }
  assert.deepEqual(scopes, [null, 'patch_notes', 'craft_video']);
});

test('the queue goes on after an answer', async () => {
  const a = assistant(), one = a.talk('1');
  a.putAsk(a.ask(one, 'first')); a.putAsk(a.ask(one, 'second')); await a.settled();
  a.answers[0].done(); await a.settled();
  assert.deepEqual(a.asked, ['first', 'second']);
});

for (const [how, end] of [['an error', a => a.answers[0].fail('broken')], ['a stop', a => a.stopAsk()]]) {
  test(`after ${how} the question waits for the person`, async () => {
    const a = assistant(), one = a.talk('1');
    a.putAsk(a.ask(one, 'first')); a.putAsk(a.ask(one, 'second')); await a.settled();
    end(a); await a.settled();
    assert.deepEqual(a.asked, ['first']);
    assert.deepEqual(a.waiting(), [['second', true]]);
    a.sendNow(a.CHAT.queue[0]); await a.settled();
    assert.deepEqual(a.asked, ['first', 'second']);
    assert.deepEqual(a.waiting(), []);
  });
}

test('the end of another conversation does not send a question that waits', async () => {
  const a = assistant(), one = a.talk('1'), two = a.talk('2');
  a.putAsk(a.ask(one, 'first')); a.putAsk(a.ask(one, 'second')); await a.settled();
  a.answers[0].fail('broken'); await a.settled();
  a.putAsk(a.ask(two, 'other')); await a.settled();
  a.answers[1].done(); await a.settled();
  assert.deepEqual(a.asked, ['first', 'other']);
  assert.deepEqual(a.waiting(), [['second', true]]);
});

test('an error in one conversation does not hold the others', async () => {
  const a = assistant(), one = a.talk('1'), two = a.talk('2');
  a.putAsk(a.ask(one, 'first')); a.putAsk(a.ask(two, 'other')); await a.settled();
  a.answers[0].fail('broken'); await a.settled();
  assert.deepEqual(a.asked, ['first', 'other']);
});

test('sending now replaces the answer and keeps the rest going', async () => {
  const a = assistant(), one = a.talk('1');
  for (const text of ['first', 'second', 'third']) a.putAsk(a.ask(one, text));
  await a.settled(); a.sendNow(a.CHAT.queue[1]); await a.settled();
  assert.deepEqual(a.asked, ['first', 'third']);
  a.answers[1].done(); await a.settled();
  assert.deepEqual(a.asked, ['first', 'third', 'second']);
});

test('undoing the removal of a conversation brings its question back once', async () => {
  const a = assistant(), one = a.talk('1'), two = a.talk('2');
  a.putAsk(a.ask(one, 'first')); await a.settled(); a.answers[0].done(); await a.settled();
  a.putAsk(a.ask(two, 'other')); a.putAsk(a.ask(one, 'second')); await a.settled();
  const bringBack = a.dropTalk('1');
  assert.equal(a.talkById('1'), undefined);
  assert.deepEqual(a.waiting(), []);
  assert.equal(bringBack(), one); bringBack();
  assert.deepEqual(a.waiting(), [['second', true]]);
  assert.equal(a.state.talks.filter(t => t.id === '1').length, 1);
});
