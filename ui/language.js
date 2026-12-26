/* o idioma do app: textos, plural, e o local que números, datas e listas usam. tr() não escapa nada: quem chama passa o dado já com esc(), como num template */
const TEXTS = { pt: PT, en: EN };
const LOCALES = { pt: 'pt-BR', en: 'en-US' };
// nas regras do Brasil o zero é singular, e o app escreve "0 itens"
const PLURALS = { pt: new Intl.PluralRules('pt-PT'), en: new Intl.PluralRules('en') };
const systemLanguage = () => /^pt\b/i.test(navigator.language) ? 'pt' : 'en';
let language = systemLanguage();
const locale = () => LOCALES[language];

/* um bloco inteiro, para tabelas de nome por código */
const textsOf = block => TEXTS[language][block];
/* o texto de "bloco.chave". `n` escolhe o plural, e um número inteiro sai com o milhar do idioma; chave que não existe dá undefined */
function tr(key, params = {}) {
  const at = key.indexOf('.'), block = textsOf(key.slice(0, at)) || {}, name = key.slice(at + 1);
  if (!Object.hasOwn(block, name)) return undefined;
  const text = typeof block[name] === 'string' ? block[name] : block[name][PLURALS[language].select(params.n)] ?? block[name].other;
  return text.replace(/\{(\w+)\}/g, (hole, param) => !(param in params) ? hole : typeof params[param] === 'number' ? fmt(params[param]) : params[param]);
}
/* 'system' segue o Windows, com inglês quando não há tradução */
function useLanguage(choice) { language = LOCALES[choice] ? choice : systemLanguage(); }
