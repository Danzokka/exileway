const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const read = name => readFileSync(join(__dirname, '../../ui', name), 'utf8');
const data = JSON.parse(read('crafts.json')), scope = vm.createContext({ PAGES: {}, addEventListener: () => {} });
vm.runInContext(`${read('pages/recipes.js')};Object.assign(globalThis,{RECIPE_GROUPS,RECIPE_BUDGETS,RECIPE_RARITY,recipesFor,recipeAuthors,sourceAt,slotGroup})`, scope);

test('every craft falls in a group, and each group has one', () => {
  const found = new Set(data.crafts.flatMap(c => c.slots.map(s => scope.slotGroup(s.slot))));
  assert.deepEqual([...found, 'all'].sort(), Object.keys(scope.RECIPE_GROUPS).sort());
  assert.equal(scope.slotGroup('Body Armour (evasion)'), 'armour');
  assert.equal(scope.slotGroup('Two-Handed Mace'), 'weapon');
});

test('every budget and rarity has a text', () => data.crafts.forEach(c => {
  assert.ok(scope.RECIPE_BUDGETS[c.budget], c.id); assert.ok(scope.RECIPE_RARITY[c.base.rarity], `${c.id}: ${c.base.rarity}`);
}));

test('filters keep what was asked, best supported first', () => {
  const rings = scope.recipesFor(data, { group: 'ring', only: 'profit' });
  assert.ok(rings.length && rings.every(c => c.profit && c.slots.some(s => s.slot === 'Ring')));
  const counts = scope.recipesFor(data, { group: 'all', only: 'all' }).map(c => scope.recipeAuthors(c, data.sources).length);
  assert.equal(counts.length, data.crafts.length);
  assert.ok(counts.every((n, i) => !i || n <= counts[i - 1]));
});

test('a video opens at the minute it was cited', () => {
  assert.equal(scope.sourceAt({ url: 'https://x/watch?v=a' }, '2:27'), 'https://x/watch?v=a&t=147s');
  assert.equal(scope.sourceAt({ url: 'https://x/guide' }), 'https://x/guide');
});
