const test = require('node:test');
const assert = require('node:assert/strict');
const { readdirSync, readFileSync } = require('node:fs');
const { join } = require('node:path');

const ROOT = join(__dirname, '../..');
/* o app desenha os próprios controles; um campo de texto só passa com a classe do app ou com o id de um campo que tem estilo próprio. `g.title` é o nome de um guia, não um elemento */
const RULES = [
  [/<(?:select|option|optgroup|datalist|dialog|details|summary|progress|meter)\b/gi, () => 'controle nativo'],
  [/<(?:input|textarea)\b[^>]*>?/gi, ([tag]) => /\shidden\b/.test(tag) || !/\stype=["'](?!text["'])/i.test(tag) && /\sclass="inp\b|\sid="(?:q|ask)"/.test(tag) ? '' : 'campo nativo'],
  [/createElement\(\s*['"`](?:select|dialog|details|progress|meter|textarea)\b/gi, () => 'controle nativo'],
  [/\stitle=["'`$]|\.title\s*=(?!=)|setAttribute\(\s*['"`]title\b/gi, (found, before) => /\b(?:document|g)$/.test(before) ? '' : 'title, use data-tip ou aria-label'],
  [/(?<![\w$.])(?:(?:window|globalThis|self)\.)?(?:alert|confirm|prompt)\(/g, () => 'caixa do navegador, use say()']
];
function problems(file, source) {
  return RULES.flatMap(([rule, why]) => [...source.matchAll(rule)].map(found => [why(found, source.slice(0, found.index)), found]).filter(([text]) => text)
    .map(([text, found]) => `${file}:${source.slice(0, found.index + found[0].search(/\S/)).split('\n').length}: ${text}: ${found[0].trim().slice(0, 60)}`));
}

test('the interface has no native control, title or browser box', () => {
  const files = readdirSync(join(ROOT, 'ui'), { recursive: true }).filter(f => /\.(?:js|html)$/.test(f)).map(f => `ui/${f}`);
  assert.ok(files.length > 40);
  assert.deepEqual(files.flatMap(f => problems(f, readFileSync(join(ROOT, f), 'utf8'))), []);
});

test('each forbidden control is refused with its file and line', () => {
  const bad = ['<select id="a">', '<input type="checkbox" class="inp">', '<input id="a">', '<textarea>', '<input type="file">', '<button title="Fechar">', '<b\ntitle="x">', 'box.title = 1', "b.setAttribute('title', 'x')", "alert('x')", 'if (window.confirm(text))', 'prompt()', "document.createElement('select')"];
  bad.forEach(line => assert.match(problems('ui/bad.js', `\n${line}`).join(), /^ui\/bad\.js:[23]: /, line));
});

test('the controls of the app pass', () => {
  const good = ['<input class="inp" id="a">', '<input type="file" hidden>', '<textarea class="inp" id="a">', '<title>ExileWay</title>', "document.title = 'x'", "{ title: 'x' }", 'const title = `x`', 'select(id, options)', 'api.confirm()', 'a.title === b'];
  good.forEach(line => assert.deepEqual(problems('ui/good.js', line), [], line));
});
