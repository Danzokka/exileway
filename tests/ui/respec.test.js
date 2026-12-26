const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./load.js');

const pct = (a, b) => b ? (a / b - 1) * 100 : 0;
const { deepestDrops, respecBlocks } = load(['util.js', 'pages/respec.js'], ['deepestDrops', 'respecBlocks'], {
  PAGES: {}, D: { char: { level: 30 } }, ATTR: () => [['Str', 'Força', '', ''], ['Dex', 'Destreza', '', ''], ['Int', 'Inteligência', '', '']],
  plural: (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`
});
/* o resultado vem de outro contexto do vm, com outros protótipos */
const plain = value => JSON.parse(JSON.stringify(value));

test('the largest drop is measured against today, and rounding is not a drop', () => {
  const now = [{ CombinedDPS: 1000, TotalEHP: 500 }, { CombinedDPS: 800, TotalEHP: 499 }, undefined, { CombinedDPS: 600, TotalEHP: 520 }, { CombinedDPS: 1200, TotalEHP: 510 }];
  const drops = plain(deepestDrops(now));
  assert.deepEqual(drops.map(d => [d.stat, d.at, Math.round(d.by)]), [['CombinedDPS', 3, Math.round(pct(600, 1000))]]);
  assert.deepEqual(plain(deepestDrops([now[0]])), []);
});

test('what blocks the change counts the attributes of the final tree', () => {
  const free = { need: 0, what: null };
  const plan = {
    steps: [{ pool: '0', short: 2 }, { pool: '0', short: 1 }, { pool: '1', short: 0 }], points: { unreachable: [], other_ascendancy: [], unknown: 0 },
    needs: { levels: [{ what: '<Hat>', level: 70 }], spirit: 60, attributes: { Str: free, Dex: free, Int: { need: 50, what: null } } }
  };
  const titles = end => plain(respecBlocks(plan, { Str: 10, Dex: 10, Int: 20, Spirit: 30 }, end)).map(row => row[1]);
  assert.deepEqual(titles(), ['Inteligência: faltam 30', '&lt;Hat&gt; pede nível 70', 'Spirit: faltam 30', 'Pontos comuns: faltam 3 pontos']);
  assert.deepEqual(titles({ Str: 10, Dex: 10, Int: 50, Spirit: 60 }), ['&lt;Hat&gt; pede nível 70', 'Pontos comuns: faltam 3 pontos']);
});

test('a failure already on screen follows the language', () => {
  const { RESPEC, respecSummary, useLanguage } = load(['util.js', 'pages/respec.js'], ['RESPEC', 'respecSummary', 'useLanguage'], { PAGES: {}, tag: (icon, text) => text });
  Object.assign(RESPEC, { plan: { steps: [{}] }, failed: { loose: { at: 2, n: 1 } } });
  assert.match(respecSummary(), /^A etapa 2 deixaria 1 ponto sem ligação/);
  useLanguage('en'); assert.match(respecSummary(), /^Stage 2 would leave 1 point disconnected/);
});
