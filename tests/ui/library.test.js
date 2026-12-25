const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const names = ['guidePage', 'stageChanges'];
const { guidePage, stageChanges } = load(['util.js', 'pages/library.js'], names, {
  PAGES: {}, T: { nodes: {} }, needChoices: null, glyph: id => `<svg data-i="${id}"></svg>`, gemPic: () => '', itemPic: () => '',
  tag: (icon, text) => `<i>${text}</i>`, stageItems: () => [], slotName: slot => slot
});

test('only the known guide sites are opened', () => {
  assert.equal(guidePage(' https://www.mobalytics.gg/poe-2/builds/x ').url, 'https://www.mobalytics.gg/poe-2/builds/x');
  assert.match(guidePage('https://mobalytics.gg/x').how, /\.build/);
  for (const text of ['https://example.com/mobalytics.gg', 'https://mobalytics.gg.example.com/x', 'http://mobalytics.gg/x', 'javascript:run()', 'eNrtPWt']) assert.equal(guidePage(text), null);
});

test('a swapped support shows what left and what entered, as text', () => {
  const none = { gone: [], came: [] }, html = stageChanges({ state: 'kept', passives: none, gems: none, items: none, supports: [{ skill: 'Spark', gone: ['<b>Old</b>'], came: ['New'] }] });
  assert.match(html, /&lt;b&gt;Old&lt;\/b&gt;<\/p><small>em Spark<\/small><\/span><i>saiu/);
  assert.match(html, /New<\/p><small>em Spark<\/small><\/span><i>entrou/);
});
