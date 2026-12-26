/* o que a conferência dos idiomas usa para ler a interface: os textos do código, as chaves e o que ainda está em português */
const { load } = require('./load.js');

/* Telas que ainda têm o português dentro do código. Cada grupo esvazia a própria lista: o arquivo sai daqui quando fica limpo,
   e a conferência falha se um arquivo já limpo continuar na lista. */
const TO_EXTRACT = {
  // Grupo 1: personagem, builds guardados e notas de patch
  character: [
    'pages/character.js',
    'pages/gear.js',
    'pages/gems.js',
    'pages/tree.js',
    'tree.js',
    'pages/atlas.js',
    'guides.js',
    'pages/leveling.js',
    'pages/library.js',
    'pages/history.js',
    'pages/respec.js',
    'pages/patch.js'
  ],

  // Grupo 2: luta, testes, sessões e áreas
  testing: [
    'pages/lab.js',
    'pages/fight.js',
    'pages/fight-sim.js',
    'pages/death.js',
    'pages/compare.js',
    'pages/session.js',
    'game.js',
    'pages/areas.js',
    'area-guide.js'
  ],

  // Grupo 3: compras, stash, vendas e crafts
  economy: [
    'pages/upgrades.js',
    'pages/wishlist.js',
    'pages/market.js',
    'pages/stash.js',
    'sell-first.js',
    'pages/tab.js',
    'pages/sales.js',
    'tags.js',
    'item.js',
    'pages/crafting.js',
    'pages/recipes.js',
    'craft-steps.js'
  ],

  // Grupo 4: assistente, cartão do jogo e guias de vídeo
  assistant: [
    'assistant/cards.js',
    'assistant/composer.js',
    'assistant/panel.js',
    'assistant/run.js',
    'assistant/threads.js',
    'assistant/shared-data.js',
    'overlay.js',
    'craft-diff.js',
    'craft-route.js',
    'recipe-card.js',
    'my-guides.js'
  ]
};

/* todo texto entre aspas ou crases, sem comentários nem expressões regulares; o que é calculado vira \0 */
function literalsOf(source) {
  const found = [], line = at => source.slice(0, at).split('\n').length;
  let last = '';
  function code(i, end) {
    for (; i < source.length; i++) {
      const c = source[i], next = source[i + 1];
      if (c === '/' && next === '/') { i = source.indexOf('\n', i); if (i < 0) return source.length; continue; }
      if (c === '/' && next === '*') { i = source.indexOf('*/', i) + 1; continue; }
      if (c === '/' && /(?:^|[(,=:[!&|?{};>]|\breturn)$/.test(last)) { for (let set = false; ++i < source.length && (set || source[i] !== '/');) if (source[i] === '\\') i++; else if (source[i] === '[') set = true; else if (source[i] === ']') set = false; last = '/'; continue; }
      if (c === '"' || c === "'") { const at = i; let text = ''; for (i++; source[i] !== c; i++) text += source[i] === '\\' ? source[++i] : source[i]; found.push({ text, at, line: line(at) }); last = c; continue; }
      if (c === '`') { i = template(i); last = c; continue; }
      if (c === '{') { i = code(i + 1, '}'); last = '}'; continue; }
      if (c === end) return i;
      if (/\S/.test(c)) last = /\w/.test(c) ? (/\w$/.test(last) ? last : '') + c : c; else if (/\w$/.test(last) && last !== 'return') last = 'x';
    }
    return i;
  }
  function template(at) {
    const own = { text: '', at, line: line(at) }; let i = at + 1; found.push(own);
    for (; source[i] !== '`'; i++) {
      if (source[i] === '\\') own.text += source[++i];
      else if (source[i] === '$' && source[i + 1] === '{') { last = '{'; i = code(i + 2, '}'); own.text += '\0'; } else own.text += source[i];
    }
    return i;
  }
  code(0);
  return found;
}

/* de um pedaço de HTML, só o que a pessoa lê ou o leitor de tela fala */
const SHOWN = /\b(?:aria-label|aria-description|placeholder|data-tip|alt)=["']([^"']*)/g;
function shownIn(text) {
  const attributes = [...text.matchAll(SHOWN)].map(found => found[1]);
  return [text.replace(/https?:\/\/\S*/g, '\0').replace(/<[a-z/!][^>]*(?:>|$)/gi, '\0').replace(/[\w-]+=(?:"[^"]*"?|'[^']*'?)/g, '\0'), ...attributes].join('\0');
}
const wordsOf = text => text.toLowerCase().match(/[a-zà-ú]+/g) || [];
/* as palavras que só aparecem nos textos em português, mais as comuns que ainda podem não estar lá */
const COMMON = 'não são está você seu sua seus suas um uma uns umas do dos da das ao aos à às pelo pela para com sem por que quando onde ou nos nas mais menos muito nenhum nenhuma cada todo toda todos todas este esta esse essa isso aqui agora ainda já só depois antes fechar abrir voltar guardar tirar nível dano vida árvore personagem jogo'.split(' ');
/* palavra do jogo em inglês que os textos em português também usam, e que nenhum texto em inglês tem ainda */
const BORROWED = ['upgrades'];
function portugueseWords({ pt, en }) {
  const all = texts => new Set([...flat(texts).values()].flatMap(text => wordsOf(shownIn(JSON.stringify(text)))));
  const english = all(en);
  return new Set([...all(pt), ...COMMON].filter(word => word.length > 1 && !english.has(word) && !BORROWED.includes(word)));
}
/* nome de ferramenta ou chave de texto não é português, mesmo com uma palavra dele */
const isName = text => /^\w+([._]\w+)+$/.test(text);
const isPortuguese = (text, words) => { if (isName(text)) return false; const shown = shownIn(text); return /[ãõçáéíóúâêôà]/i.test(shown) || wordsOf(shown).some(word => words.has(word)); };

/* { bloco: { chave: texto } } vira Map de "bloco.chave" */
const flat = texts => new Map(Object.entries(texts).flatMap(([block, own]) => Object.entries(own).map(([key, text]) => [`${block}.${key}`, text])));
const formsOf = text => typeof text === 'string' ? [text] : Object.values(text);
const marksOf = text => [...new Set(formsOf(text).flatMap(form => form.match(/\{\w+\}|<\/?\w+/g) || []))].sort().join(' ');

const readTexts = () => { const { TEXTS } = load([], ['TEXTS']); return JSON.parse(JSON.stringify(TEXTS)); };

module.exports = { TO_EXTRACT, literalsOf, portugueseWords, isPortuguese, flat, formsOf, marksOf, readTexts };
