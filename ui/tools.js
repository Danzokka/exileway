/* shop, assistant, settings and first use */
const SLOTS = ['Weapon 1', 'Weapon 2', 'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Amulet', 'Ring 1', 'Ring 2', 'Belt'];
const GOALS = [['balanced', 'Equilíbrio'], ['damage', 'Dano'], ['defence', 'Defesa']];
const COINS = ['exalted', 'chaos', 'divine', 'regal', 'annul'];
const seg = (name, options, on) => `<div class="seg" role="group">${options.map(([k, l]) => `<button type="button" data-${name}="${esc(k)}" aria-pressed="${k === on}">${esc(l)}</button>`).join('')}</div>`;
const busyBtn = async (b, label, work) => { const t = b.lastChild, old = t.textContent; b.disabled = true; t.textContent = label; try { return await work(); } finally { b.disabled = false; t.textContent = old; } };

/* shop */
const BUY = { found: null, rated: [], error: '' };
state.buy = { slot: 'Boots', goal: 'balanced', max: '', coin: 'chaos', items: [], ...state.buy };
function viewBuy() {
  const s = state.buy;
  return `
  <header class="head"><div><h1>O que comprar para o seu personagem</h1>
  <p>O app mede quanto cada mod rende no seu build e abre uma busca só, já ordenada por isso. Ele não consulta o trade: quem procura e compra é você, no site.</p></div></header>
  <div class="dash">
    ${pnl('p5 m12', 'Procurar uma melhora', 'pesos medidos no Path of Building', `
      <form id="buy-form" class="lab-form" autocomplete="off">
        <div class="field"><label for="buy-slot">Espaço</label><select id="buy-slot" name="slot">${SLOTS.map(k => `<option value="${k}" ${k === s.slot ? 'selected' : ''}>${esc(SLOT_NAMES[k])}${D.gear[k] ? `: ${esc(D.gear[k].name)}` : ''}</option>`).join('')}</select></div>
        <div class="field"><span>O que pesa mais</span>${seg('goal', GOALS, s.goal)}</div>
        <div class="field"><label for="buy-max">Preço máximo, opcional</label><div class="cmp"><input type="text" inputmode="decimal" id="buy-max" name="max" value="${esc(s.max)}" placeholder="5" style="width:90px"><select name="coin" aria-label="Moeda">${COINS.map(c => `<option ${c === s.coin ? 'selected' : ''}>${c}</option>`).join('')}</select></div></div>
        <div class="cmp"><button class="btn primary" id="buy-go">${svgI(ICO.ext)}<span>Medir os mods</span></button></div>
      </form>`)}
    ${pnl('p7 m12', 'Mods que mais rendem', 'ganho com um valor típico do mod, num item liso da mesma base', '<div id="buy-out"></div>')}
    ${pnl('', 'Comparar itens', 'cole o texto copiado do jogo ou do trade; cada item é medido no melhor espaço', `
      <textarea id="cmp-text" spellcheck="false" aria-label="Texto dos itens" placeholder="Item Class: Boots&#10;Rarity: Rare…"></textarea>
      <div class="cmp"><button type="button" class="btn" id="cmp-add">${svgI(ICO.flask)}<span>Medir</span></button>
        <button type="button" class="btn ghost" id="cmp-clear"><span>Limpar</span></button></div>
      <p class="sample">${CH?.captureKey ? `No jogo: passe o mouse no item e aperte ${esc(keyLabel(CH.captureKey))}. ` : ''}O app copia e lê o item uma vez a cada aperto. <a href="#settings">Trocar o atalho</a></p>
      <div id="cmp-out"></div>`)}
  </div>`;
}
function paintFound() {
  const out = $('#buy-out'), f = BUY.found; if (!out) return;
  out.innerHTML = BUY.error ? `<p class="err" role="alert">${esc(BUY.error)}</p>` : !f ? '<p class="sample">Escolha um espaço e meça: leva menos de um segundo.</p>' : `
    ${rank(f.best_mods.map(m => ({ label: m.text.replace(/#/g, m.typical_value), value: m.gain_percent, tip: [m.text, `valor típico ${m.typical_value}`, `rende ${sgn(m.gain_percent, 1)}%`] })), { vfmt: v => sgn(v, 1) + '%' }).replace('class="rank"', 'class="rank thin"')}
    <div class="cmp" style="margin-top:14px">${extLink(f.link, `${svgI(ICO.ext)}Abrir a busca no trade`, 'class="btn trade"')}</div>
    <p class="sample">No site, clique em Sum para ordenar pelo que mais rende. Copie os candidatos e compare abaixo.</p>`;
}
function paintRated() {
  const out = $('#cmp-out'); if (!out) return;
  if (!BUY.rated.length) { out.innerHTML = ''; return; }
  const cell = (v, d = 0) => `<td class="n" style="color:${Math.abs(v) < .5 ? 'var(--ink2)' : v > 0 ? 'var(--gain)' : 'var(--loss)'}">${Math.abs(v) < .5 ? '—' : sgn(v, d)}</td>`;
  out.innerHTML = `<div style="overflow-x:auto"><table class="cmp-table"><thead><tr><th>Item</th><th>Espaço</th>${['DPS', 'Vida', 'EHP', 'Fogo', 'Frio', 'Raio'].map(h => `<th class="n">${h}</th>`).join('')}<th></th></tr></thead><tbody>${BUY.rated.map(i => i.error
    ? `<tr><td colspan="8" class="err">Item ${i.index + 1}: ${esc(errorText(i.error))}</td><td><button type="button" class="btn ghost sm" data-drop="${i.index}">Tirar</button></td></tr>`
    : `<tr><td style="color:var(--ink)"><b>${esc(i.title)}</b><br><small>${esc(i.base)}${ATTR.filter(([k]) => i.missing[k] > 0).map(([k, l]) => ` · <span class="short">faltam ${fmt(i.missing[k])} de ${l.toLowerCase()}</span>`).join('')}</small></td><td>${esc(SLOT_NAMES[i.slot] || i.slot)}</td>${['CombinedDPS', 'Life', 'TotalEHP', 'FireResist', 'ColdResist', 'LightningResist'].map(k => cell(i.delta[k])).join('')}<td><button type="button" class="btn ghost sm" data-drop="${i.index}" aria-label="Tirar ${esc(i.title)}">Tirar</button></td></tr>`).join('')}</tbody></table></div>`;
  out.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => { state.buy.items.splice(+b.dataset.drop, 1); save(); rateAll(); });
}
async function rateAll() {
  if (!state.buy.items.length) { BUY.rated = []; return paintRated(); }
  try { BUY.rated = (await api.tool('rate_items', { items: state.buy.items, goal: state.buy.goal })).items; paintRated(); }
  catch (e) { toast(errorText(e), 8000); }
}
const splitItems = text => text.split(/\n(?=Item Class:)|\n---\n/).map(t => t.trim()).filter(Boolean);
function addItems(text) {
  const fresh = splitItems(text).filter(t => !state.buy.items.includes(t)); if (!fresh.length) return;
  state.buy.items = [...state.buy.items, ...fresh].slice(-60); save(); rateAll();
}
function onCaptured({ payload }) { addItems(payload.text); }
if (TAURI) window.__TAURI__.event.listen('item-captured', onCaptured);
function mountBuy() {
  const f = $('#buy-form'), s = state.buy;
  f.onchange = () => { const d = new FormData(f); Object.assign(s, { slot: d.get('slot'), max: d.get('max'), coin: d.get('coin') }); save(); };
  f.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => { s.goal = b.dataset.goal; save(); f.querySelectorAll('[data-goal]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); rateAll(); });
  f.onsubmit = e => {
    e.preventDefault(); f.onchange();
    const max = parseFloat(String(s.max).replace(',', '.')), price = max > 0 ? { max_price: max, currency: s.coin } : {};
    busyBtn($('#buy-go'), 'Medindo…', async () => {
      BUY.error = '';
      try { BUY.found = await api.tool('find_upgrades', { slot: s.slot, goal: s.goal, max_level: D.char.level, ...price }); } catch (err) { BUY.error = errorText(err); }
      paintFound();
    });
  };
  $('#cmp-add').onclick = () => { const t = $('#cmp-text'); addItems(t.value); t.value = ''; };
  $('#cmp-clear').onclick = () => { state.buy.items = []; save(); rateAll(); };
  paintFound(); paintRated(); rateAll();
}

/* assistant */
const CHAT = { busy: false, agents: null, listening: false };
state.chat = { session: null, agent: null, msgs: [], ...state.chat };
const ASKS = ['O que mais trava o meu dano hoje?', 'O que eu compro primeiro com 10 chaos?', 'Explique a minha build e o que falta para ela funcionar', 'Compare o meu personagem com a build que eu sigo'];
/* minimal Markdown: the text is escaped first, and only https becomes a link */
function md(src) {
  const inline = t => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const out = [], lines = src.split('\n'); let i = 0;
  const take = test => { const g = []; while (i < lines.length && test(lines[i])) g.push(lines[i++]); return g; };
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) { i++; out.push(`<pre class="term">${esc(take(x => !/^```/.test(x)).join('\n'))}</pre>`); i++; }
    else if (/^\s*\|/.test(l)) {
      const rows = take(x => /^\s*\|/.test(x)).filter(r => !/^\s*\|[\s:|-]+\|?\s*$/.test(r)).map(r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim())));
      out.push(`<div style="overflow-x:auto"><table><thead><tr>${rows[0].map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    }
    else if (/^#{1,4}\s/.test(l)) { out.push(`<h3>${inline(l.replace(/^#+\s/, ''))}</h3>`); i++; }
    else if (/^\s*[-*]\s/.test(l)) out.push(`<ul>${take(x => /^\s*[-*]\s/.test(x)).map(x => `<li>${inline(x.replace(/^\s*[-*]\s/, ''))}</li>`).join('')}</ul>`);
    else if (/^\s*\d+[.)]\s/.test(l)) out.push(`<ol>${take(x => /^\s*\d+[.)]\s/.test(x)).map(x => `<li>${inline(x.replace(/^\s*\d+[.)]\s/, ''))}</li>`).join('')}</ol>`);
    else if (!l.trim()) i++;
    else { const p = take(x => x.trim() && !/^(```|#{1,4}\s|\s*[-*]\s|\s*\d+[.)]\s|\s*\|)/.test(x)); out.push(`<p>${inline(p.length ? p.join(' ') : lines[i++])}</p>`); }
  }
  return out.join('');
}
const agentOf = () => CHAT.agents?.find(a => a.agent === state.chat.agent) || CHAT.agents?.[0];
async function needAgents() { if (!CHAT.agents) CHAT.agents = (await api.choices()).agents; }
function viewChat() {
  const a = agentOf();
  if (!a) return `<header class="head"><div><h1>Assistente</h1><p>Ele pesquisa builds e itens e faz as contas no seu Path of Building, usando um agente de IA que você já tem.</p></div></header>
    <section class="panel sec"><h3>Nenhum agente encontrado</h3><p>Instale o <a href="https://code.claude.com/docs" target="_blank" rel="noopener">Claude Code</a> ou o <a href="https://developers.openai.com/codex" target="_blank" rel="noopener">Codex</a>, entre na sua conta pelo terminal e volte aqui. O app não pede nem guarda chave de API.</p>
    <div class="cmp"><button type="button" class="btn" id="chat-again"><span>Procurar de novo</span></button></div></section>`;
  return `
  <header class="head"><div><h1>Assistente</h1><p>Pesquisa builds e itens e faz as contas no seu Path of Building. Usa a sua conta do ${esc(a.name)}: a pergunta e os dados do personagem vão para ele.</p></div>
  <div class="cmp">${CHAT.agents.length > 1 ? `<select id="chat-agent" aria-label="Agente">${CHAT.agents.map(x => `<option value="${x.agent}" ${x === a ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>` : ''}<button type="button" class="btn" id="chat-new"><span>Nova conversa</span></button></div></header>
  <div class="chat" id="chat-log" aria-live="polite"></div>
  <form class="chat-box" id="chat-form"><textarea id="chat-text" rows="2" aria-label="Pergunta" placeholder="Pergunte sobre a sua build, um item ou uma mecânica…"></textarea><button class="btn primary" id="chat-send"><span>Enviar</span></button></form>`;
}
function paintChat() {
  const log = $('#chat-log'); if (!log) return;
  const near = innerHeight + scrollY > document.body.scrollHeight - 160;
  log.innerHTML = state.chat.msgs.map(m => m.role === 'user' ? `<div class="msg me">${esc(m.text)}</div>` : `<div class="msg">${m.tools.length ? `<ul class="did">${m.tools.map((t, i) => `<li class="${m.open && i === m.tools.length - 1 ? 'on' : ''}">${esc(t)}</li>`).join('')}</ul>` : ''}${md(m.parts.filter(Boolean).join('\n\n'))}${m.open && !m.tools.length && !m.parts.some(Boolean) ? '<p class="sample">Pensando…</p>' : ''}${m.error ? `<p class="err" role="alert">${esc(m.error)}</p>` : ''}</div>`).join('')
    || `<div class="cmp">${ASKS.map(q => `<button type="button" class="chip ask">${esc(q)}</button>`).join('')}</div>`;
  log.querySelectorAll('.ask').forEach(b => b.onclick = () => sendChat(b.textContent));
  const s = $('#chat-send'); if (s) { s.lastChild.textContent = CHAT.busy ? 'Parar' : 'Enviar'; s.classList.toggle('primary', !CHAT.busy); }
  if (near) scrollTo(0, document.body.scrollHeight);
}
/* the last piece is provisional: the complete message replaces it */
function onAnswer({ payload: e }) {
  const m = state.chat.msgs.at(-1); if (!m?.open) return;
  if (e.kind === 'session') state.chat.session = e.value;
  else if (e.kind === 'tool') m.tools.push(toolText(e.value));
  else if (e.kind === 'delta') { m.draft = (m.draft || '') + e.value; m.parts[m.done] = m.draft; }
  else if (e.kind === 'text') { m.parts[m.done++] = e.value; m.draft = ''; }
  else if (e.kind === 'failed') m.error = errorText(e.value);
  if (!CHAT.frame) CHAT.frame = requestAnimationFrame(() => { CHAT.frame = 0; paintChat(); });
}
async function sendChat(text) {
  if (CHAT.busy) return api.stop();
  text = text.trim(); if (!text) return;
  if (!CHAT.listening) { CHAT.listening = true; await window.__TAURI__.event.listen('assistant-event', onAnswer); }
  const m = { role: 'agent', tools: [], parts: [], done: 0, open: true };
  state.chat.msgs.push({ role: 'user', text }, m); CHAT.busy = true; paintChat(); scrollTo(0, document.body.scrollHeight);
  try { await api.ask(agentOf().agent, text, state.chat.session); } catch (e) { m.error ||= errorText(e); }
  delete m.open; delete m.draft; CHAT.busy = false;
  state.chat.msgs = state.chat.msgs.slice(-40); save(); paintChat();
}
function mountChat() {
  $('#chat-again')?.addEventListener('click', () => { CHAT.agents = null; route(); });
  const f = $('#chat-form'); if (!f) return;
  const t = $('#chat-text');
  f.onsubmit = e => { e.preventDefault(); const v = t.value; if (!CHAT.busy) t.value = ''; sendChat(v); };
  t.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!CHAT.busy) f.requestSubmit(); } };
  $('#chat-new').onclick = () => { if (CHAT.busy) api.stop(); state.chat = { ...state.chat, session: null, msgs: [] }; save(); paintChat(); };
  $('#chat-agent')?.addEventListener('change', e => { state.chat = { session: null, agent: e.target.value, msgs: [] }; save(); route(); });
  paintChat();
}

/* settings and update */
let CH = null;
const UP = { state: null, error: '', busy: '' };
async function needChoices() { CH = await api.choices(); CHAT.agents = CH.agents; }
const ago = ms => { const d = Math.round((Date.now() - ms) / 864e5); return d < 1 ? 'hoje' : d === 1 ? 'ontem' : `há ${d} dias`; };
function viewSettings() {
  const s = CH.settings;
  return `
  <header class="head"><div><h1>Configurações</h1><p>O app lê os builds salvos no Path of Building e os arquivos do planner do jogo. Nada sai da sua máquina, fora as perguntas ao assistente.</p></div></header>
  <div class="dash">
    ${pnl('p6 m12', 'Personagem', 'salve no PoB e clique em Recalcular para atualizar', `
      <div class="field"><label for="set-build">Build do Path of Building</label><select id="set-build">${CH.builds.map(b => `<option value="${esc(b.name)}" ${b.name === CH.active ? 'selected' : ''}>${esc(b.name)}, ${ago(b.modified)}</option>`).join('')}</select></div>
      <div class="field"><label for="set-plan">Build que você segue</label><select id="set-plan"><option value="">A mais recente da sua ascendência</option>${CH.plans.map(p => `<option value="${esc(p.id)}" ${p.id === s.plan ? 'selected' : ''}>${esc(p.title)}, de ${esc(p.author || 'autor desconhecido')}</option>`).join('')}</select></div>
      <p class="sample">Para seguir outra, baixe o arquivo .build no Mobalytics e ponha em Documentos, My Games, Path of Exile 2, BuildPlanner.</p>
      <div class="cmp"><button type="button" class="btn primary" id="set-save"><span>Usar e recalcular</span></button></div>`)}
    ${pnl('p6 m12', 'Atalho para medir um item', 'passe o mouse no item, dentro do jogo', `
      <div class="cmp"><button type="button" class="btn" id="key-set" aria-describedby="key-note"><span>${CH.captureKey ? esc(keyLabel(CH.captureKey)) : 'Desligado'}</span></button>
        ${CH.captureKey ? '<button type="button" class="btn ghost" id="key-off"><span>Desligar</span></button>' : ''}</div>
      <p class="${CH.captureWorking ? 'sample' : 'err'}" id="key-note" role="status">${CH.captureWorking ? 'Clique para trocar. A cada aperto, o app copia o item uma vez e mostra o resultado sobre o jogo.' : 'Outro programa já usa esse atalho. Clique para escolher outro.'}</p>`)}
    ${pnl('p6 m12', 'Atualização', '', '<div id="set-up"></div>')}
    ${pnl('p6 m12', 'Assistente', 'agentes instalados nesta máquina', CH.agents.length ? table(['Agente', 'Versão'], CH.agents.map(a => [esc(a.name), esc(a.version)])) : '<p class="sample">Nenhum. Instale o Claude Code ou o Codex e entre na sua conta pelo terminal.</p>')}
    ${pnl('p6 m12', 'Sobre', '', `<p>O ExileWay é gratuito e usa o motor do Path of Building Community.</p><p class="sample">This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</p>`)}
  </div>`;
}
function mountSettings() {
  $('#set-save').onclick = async () => {
    const changed = { ...CH.settings, build: $('#set-build').value || null, plan: $('#set-plan').value || null };
    try { await api.choose(changed); } catch (e) { return toast(errorText(e), 8000); }
    recollect();
  };
  $('#key-set').onclick = recordKey;
  $('#key-off')?.addEventListener('click', () => saveKey(''));
  paintUpdate();
}
async function saveKey(captureKey) {
  try { await api.choose({ ...CH.settings, captureKey }); await needChoices(); toast(captureKey ? `Atalho: ${keyLabel(captureKey)}` : 'Atalho desligado.'); }
  catch (e) { toast(errorText(e), 8000); }
  route();
}
function recordKey() {
  const b = $('#key-set'); b.lastChild.textContent = 'Aperte as teclas…';
  const stop = () => { b.removeEventListener('keydown', press); b.removeEventListener('blur', cancel); };
  const cancel = () => { stop(); b.lastChild.textContent = CH.captureKey ? keyLabel(CH.captureKey) : 'Desligado'; };
  const press = e => {
    if (e.key === 'Tab') return;
    e.preventDefault();
    if (e.key === 'Escape') return cancel();
    if (/^(Control|Alt|AltGraph|Shift|Meta)/.test(e.key)) return;
    stop(); saveKey([e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.code].filter(Boolean).join('+'));
  };
  b.addEventListener('keydown', press); b.addEventListener('blur', cancel);
}
function paintUpdate() {
  const u = UP.state, link = $('#update'), box = $('#set-up');
  link.hidden = !u?.version; link.textContent = UP.busy || `Atualizar para a ${u?.version}`;
  if (!box) return;
  box.innerHTML = `<p>${u ? `Versão ${esc(u.current)}. ${u.version ? `A ${esc(u.version)} está pronta para instalar.` : 'É a mais nova.'}` : UP.error ? 'Não consegui procurar atualizações agora.' : 'Procurando…'}</p>
    ${u?.notes ? `<div class="msg">${md(u.notes)}</div>` : ''}${UP.error ? `<p class="sample">${esc(UP.error)}</p>` : ''}
    <div class="cmp">${u?.version ? `<button type="button" class="btn primary" id="up-go" ${UP.busy ? 'disabled' : ''}><span>${esc(UP.busy || 'Instalar e reabrir')}</span></button>` : '<button type="button" class="btn" id="up-check"><span>Procurar agora</span></button>'}</div>`;
  $('#up-go')?.addEventListener('click', installUpdate);
  $('#up-check')?.addEventListener('click', checkUpdate);
}
async function checkUpdate() {
  UP.error = '';
  try { UP.state = await api.updateCheck(); } catch (e) { UP.error = errorText(e); }
  paintUpdate();
}
async function installUpdate() {
  if (UP.busy) return;
  UP.busy = 'Baixando…'; UP.error = ''; paintUpdate();
  const stop = await window.__TAURI__.event.listen('update-progress', e => { UP.busy = e.payload == null ? 'Baixando…' : e.payload < 100 ? `Baixando ${e.payload}%` : 'Instalando…'; paintUpdate(); });
  try { await api.updateInstall(); } catch (e) { UP.error = errorText(e); toast('A atualização não terminou: ' + UP.error, 12000); }
  stop(); UP.busy = ''; paintUpdate();
}

/* first use */
async function welcome() {
  document.body.classList.add('blank');
  const view = $('#view'); view.dataset.r = '';
  if (!TAURI) { view.innerHTML = '<h1>Abra pelo aplicativo</h1><p>Esta tela precisa do motor do Path of Building, que só roda no app.</p>'; return; }
  await needChoices();
  view.innerHTML = `
  <header class="head"><div><h1>${CH.builds.length ? 'Escolha o seu personagem' : 'Falta o seu personagem'}</h1>
  <p>${CH.builds.length ? 'Estes são os builds salvos no seu Path of Building. Dá para trocar depois, em Configurações.' : 'O app lê o personagem do Path of Building para Path of Exile 2. São três passos:'}</p></div></header>
  ${CH.builds.length ? `<div class="checks">${CH.builds.map(b => `<button type="button" class="check pickb" data-name="${esc(b.name)}" style="cursor:pointer;grid-template-columns:minmax(0,1fr) auto"><b>${esc(b.name)}</b><small>${ago(b.modified)}</small></button>`).join('')}</div>`
    : `<ol class="panel sec" style="padding-left:36px"><li>Instale o <a href="https://pathofbuilding.community" target="_blank" rel="noopener">Path of Building Community para PoE2</a>.</li><li>Na aba Import/Export Build, entre com a sua conta e importe o personagem.</li><li>Salve o build (Ctrl+S) e volte aqui.</li></ol>
      <div class="cmp"><button type="button" class="btn primary" id="again"><span>Já salvei, procurar de novo</span></button></div>`}
  <p class="sample" id="first-step" role="status"></p>`;
  $('#again')?.addEventListener('click', welcome);
  view.querySelectorAll('.pickb').forEach(b => b.onclick = async () => {
    view.querySelectorAll('.pickb').forEach(x => x.disabled = true);
    await api.choose({ ...CH.settings, build: b.dataset.name });
    await recollect();
    view.querySelectorAll('.pickb').forEach(x => x.disabled = false);
  });
}

start();
