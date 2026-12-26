const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { load } = require('./load.js');

const UI = join(__dirname, '../../ui'), read = name => JSON.parse(readFileSync(join(UI, name), 'utf8'));
const MAP = read('lang/content.en.json'), ACCENT = /[ãõçáéíóúâêôà]/i;
/* os campos que a pessoa lê como frase, em cada arquivo. O resto é código, nome do jogo ou fonte */
const PROSE = {
  'crafts.json': /^(budgets\.\w+|profitRisks|rules\.text|crafts\.(title|goal|stop|risks|slots\.(slot|change)|base\.needs|materials\.(quantity|note)|steps\.(text|expect|fail|risk)|confidence\.differ|profit\.(fails|claims\.(cost|sale|sample|note))))$/,
  'areas.json': /^entries\.(title|gives|how|note)$/,
  'recommendations.json': /^variants\.(name|note|stages\.(title|why))$/
};
const FILES = Object.fromEntries(Object.keys(PROSE).map(file => [file, read(file)]));

/* todo texto do arquivo com o caminho do campo, sem a posição nas listas */
const textsIn = (value, path = '') => typeof value === 'string' ? [[path, value]] : value && typeof value === 'object' ? Object.entries(value).flatMap(([key, own]) => textsIn(own, Array.isArray(value) ? path : path ? `${path}.${key}` : key)) : [];
/* 1.000 e 19,5 em português são 1,000 e 19.5 em inglês; a ordem na frase pode mudar */
const numbersIn = (text, [thousand, decimal]) => (text.match(/\d+(?:[.,]\d+)*/g) || []).map(n => (new RegExp(`^\\d{1,3}(\\${thousand}\\d{3})+(\\${decimal}\\d+)?$`).test(n) ? n.replaceAll(thousand, '') : n).replace(decimal, '.')).sort().join(' ');
/* sobra de português: acento, ou palavra minúscula copiada do original que nenhuma outra tradução usa por conta própria. As do jogo que os dois idiomas escrevem igual ficam aqui */
const SHARED = 'alloy alloys altar amulet amulets anime app arena atlas base bases belt boons boss bosses bow catalyst craft crossbow curse divine do drik elemental endgame energy evasion farm final focus global gloves helmet hiveblood impale item jewel jewels leech maces mana minions nightbreakpoe omen omens orb pack patch princess quest ring rings sceptre sceptres skills spear spirit staff tablet tablets tag total tower wand zero'.split(' ');
const wordsOf = text => text.match(/(?<![\p{L}\p{N}_])\p{Ll}{2,}(?![\p{L}\p{N}_])/gu) || [];
function leftovers(map) {
  const pairs = Object.entries(map).map(([text, english]) => [english, new Set(wordsOf(text.toLowerCase()))]), known = new Set([...SHARED, ...pairs.flatMap(([english, own]) => wordsOf(english).filter(word => !own.has(word)))]);
  return pairs.filter(([english, own]) => ACCENT.test(english) || wordsOf(english).some(word => own.has(word) && !known.has(word))).map(([english]) => english);
}
function contentProblems(files, map) {
  const problems = [], known = new Set();
  for (const [file, data] of Object.entries(files)) for (const [path, text] of textsIn(data)) {
    if (PROSE[file].test(path)) { known.add(text); if (/\p{L}/u.test(text) && !Object.hasOwn(map, text)) problems.push(`ui/${file}: sem inglês em content.en.json: ${text}`); }
    else if ((map[text] ?? text) !== text) problems.push(`ui/${file}: ${path} não é prosa e seria trocado: ${text}`);
    else if (!/^sources\./.test(path) && ACCENT.test(text)) problems.push(`ui/${file}: ${path} tem português e não está em PROSE: ${text}`);
  }
  leftovers(map).forEach(english => problems.push(`content.en.json: sobrou português: ${english}`));
  for (const [text, english] of Object.entries(map)) {
    if (!known.has(text)) problems.push(`content.en.json: esse português não existe mais: ${text}`);
    if (!english.trim()) problems.push(`content.en.json: tradução vazia: ${text}`);
    if (numbersIn(text, '.,') !== numbersIn(english, ',.')) problems.push(`content.en.json: os números mudaram: ${text} → ${english}`);
  }
  return [...new Set(problems)];
}

test('every prose text has its English, with the same numbers', () => assert.deepEqual(contentProblems(FILES, MAP), []));

test('each mistake is refused with its file and its text', () => {
  const files = (how, more = {}) => ({ 'areas.json': { entries: [{ kind: 'rule', how, ...more }] } });
  const refused = (how, map, more) => contentProblems(files(how, more), map);
  assert.deepEqual(refused('Mate o boss.', {}), ['ui/areas.json: sem inglês em content.en.json: Mate o boss.']);
  assert.deepEqual(refused('Mate o boss.', { 'Mate o boss.': 'Kill the boss.', 'Mate a boss.': 'Kill the boss.' }), ['content.en.json: esse português não existe mais: Mate a boss.']);
  assert.deepEqual(refused('1.000 a 2,5', { '1.000 a 2,5': '1,000 to 2.5' }), []);
  assert.deepEqual(refused('1.000 divine', { '1.000 divine': '1.000 divine' }), ['content.en.json: os números mudaram: 1.000 divine → 1.000 divine']);
  assert.deepEqual(refused('Nível 60', { 'Nível 60': 'Level 65' }), ['content.en.json: os números mudaram: Nível 60 → Level 65']);
  assert.deepEqual(refused('Mate o boss.', { 'Mate o boss.': 'Kill the boss, não.' }), ['content.en.json: sobrou português: Kill the boss, não.']);
  assert.deepEqual(refused('Compre outra base.', { 'Compre outra base.': 'Compre outra base.' }), ['content.en.json: sobrou português: Compre outra base.']);
  assert.deepEqual(refused('Pare.', { 'Pare.': ' ' }), ['content.en.json: tradução vazia: Pare.']);
  assert.deepEqual(refused('rule', { rule: 'Rule' }), ['ui/areas.json: entries.kind não é prosa e seria trocado: rule']);
  assert.deepEqual(refused('Boss', { Boss: 'Boss' }, { tip: 'Não corra' }), ['ui/areas.json: entries.tip tem português e não está em PROSE: Não corra']);
});

test('the same craft falls in the same group in both languages', () => {
  const { slotGroup } = load(['pages/recipes.js'], ['slotGroup'], { PAGES: {}, addEventListener() {} });
  FILES['crafts.json'].crafts.forEach(c => c.slots.forEach(({ slot }) => assert.equal(slotGroup(MAP[slot]), slotGroup(slot), slot)));
});

test('the English loads only when it is needed, and the open content follows the language', async () => {
  const asked = [], fetch = async file => { asked.push(file); return { json: async () => read(file) }; };
  const { readContent, paintContent, useLanguage } = load([], ['readContent', 'paintContent', 'useLanguage'], { fetch });
  const areas = await readContent('areas.json'), [first] = areas.entries, before = JSON.stringify(areas);
  assert.equal(JSON.stringify(areas), JSON.stringify(FILES['areas.json'])); assert.deepEqual(asked, ['areas.json']);
  useLanguage('en'); await paintContent();
  assert.equal(first.how, MAP[FILES['areas.json'].entries[0].how]);
  assert.equal((await readContent('recommendations.json')).variants[0].name, 'Progress through the atlas');
  assert.deepEqual(asked, ['areas.json', 'lang/content.en.json', 'recommendations.json']);
  useLanguage('pt'); await paintContent(); assert.equal(JSON.stringify(areas), before);
});
