const test = require('node:test');
const assert = require('node:assert/strict');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const { load } = require('./load.js');
const { TO_EXTRACT, literalsOf, portugueseWords, isPortuguese, flat, formsOf, marksOf, readTexts } = require('./languages.js');

const UI = join(__dirname, '../../ui'), TEXTS = readTexts();
const read = file => readFileSync(join(UI, file), 'utf8'), same = (got, want) => assert.deepEqual(JSON.parse(JSON.stringify(got)), want);
const FILES = readdirSync(UI, { recursive: true }).filter(f => /\.(?:js|html|css)$/.test(f) && !f.startsWith('lang/')).sort(), LEFT = Object.values(TO_EXTRACT).flat();

/* o que falta ou não combina entre os dois idiomas */
function mismatches({ pt, en }) {
  const mine = flat(pt), other = flat(en);
  return [
    ...[...mine.keys()].filter(key => !other.has(key)).map(key => `${key}: falta em en.js`), ...[...other.keys()].filter(key => !mine.has(key)).map(key => `${key}: falta em pt.js`),
    ...[...mine].filter(([key, text]) => other.has(key) && marksOf(text) !== marksOf(other.get(key))).map(([key, text]) => `${key}: ${marksOf(text) || 'nada'} em pt.js, ${marksOf(other.get(key)) || 'nada'} em en.js`),
    ...[['pt', mine], ['en', other]].flatMap(([name, texts]) => [...texts].filter(([, text]) => typeof text !== 'string' && !(text.one && text.other) || formsOf(text).some(form => !form.trim())).map(([key]) => `${key}: texto vazio ou plural incompleto em ${name}.js`))
  ];
}
/* as chaves que o código pede: um texto entre aspas que começa com o nome de um bloco. O que é calculado vale para todas que combinam */
function keysIn(file, source, texts) {
  const keys = [...flat(texts).keys()], known = new RegExp(`^(?:${Object.keys(texts).join('|')})\\.(?!js(?:on)?$).`), places = [], used = new Set(), missing = [];
  if (file.endsWith('.css')) return { used, missing };
  if (file.endsWith('.html')) [...source.matchAll(/data-tr="([^"]*)"/g)].forEach(found => found[1].split(' ').forEach(pair => places.push([pair.split('=')[1], found.index])));
  else literalsOf(source).forEach(({ text, at }) => { if (/\btr\(\s*$/.test(source.slice(0, at)) || known.test(text) && !/\s/.test(text)) places.push([text, at]); });
  places.forEach(([text, at]) => {
    const parts = text.split('\0'), fit = parts.length === 1 ? keys.filter(key => key === text) : keys.filter(key => key.startsWith(parts[0]) && key.endsWith(parts.at(-1)));
    fit.forEach(key => used.add(key)); if (!fit.length || !known.test(text)) missing.push(`ui/${file}:${source.slice(0, at).split('\n').length}: chave sem texto: ${text.replaceAll('\0', '…')}`);
  });
  [...source.matchAll(/textsOf\('(\w+)'\)/g)].forEach(([, block]) => keys.filter(key => key.startsWith(`${block}.`)).forEach(key => used.add(key)));
  return { used, missing };
}
/* português escrito fora de ui/lang, com arquivo e linha */
function portugueseIn(file, source, words) {
  const texts = file.endsWith('.css') ? source.split('\n').flatMap((text, i) => [...text.matchAll(/content:\s*(["'])(.*?)\1/g)].map(found => ({ text: found[2], line: i + 1 }))) : file.endsWith('.html') ? source.split('\n').map((text, i) => ({ text, line: i + 1 })) : literalsOf(source);
  return texts.filter(({ text }) => isPortuguese(text, words)).map(({ text, line }) => `ui/${file}:${line}: português fora de ui/lang: ${text.replaceAll('\0', '…').trim().slice(0, 60)}`);
}
const listProblems = (left, found) => left.filter(file => !found(file)).map(file => `ui/${file}: já está limpo, tire de TO_EXTRACT em tests/ui/languages.js`);

test('the two languages have the same keys, parameters and markup', () => assert.deepEqual(mismatches(TEXTS), []));

test('every key in the code has a text, and every text is used', () => {
  const found = FILES.map(file => keysIn(file, read(file), TEXTS.pt)), used = new Set(found.flatMap(f => [...f.used]));
  assert.deepEqual(found.flatMap(f => f.missing), []);
  // as palavras comuns esperam pelas telas que ainda vão ser extraídas
  assert.deepEqual([...flat(TEXTS.pt).keys()].filter(key => !used.has(key) && !(LEFT.length && key.startsWith('common.'))).map(key => `${key}: ninguém usa`), []);
});

test('Portuguese stays in the language file, except in the listed files', () => {
  const words = portugueseWords(TEXTS), found = file => portugueseIn(file, read(file), words);
  assert.deepEqual(FILES.filter(file => !LEFT.includes(file)).flatMap(found), []);
  assert.deepEqual(listProblems(LEFT, file => FILES.includes(file) && found(file).length), []);
});

test('each mistake is refused with its key, or with its file and line', () => {
  const texts = { pt: { a: { x: 'Olá, {name}', only: 'Só aqui', n: { one: '{n} aba', other: '{n} abas' } } }, en: { a: { x: 'Hello, {who}', n: { one: '{n} tab', other: ' ' }, extra: 'Extra' } } };
  assert.deepEqual(mismatches(texts), ['a.only: falta em en.js', 'a.extra: falta em pt.js', 'a.x: {name} em pt.js, {who} em en.js', 'a.n: texto vazio ou plural incompleto em en.js']);
  assert.deepEqual(mismatches({ pt: { a: { x: '<b>Oi</b>' } }, en: { a: { x: 'Hi' } } }), ['a.x: </b <b em pt.js, nada em en.js']);
  const { used, missing } = keysIn('bad.js', "tr('a.x');\ntr(`a.n${x}`) + tr('a.gone');\ntr(ok ? 'a.x' : 'a.lost'); tr('b.x'); read('a.json')", texts.pt);
  same([...used], ['a.x', 'a.n']); assert.deepEqual(missing, ['ui/bad.js:2: chave sem texto: a.gone', 'ui/bad.js:3: chave sem texto: a.lost', 'ui/bad.js:3: chave sem texto: b.x']);
  assert.deepEqual(keysIn('bad.html', '<p>\n<b data-tr="aria-label=a.x data-tip=a.gone">', texts.pt).missing, ['ui/bad.html:2: chave sem texto: a.gone']);
  assert.deepEqual(listProblems(['clean.js'], () => 0), ['ui/clean.js: já está limpo, tire de TO_EXTRACT em tests/ui/languages.js']);
});

test('Portuguese is found in what the person reads, and nowhere else', () => {
  const words = portugueseWords(TEXTS);
  const bad = ["say('Item guardado')", '`<b class="x">${n} abas</b>`', '`<i aria-label="Fechar">`', "button('', { data: 'data-tip=\"Tirar da lista\"' })", "x = { title: 'Mercado' }", "`${`${a} até ${b}`}`"];
  bad.forEach(line => assert.match(portugueseIn('bad.js', `// comentário\n${line}`, words).join(), /^ui\/bad\.js:2: /, line));
  const good = ["// não é texto\nf('ok')", "/* não */ f(/não|são/)", "'data-go=\"sessão\"'", "tr('ledger.came')", "'https://example.com/para'", '`<b class="não">Orb</b>`', "a / b / 'Divine Orb'"];
  good.forEach(line => assert.deepEqual(portugueseIn('good.js', line, words), [], line));
  assert.match(portugueseIn('bad.css', '.a{}\n.b::after{content:"valores de hoje"}', words).join(), /^ui\/bad\.css:2: /);
  assert.match(portugueseIn('bad.html', '<p>\n<button aria-label="Fechar">', words).join(), /^ui\/bad\.html:2: /);
});

const speak = (system, names, scope = {}) => load(['util.js', 'app.js'], ['tr', 'fmt', 'LIST', 'plainNumber', 'readNumber', 'respellNumbers', 'state', 'useLanguage', ...names], { navigator: { language: system }, window: {}, document: {}, localStorage: {}, keepStash() {}, browserCopy: () => '', ...scope });
test('the system decides, English is the fallback, and the choice of the person wins', () => {
  const word = system => speak(system, []).tr('common.undo');
  assert.deepEqual(['pt-BR', 'pt-PT', 'en-GB', 'de-DE', 'ptx'].map(word), ['Desfazer', 'Desfazer', 'Undo', 'Undo', 'Undo']);
  const p = speak('de-DE', []); p.useLanguage('pt'); assert.equal(p.tr('common.undo'), 'Desfazer'); p.useLanguage('system'); assert.equal(p.tr('common.undo'), 'Undo');
});

test('plural, numbers and lists follow the language, and data goes in as it came', () => {
  const pt = speak('pt-BR', []), en = speak('en-US', []), items = p => [0, 1, 1500].map(n => p.tr('costs.gems', { n }));
  same([items(pt), items(en)], [['0 gemas', '1 gema', '1.500 gemas'], ['0 gems', '1 gem', '1,500 gems']]);
  assert.deepEqual([pt.fmt(1234.5, 1), en.fmt(1234.5, 1), pt.LIST.format(['a', 'b', 'c']), en.LIST.format(['a', 'b', 'c'])], ['1.234,5', '1,234.5', 'a, b e c', 'a, b, and c']);
  assert.equal(en.tr('app.measured', { name: "$& {name} <b>" }), '$& {name} <b> measured');
  assert.deepEqual([en.tr('app.nothing'), en.tr('nothing.x'), en.tr('app.constructor')], [undefined, undefined, undefined]);
});

test('a number typed in one language is the same number in the other', () => {
  assert.deepEqual(['1.500', '1,5', '1.234,5', '35'].map(t => speak('pt-BR', []).readNumber(t)), [1500, 1.5, 1234.5, 35]);
  const en = speak('en-US', []); assert.deepEqual(['1,500', '1.5', '1,234.5', '35', ''].map(t => en.readNumber(t)), [1500, 1.5, 1234.5, 35, 0]);
  Object.assign(en.state, { items: [{ text: 'x', price: '1.500' }, { text: 'y', price: '' }], budget: { min: '0,5', max: 'abc' }, death: { hit: { Fire: '2.000' } } });
  en.respellNumbers(); en.respellNumbers();
  same([en.state.items.map(i => i.price), en.state.budget, en.state.death.hit], [['1500', ''], { min: '0.5', max: 'abc' }, { Fire: '2000' }]);
});
