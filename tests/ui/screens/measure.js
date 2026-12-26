/* abre cada tela num navegador, com dados inventados, e mede a altura vazia embaixo, a rolagem lateral e os erros da página.
   Antes, confere que trocar o idioma com o app aberto dá o mesmo texto que abrir nele.
   uso: node tests/ui/screens/measure.js [--lang=en] [--empty] [--text=150] [--contrast] [--font] [--shots=pasta] [tela,tela]
   CHROME aponta o navegador; sem ele, vale o Chrome instalado */
const { createServer } = require('node:http');
const { mkdirSync, readFileSync } = require('node:fs');
const { extname, join, normalize } = require('node:path');
const { chromium } = require('playwright-core');
const answers = require('./data.js');

const UI = join(__dirname, '../../../ui');
const NOW = Date.now(), SIZES = [[1920, 1040], [1440, 900], [900, 900], [390, 844]], MOST_EMPTY = 25;
/* listas que acabam onde acaba o que a pessoa guardou: a sobra é medida, mas não reprova */
const OWN_LISTS = ['library', 'changes', 'wishlist', 'sales'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const flag = name => process.argv.find(a => a === `--${name}` || a.startsWith(`--${name}=`)), valueOf = name => flag(name)?.split('=')[1];
const empty = !!flag('empty'), shots = valueOf('shots'), textSize = +(valueOf('text') || 100), language = valueOf('lang') || 'pt', only = process.argv.slice(2).find(a => !a.startsWith('--'))?.split(',');
const look = { contrast: flag('contrast') ? 'on' : 'off', easyFont: !!flag('font'), textSize, language };

const server = createServer((request, response) => {
  const path = normalize(new URL(request.url, 'http://x').pathname);
  try { const body = readFileSync(join(UI, path)); response.setHeader('content-type', TYPES[extname(path)] || 'application/octet-stream'); response.end(body); } catch { response.statusCode = 404; response.end(); }
});

/* a sobra vai do último texto, figura ou controle até o fim da área; o fundo esticado de um painel não conta como conteúdo */
function measure() {
  const page = document.querySelector('#page'), box = page.getBoundingClientRect(); let last = box.top;
  const seen = document.createTreeWalker(page, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT), range = document.createRange();
  while (seen.nextNode()) {
    const node = seen.currentNode, text = node.nodeType === Node.TEXT_NODE, owner = text ? node.parentElement : node;
    if (text ? !node.data.trim() : !node.matches('svg,img,canvas,button,input,textarea,.meter,.cols i')) continue;
    if (!owner.checkVisibility()) continue;
    if (text) range.selectNodeContents(node);
    last = Math.max(last, (text ? range : node).getBoundingClientRect().bottom);
  }
  const wide = ['html', '#top', '#page', '#side'].map(s => document.querySelector(s)).filter(e => e.scrollWidth > e.clientWidth + 1 && !e.matches('.shut')).map(e => `${e.id || 'janela'} +${e.scrollWidth - e.clientWidth}px`);
  const holes = page.innerText.match(/.{0,30}(\b(undefined|NaN)\b|\{\w+\}).{0,20}/g) || [];
  return { holes, empty: Math.max(0, Math.round((box.bottom - last) / box.height * 100)), wide };
}

/* o que a pessoa lê e o que o leitor de tela fala, na página inteira */
const words = () => [document.documentElement.lang, document.title, ...[...document.querySelectorAll('#app, #cmd')].flatMap(box => [box.innerText, ...[...box.querySelectorAll('[aria-label],[placeholder],[data-tip]')].flatMap(e => ['aria-label', 'placeholder', 'data-tip'].map(name => e.getAttribute(name)))])].filter(Boolean).join('\n').split('\n');

(async () => {
  await new Promise(ready => server.listen(0, '127.0.0.1', ready));
  const home = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), rows = new Map(), wrong = [];
  // nada sai desta máquina: figura de fora vira um quadrado vazio, e o resto não abre
  const alone = page => page.route(url => !url.href.startsWith(home) && url.protocol.startsWith('http'), route => route.request().resourceType() === 'image' ? route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"/>' }) : route.abort());
  const start = async (page, look) => { await alone(page); await page.addInitScript(answers, { empty, look }); await page.goto(`${home}index.html`); await page.waitForFunction(() => typeof ROUTE === 'object' && ROUTE.id); };
  const visit = async (page, id) => {
    if (id === 'respec' && !empty) await page.evaluate(async () => { await needChoices(); openRespec(CHOICES.plans[0].id); });
    else if (id === 'changes' && !empty) await page.evaluate(async () => { await needChoices(); openChanges(CHOICES.plans[0].id); });
    else await page.evaluate(to => { location.hash = to; }, id);
    await page.waitForFunction(to => ROUTE.id === to, id); await page.waitForTimeout(500);
  };
  const screensOf = async page => only || await page.evaluate(() => Object.keys(PAGES));
  /* o texto de cada tela com o app aberto em `first`; em outro idioma, a troca é pelo botão de Configurações */
  async function textsFrom(first) {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1040 }, reducedMotion: 'reduce' }), texts = {};
    page.on('pageerror', e => wrong.push(`troca de idioma: ${e.message}`));
    // as duas leituras precisam da mesma hora
    await page.clock.setFixedTime(NOW); await start(page, { ...look, language: first });
    if (first !== language) {
      await visit(page, 'settings'); await page.locator('#imp-text').fill('texto digitado'); await page.locator(`#set-language [data-k="${language}"]`).click(); await page.waitForTimeout(500);
      if (await page.locator('#imp-text').inputValue() !== 'texto digitado') wrong.push('troca de idioma: o que estava digitado sumiu');
      if (!await page.evaluate(k => document.activeElement?.matches(`#set-language [data-k="${k}"]`), language)) wrong.push('troca de idioma: o foco saiu do botão');
      await page.locator('#imp-text').fill('');
    }
    for (const id of await screensOf(page)) { await visit(page, id); texts[id] = await page.evaluate(words); }
    await page.close(); return texts;
  }
  try {
    const opened = await textsFrom(language), switched = await textsFrom(language === 'pt' ? 'en' : 'pt');
    for (const id in opened) { const at = opened[id].findIndex((line, i) => line !== switched[id][i]); if (at >= 0) wrong.push(`${id}: ao trocar o idioma ficou “${switched[id][at]}”, e ao abrir nele aparece “${opened[id][at]}”`); }
    for (const [width, height] of SIZES) {
      // a ampliação da janela é uma janela menor com mais pixels por ponto
      const zoom = textSize / 100, page = await browser.newPage({ viewport: { width: Math.round(width / zoom), height: Math.round(height / zoom) }, deviceScaleFactor: zoom, reducedMotion: 'reduce' });
      let at = 'início'; page.on('pageerror', e => wrong.push(`${at} em ${width}: ${e.message}`));
      await start(page, look);
      for (const id of await screensOf(page)) {
        at = id; await visit(page, id);
        await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
        const found = await page.evaluate(measure);
        rows.set(id, [...rows.get(id) || [], `${found.empty}%`]);
        if (found.holes.length) wrong.push(`${id} em ${width}: valor que faltou, ${found.holes.join(' | ')}`);
        if (found.wide.length) wrong.push(`${id} em ${width}: rolagem lateral, ${found.wide.join(', ')}`);
        if (!empty && width === 1920 && textSize === 100 && found.empty > MOST_EMPTY && !OWN_LISTS.includes(id)) wrong.push(`${id} em ${width}: ${found.empty}% da altura vazia, o limite é ${MOST_EMPTY}%`);
        if (shots) { mkdirSync(shots, { recursive: true }); await page.screenshot({ path: join(shots, `${id}-${width}.png`) }); }
      }
      await page.close();
    }
  } finally { await browser.close(); server.close(); }
  console.log(`| Tela | ${SIZES.map(s => s.join('×')).join(' | ')} |\n|---|${SIZES.map(() => '---').join('|')}|`);
  rows.forEach((cells, id) => console.log(`| ${id} | ${cells.join(' | ')} |`));
  if (wrong.length) { console.error(`\n${wrong.join('\n')}`); process.exitCode = 1; }
})();
