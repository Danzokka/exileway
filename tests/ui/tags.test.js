const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const plain = value => JSON.parse(JSON.stringify(value));

/* a tela sem janela, com um arquivo de etiquetas de mentira no lugar do Rust */
function tags(like = null) {
  const kept = {}, said = [], sent = [];
  const state = { items: [{ text: 'one' }, { text: 'two' }] }, item = id => ({ id, text: state.items[id].text, title: `Item ${id}`, base: 'Test Base' });
  const itemTags = async (items, change) => {
    if (change) { sent.push(change); const { target, mark } = change, key = target.item?.text ?? `pile ${target.pile}`; if (mark) kept[key] = mark; else delete kept[key]; }
    return { items: items.map(i => ({ mark: kept[i.text] ?? null, like: kept[i.text] ? null : like })), piles: Object.fromEntries(Object.entries(kept).filter(([k]) => k.startsWith('pile ')).map(([k, v]) => [k.slice(5), v])), used: Object.values(kept).flatMap(m => m.tags) };
  };
  const names = ['ITEM_TAGS', 'needItemTags', 'addTag', 'dropTag', 'editMark', 'tagFrom', 'itemTags', 'itemMark', 'itemTarget', 'pileMark', 'pileTarget', 'pileTags', 'byTag', 'filterTag'];
  const page = load(['util.js', 'strings.js', 'icons.js', 'tags.js'], names, {
    document: { addEventListener() {}, querySelector: () => null }, state, RATED: { items: [item(0), item(1)] }, ROUTE: { id: '' }, TAURI: {}, api: { itemTags },
    say: msg => said.push(msg), complain: assert.fail, tag: (_, text) => text, button: (label, { name = '', data = '' } = {}) => `<${label}|${name}|${data}>`
  });
  return { ...page, item, said, sent, kept };
}

test('two quick changes do not erase each other, and Desfazer keeps what came later', async () => {
  const t = tags(), pile = t.pileTarget('Divine Orb');
  await Promise.all([t.addTag(pile, 'keep'), t.addTag(pile, 'Para o monge')]);
  assert.deepEqual(plain(t.pileMark('Divine Orb').tags), ['keep', 'Para o monge']);
  await t.dropTag(pile, 'keep'); await t.addTag(pile, 'sell');
  assert.equal(t.said[0].value, 'Desfazer');
  await t.said[0].run();
  assert.deepEqual(plain(t.pileMark('Divine Orb').tags), ['Para o monge', 'sell', 'keep']);
});

test('an item that changed only gets the question', async () => {
  const t = tags({ name: '<b>Old', tags: ['keep'], note: '' });
  await t.needItemTags();
  assert.match(t.itemTags(t.item(0)), /Parece com <b>&lt;b&gt;Old<\/b>, que tem Guardar\. É o mesmo item\?.*É o mesmo.*Não é/);
  assert.deepEqual([plain(t.itemMark(t.item(0)).tags), t.sent.length], [[], 0]);
  await t.editMark(t.itemTarget(t.item(0)), () => ({ tags: [], note: '' }));
  assert.doesNotMatch(t.itemTags(t.item(0)), /Parece/);
});

test('the filter shows only what has the tag and ends when nothing has it', async () => {
  const t = tags(), first = t.itemTarget(t.item(0)), list = [t.item(0), t.item(1)], shown = () => plain(t.byTag('compare', list, t.itemMark).map(i => i.id));
  await t.addTag(first, 'sell'); t.ITEM_TAGS.filter.compare = 'sell';
  assert.deepEqual(shown(), [0]);
  await t.dropTag(first, 'sell');
  assert.deepEqual(shown(), [0, 1]);
});

test('a typed name finds the tag that already exists, and markup stays text', async () => {
  const t = tags();
  assert.deepEqual([t.tagFrom(' guardar '), t.tagFrom('Do Monge')], ['keep', 'Do Monge']);
  await t.addTag(t.pileTarget('Divine Orb'), '<img src=x>');
  assert.equal(t.tagFrom('<IMG src=x>'), '<img src=x>');
  assert.doesNotMatch(t.pileTags('Divine Orb'), /<img/);
});
