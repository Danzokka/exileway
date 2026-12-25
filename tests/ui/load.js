const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const UI = join(__dirname, '../../ui');

/* the interface is made of plain scripts that share one scope, so the tests run them the same way */
function load(files, names, scope = {}) {
  const source = files.map(f => readFileSync(join(UI, f), 'utf8')).join('\n');
  const context = vm.createContext({ console, setTimeout, clearTimeout, URL, ...scope });
  return vm.runInContext(`${source}\n;({ ${names.join(', ')} })`, context);
}

module.exports = { load };
