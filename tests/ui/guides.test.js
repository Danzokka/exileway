const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { load } = require('./load.js');

const read = name => JSON.parse(readFileSync(join(__dirname, '../../ui', name), 'utf8'));
const atlas = read('atlas.json'), data = read('recommendations.json');
const { variantRoute, goalName, httpsUrl } = load(['util.js', 'guides.js'], ['variantRoute', 'goalName', 'httpsUrl'], { document: { addEventListener() {} }, button: () => '' });
/* por que uma recomendação não pode sair; a lista vazia diz que pode */
function variantProblems(variant, { sources }, atlas) {
  const { gone, loose, order } = variantRoute(variant, atlas), problems = [];
  if (!variant.version || !variant.checked) problems.push('no game version or date');
  if (!order.length) problems.push('no points');
  if (new Set(order).size !== order.length) problems.push('repeated point');
  gone.forEach(id => problems.push(`missing point ${id}`));
  loose.forEach(id => problems.push(`disconnected point ${id}`));
  variant.stages.forEach(s => {
    if (!s.why) problems.push(`no reason: ${s.title}`);
    if (!s.sources?.length) problems.push(`no source: ${s.title}`);
    s.sources?.forEach(id => { if (sources[id]?.checked !== 'read' || !httpsUrl(sources[id].url)) problems.push(`source not read: ${id}`); });
  });
  return problems;
}
const problems = (variant, tree = atlas) => [...variantProblems(variant, data, tree)];
const changed = change => { const copy = structuredClone(data.variants[0]); change(copy); return problems(copy); };

test('every recommendation that ships is complete', () => {
  assert.equal(new Set(data.variants.map(v => v.id)).size, data.variants.length);
  data.variants.forEach(v => { assert.deepEqual(problems(v), [], v.id); assert.ok(goalName(v.goal), v.id); });
});

test('a date without a time stays on its day, written the way of the language', () => {
  const day = language => load(['util.js', 'guides.js'], ['dayText'], { document: { addEventListener() {} }, button: () => '', navigator: { language } }).dayText('2026-01-05');
  assert.deepEqual([day('pt-BR'), day('en-US')], ['05/01/2026', '01/05/2026']);
});

test('a recommendation with a broken route, source or version is refused', () => {
  assert.deepEqual(changed(v => v.stages[0].nodes.push(1)), ['missing point 1']);
  assert.ok(changed(v => v.stages[0].nodes.shift()).some(p => p.startsWith('disconnected point')));
  assert.ok(changed(v => { v.stages[0].sources = []; }).some(p => p.startsWith('no source')));
  assert.deepEqual(changed(v => { delete v.version; }), ['no game version or date']);
  assert.deepEqual(changed(v => v.stages[0].sources.push('video-fubgun-tree')), ['source not read: video-fubgun-tree']);
});

test('a point that left the game is dropped and reported', () => {
  const variant = data.variants[0], lost = variant.stages.at(-1).nodes.at(-1), route = variantRoute(variant, atlas.filter(n => n.id !== lost));
  assert.deepEqual([...route.gone], [lost]);
  assert.ok(!route.order.includes(lost));
});

test('references point to known sources over https', () => {
  data.references.forEach(r => { assert.ok(goalName(r.goal)); r.sources.forEach(id => assert.match(data.sources[id].url, /^https:/, id)); });
});
