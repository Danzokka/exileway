const test = require('node:test');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { Script } = require('node:vm');

const UI = join(__dirname, '../../ui');

/* os scripts de uma página dividem um escopo só: um nome repetido impede o app de abrir */
for (const page of ['index.html', 'overlay.html']) test(`no name is declared twice in ${page}`, () => {
  const files = [...readFileSync(join(UI, page), 'utf8').matchAll(/<script[^>]*src="([^"]+)"/g)].map(found => found[1]);
  new Script(files.map(file => readFileSync(join(UI, file), 'utf8')).join('\n'));
});
