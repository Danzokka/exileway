const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, readdirSync, existsSync } = require('node:fs');
const { join } = require('node:path');

const data = JSON.parse(readFileSync(join(__dirname, '../../ui/crafts.json'), 'utf8'));
const { crafts, sources, names, budgets } = data;
const nonEmpty = (object, fields, where) => fields.forEach(f => assert.ok(object[f]?.length, `${where}: ${f}`));
const cited = ({ id, at }, where) => {
  const source = sources[id];
  assert.ok(source, `${where}: ${id}`);
  assert.match(source.checked, /^(captions|frames|read)$/, `${where}: ${id}`);
  if (source.kind === 'video') assert.match(at ?? '', /^\d+:[0-5]\d$/, `${where}: ${id}`);
};

test('every craft has its fields and every step has a source', () => {
  assert.equal(new Set(crafts.map(c => c.id)).size, crafts.length);
  crafts.forEach(c => {
    nonEmpty(c, ['title', 'goal', 'slots', 'materials', 'steps', 'stop', 'risks', 'patch', 'date'], c.id);
    nonEmpty(c.base, ['rarity', 'needs'], c.id);
    assert.ok(budgets[c.budget], c.id);
    c.materials.forEach(m => nonEmpty(m, ['name', 'quantity'], c.id));
    c.steps.forEach((s, i) => {
      nonEmpty(s, ['text', 'expect', 'risk', 'sources'], `${c.id} ${i + 1}`);
      s.sources.forEach(x => cited(x, `${c.id} ${i + 1}`));
    });
  });
  data.rules.forEach(r => { nonEmpty(r, ['text', 'sources'], 'rule'); r.sources.forEach(x => cited(x, r.text)); });
});

test('sources are dated and linked, and confidence counts independent authors', () => {
  Object.entries(sources).forEach(([id, s]) => {
    nonEmpty(s, ['site', 'title', 'author', 'patch'], id);
    assert.match(s.url, /^https:/, id);
    assert.ok(s.date >= data.start && s.date <= data.checked, id);
  });
  crafts.forEach(c => {
    const steps = new Set(c.steps.flatMap(s => s.sources.map(x => x.id)));
    c.confidence.agree.forEach(id => assert.ok(steps.has(id), `${c.id}: ${id}`));
    const authors = new Set(c.confidence.agree.map(id => sources[id].author)).size;
    assert.equal(c.confidence.level, authors > 2 ? 'high' : authors > 1 ? 'medium' : 'low', c.id);
  });
});

test('a profit claim names who said it and what makes it fail', () => {
  crafts.filter(c => c.profit).forEach(c => {
    nonEmpty(c.profit, ['claims', 'fails'], c.id);
    c.profit.claims.forEach(x => { cited({ id: x.source, at: x.at }, c.id); assert.ok(x.cost || x.sale || x.sample, c.id); });
  });
});

const used = [...new Set(crafts.flatMap(c => [...c.base.names, ...c.materials.map(m => m.name), ...c.steps.flatMap(s => s.use)]))];
test('every name is recognized or marked', () => used.forEach(n => assert.match(names[n] ?? '', /^(both|pob|prices|unrecognized)$/, n)));

// vendor/ não vai para o repositório: no CI este teste é pulado
const pob = join(__dirname, '../../vendor/pob/src/Data');
test('names marked as Path of Building exist in it', { skip: !existsSync(pob) }, () => {
  const files = ['CurrencyNames.lua', 'Essence.lua', 'ModRunes.lua', 'LiquidEmotions.lua', ...readdirSync(join(pob, 'Bases')).map(f => `Bases/${f}`)];
  const text = files.map(f => readFileSync(join(pob, f), 'utf8')).join('');
  used.filter(n => /both|pob/.test(names[n])).forEach(n => assert.ok(text.includes(`"${n}"`), n));
});
