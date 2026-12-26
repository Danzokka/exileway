const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const HOSTILE = `+5 to <b>q</b> & "w" 'z' <img src=x onerror=run()>`;
const SHOWN = '+5 to &lt;b&gt;q&lt;/b&gt; &amp; &quot;w&quot; &#39;z&#39; &lt;img src=x onerror=run()&gt;';

test('a mod with markup is shown as it came', () => {
  const { modRow, runeRow } = load(['util.js', 'item.js'], ['modRow', 'runeRow'], { D: {}, FOUND_ART: {}, ORIGIN_NAMES: () => ({}), glyph: () => '<svg></svg>' });
  assert.ok(modRow({ line: HOSTILE }).includes(`>${SHOWN}</p>`));
  assert.ok(runeRow({ name: HOSTILE, lines: [HOSTILE] }).split(SHOWN).length === 3);
});

test('the answer of the assistant cannot bring markup or an unsafe link', () => {
  const { markdown } = load(['util.js', 'assistant/markdown.js'], ['markdown']);
  const html = markdown(`${HOSTILE}\n\n| a |\n|---|\n| ${HOSTILE} |\n\n[x](javascript:run()) [y](https://example.com)`);
  assert.ok(!/<img|<b>q/.test(html));
  assert.equal(html.match(/href=/g).length, 1);
});

test('only https addresses become links', () => {
  const { httpsUrl } = load(['util.js'], ['httpsUrl']);
  assert.equal(httpsUrl('https://example.com/a'), 'https://example.com/a');
  for (const url of ['http://example.com', 'javascript:run()', 'file:///c', '', null]) assert.equal(httpsUrl(url), '');
});
