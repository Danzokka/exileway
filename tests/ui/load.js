const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const UI = join(__dirname, '../../ui');

/* o idioma vem antes de tudo, como no index.html; `navigator: { language: 'en-US' }` no escopo roda o teste em inglês */
const LANGUAGE = ['lang/pt.js', 'lang/en.js', 'language.js'];
/* the interface is made of plain scripts that share one scope, so the tests run them the same way */
function load(files, names, scope = {}) {
  const source = [...LANGUAGE, ...files].map(f => readFileSync(join(UI, f), 'utf8')).join('\n');
  const context = vm.createContext({ console, setTimeout, clearTimeout, URL, navigator: { language: 'pt-BR' }, ...scope });
  return vm.runInContext(`${source}\n;({ ${names.join(', ')} })`, context);
}

module.exports = { load };
