/* panel on the right: header, conversation and composer */
const CHAT_WIDTH = { standard: 420, min: 360, max: 640 };
const FOLLOW_WITHIN = 40, REVEAL_MS = 250;
const NODES = new WeakMap(), OPEN_WORK = new WeakSet();
const SCROLL = { follow: true, frame: 0 };
const chatOpen = () => !$('#chat').classList.contains('shut');
const setChatWidth = px => { $('#app').style.setProperty('--chat', `${px}px`); };

function starters() {
  const spirit = D.base.SpiritUnreserved, low = ELEMENTS().map(([k, l]) => [l, D.base[`${k}Resist`]]).filter(([, v]) => v < RESIST_CAP).sort((a, b) => a[1] - b[1])[0];
  const here = {
    leveling: ['k_node', 'O que falta para a próxima etapa', 'Em ordem de ganho', 'O que falta para eu chegar na próxima etapa da build que eu sigo? Em ordem de ganho.'],
    gear: ['m_arm', 'Qual peça trocar primeiro', 'Mede cada espaço', 'Qual peça eu troco primeiro? Meça os espaços e diga onde está o maior ganho.'],
    gems: ['m_level', 'Revisar os meus suportes', 'Testa trocas na skill principal', 'Revise os suportes da minha skill principal e sugira a melhor troca.'],
    tree: ['k_node', 'Onde gastar os próximos pontos', 'Compara com o guia', 'Onde eu gasto os meus próximos pontos da árvore?'],
    atlas: ['m_all', 'Que caminho do atlas seguir', 'Para o que você faz hoje', 'Que caminho da árvore do atlas faz mais sentido para o meu personagem hoje?'],
    lab: ['k_up', 'Achar a melhor combinação', 'Testa mudanças juntas', 'Qual combinação de mudanças grátis rende mais no meu personagem?'],
    compare: ['m_arm', 'Qual desses itens levar', 'Dano, defesa e requisitos', 'Dos itens que eu copiei, qual vale mais para mim? Olhe dano, defesa e requisitos.']
  }[ROUTE.id];
  return [here, spirit < 0 && ['k_spirit', 'Arrumar o Spirit', `Passou ${fmt(-spirit)} do que você tem`, COMMANDS_CHAT[4][2]], ['k_dps', 'O que mais trava o meu dano', 'Testa suportes, peças e mods', COMMANDS_CHAT[0][2]],
    low && ['k_ehp', `Subir a resistência a ${low[0].toLowerCase()}`, `Está em ${fmt(low[1])}%`, `A minha resistência a ${low[0].toLowerCase()} está em ${fmt(low[1])}%. Qual o jeito mais barato de subir?`], ['search', 'O que comprar primeiro', 'Monta a busca no trade', COMMANDS_CHAT[2][2]]].filter(Boolean).slice(0, 4);
}
/* the first suggestion stands out, the others are a list */
const leadAsk = ([icon, title, note, ask]) => `<button type="button" class="lead" data-ask="${esc(ask)}">${glyph(icon).replace('class="g"', 'class="g lk"')}<span><b>${esc(title)}</b><small>${esc(note)}</small></span>${glyph('right')}</button>`;
const emptyTalk = () => `<div class="hello"><h2>O que a gente ajusta hoje?</h2>${D ? leadAsk(starters()[0]) : ''}<div class="hi">${D ? starters().slice(1).map(([icon, title, note, ask]) => `<button type="button" data-ask="${esc(ask)}">${glyph(icon)}<span><b>${esc(title)}</b><small>${esc(note)}</small></span></button>`).join('') : ''}</div><p class="pre">${agentMark(agent().agent)}<span>As perguntas e os dados do personagem vão para a sua conta do ${esc(agent().name)}. Em Configurações você escolhe o que mais ele pode ler.</span></p></div>`;

/* messages */
const chipRow = chips => chips?.length ? `<div class="chips">${chips.map(c => `<span class="cp">${c.kind === 'gem' ? gemPic(c.label) : itemPic(c.label)}<span class="t2">${esc(c.label)}</span></span>`).join('')}</div>` : '';
function msgNode(m) {
  const node = document.createElement('div'); NODES.set(m, node); node.msg = m;
  if (m.role === 'user') { node.className = 'me'; node.innerHTML = `${chipRow(m.chips)}<p>${esc(m.text)}</p>`; }
  else { node.className = 'ans'; node.innerHTML = '<div class="parts"></div><div class="tail"></div>'; }
  return node;
}
/* true while there is text still to show */
function paintMsg(m, now) {
  const node = NODES.get(m), live = CHAT.run?.msg === m, box = node.firstChild; let pending = false;
  while (box.children.length > m.parts.length) box.lastChild.remove();
  m.parts.forEach((part, i) => {
    let el = box.children[i];
    if (!el || el.piece !== part) { const fresh = document.createElement(part.kind === 'card' ? 'section' : 'div'); fresh.className = { text: 'txt', work: 'work', card: 'card' }[part.kind]; fresh.piece = part; fresh.shown = live ? 0 : Infinity; el ? el.replaceWith(fresh) : box.append(fresh); el = fresh; }
    if (part.kind === 'text') {
      const all = part.text.length;
      if (calm.matches || el.shown >= all) el.shown = Math.max(all, el.shown === Infinity ? 0 : all);
      else { el.shown = Math.min(all, el.shown + Math.max(3, Math.ceil((all - el.shown) * Math.min(1, (now - (el.at || now - 16)) / REVEAL_MS)))); pending ||= el.shown < all; }
      el.at = now; paintText(el, part.text.slice(0, el.shown), el.shown < all || part.open);
    } else {
      const busy = part.kind === 'work' && live && i === m.parts.length - 1, html = part.kind === 'work' ? workHtml(part, busy, OPEN_WORK.has(part)) : CARDS[part.type](part) + (part.unmeasured && !['patch', 'change'].includes(part.type) ? `<div>${unmeasuredTag()}</div>` : '');
      if (el.html !== html) { el.html = html; el.innerHTML = html; }
    }
  });
  const last = m.parts.at(-1), waiting = live && !(last?.kind === 'text' && last.open) && !(last?.kind === 'work' && last.steps.some(s => s.state === 'on')), tail = pending && !live ? '' : tailHtml(m, live, waiting);
  if (node.tail !== tail) { node.tail = tail; node.lastChild.innerHTML = tail; }
  return pending;
}
function tailHtml(m, live, waiting) {
  if (live) return waiting ? '<p class="think"><i class="spin"></i><span>Pensando</span></p>' : '';
  const took = m.ms ? clock(Math.max(1, Math.round(m.ms / 1000))) : '', text = m.parts.some(p => p.kind === 'text');
  return `${m.error && !(m.limited && CHAT.limit) ? `<p class="fail" role="alert">${glyph('x')}<span>${esc(m.error)}</span></p>` : ''}${usedHtml(m)}<div class="foot">${took ? `<span class="d">${m.stopped ? `Você parou depois de ${took}` : `Levou ${took}`}</span>` : ''}<span class="sp"></span>${text ? button('', { icon: 'copy', kind: 'gh', name: 'Copiar a resposta', data: 'data-m="copy" data-tip="Copiar"' }) : ''}${button('', { icon: 'refresh', kind: 'gh', name: 'Perguntar de novo', data: 'data-m="again" data-tip="Perguntar de novo"' })}</div>`;
}
/* cards show what is in the scenario and in the list now */
function paintCards() { TALK.current?.msgs.forEach(m => { if (m.role !== 'user' && m !== CHAT.run?.msg && NODES.get(m)?.isConnected) paintMsg(m, performance.now()); }); }
function paintRun(msg = CHAT.run?.msg) {
  if (SCROLL.frame || !msg || !NODES.has(msg)) return;
  SCROLL.frame = requestAnimationFrame(now => { SCROLL.frame = 0; if (!$('#talk') || !NODES.get(msg)?.isConnected) return; const more = paintMsg(msg, now); followTalk(); if (more) paintRun(msg); });
}
function followTalk() {
  const talk = $('#talk'); if (!talk) return;
  if (SCROLL.follow) talk.scrollTop = talk.scrollHeight;
  $('#to-end').classList.toggle('show', !SCROLL.follow && talk.scrollHeight - talk.scrollTop - talk.clientHeight > FOLLOW_WITHIN);
}
function drawTalk(end) {
  const talk = $('#talk'), { msgs, title } = TALK.current; if (!talk) return;
  $('#chat-title').textContent = title || 'Assistente';
  talk.classList.toggle('none', !msgs.length);
  if (!msgs.length) talk.innerHTML = emptyTalk();
  else { talk.replaceChildren(...msgs.map(msgNode)); const now = performance.now(); let more = false; msgs.forEach(m => { if (m.role !== 'user') more = paintMsg(m, now) || more; }); if (more) paintRun(); }
  if (end) SCROLL.follow = true; followTalk();
}
/* same question again, in place of the last answer when it is the last one */
function askAgain(m) {
  const { msgs } = TALK.current, i = msgs.indexOf(m), asked = msgs[i - 1]; if (!asked) return;
  if (!CHAT.run && i === msgs.length - 1) msgs.splice(i - 1, 2);
  putAsk({ ...draftOf(asked.text, asked.chips || []), prompt: asked.prompt || asked.text });
}
async function onTalkClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  const m = b.closest('.ans')?.msg, part = b.closest('.work,.card')?.piece;
  if (b.dataset.ask) putAsk(draftOf(b.dataset.ask, [], screenContext()));
  else if ('fold' in b.dataset) { OPEN_WORK.has(part) ? OPEN_WORK.delete(part) : OPEN_WORK.add(part); SCROLL.follow = false; paintMsg(m, performance.now()); followTalk(); }
  else if (b.dataset.card) { await runCard(part, b.dataset.card, b.dataset.n); }
  else if (b.dataset.m === 'copy') { await navigator.clipboard.writeText(m.parts.filter(p => p.kind === 'text').map(p => p.text).join('\n\n')); b.innerHTML = glyph('check'); setTimeout(() => { if (b.isConnected) b.innerHTML = glyph('copy'); }, 1500); }
  else if (b.dataset.m === 'again') askAgain(m);
}

/* header */
function openHistory(owner) {
  const rows = () => state.talks.length ? state.talks.map((t, i, all) => `${i && ago(all[i - 1].at) === ago(t.at) ? '' : `<small class="ph">${capital(ago(t.at))}</small>`}<div class="hrow"><button type="button" data-talk="${t.id}" ${t === TALK.current ? 'aria-current="true"' : ''}>${agentMark(t.agent)}<span class="t2">${esc(t.title || 'Conversa')}</span><small>${CHAT.run?.talk === t ? 'trabalhando' : new Date(t.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}</small></button>${button('', { icon: 'trash', kind: 'gh', name: `Apagar ${esc(t.title)}`, data: `data-drop="${t.id}"${CHAT.run?.talk === t ? ' disabled' : ''}` })}</div>`).join('') : '<p class="d">As conversas ficam guardadas aqui, só neste computador.</p>';
  const box = popover(owner, rows(), { width: 340 });
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.drop) { if (CHAT.run?.talk.id === b.dataset.drop) return; const was = TALK.current, bringBack = dropTalk(b.dataset.drop); box.innerHTML = rows(); say({ icon: glyph('trash'), text: 'Conversa apagada', value: 'Desfazer', run: async () => { await openChat(); showTalk(bringBack()); } }); if (TALK.current !== was) showTalk(TALK.current); return; }
    closePopover(); showTalk(talkById(b.dataset.talk));
  };
}
function showTalk(talk) { TALK.current = talk; state.talk = talk.msgs.length ? talk.id : null; DRAFT.screen = true; CHAT.unread = false; save(); drawTalk(true); paintChips(); paintQueue(); paintAgent(); paintBusy(); $('#ask').focus(); }

function drawChat() {
  const box = $('#chat'), head = extra => `<header class="chd">${navIcon('assistant')}<h2 class="t2" id="chat-title">Assistente</h2>${extra}${button('', { icon: 'x', kind: 'gh', name: 'Fechar o assistente', data: 'id="chat-x"' })}</header>`;
  if (!CHAT.agents) box.innerHTML = `<div class="cin">${head('')}<div class="void"><i class="spin"></i><p>Procurando os agentes deste computador</p></div></div>`;
  else if (!CHAT.agents.length) {
    box.innerHTML = `<div class="cin">${head('')}${empty('Conecte um agente', `O assistente usa o ${extLink('https://code.claude.com/docs', 'Claude Code')} ou o ${extLink('https://developers.openai.com/codex', 'Codex')} da sua conta. Instale um deles e entre pelo terminal. O app não pede nem guarda chave.`, button('Procurar de novo', { icon: 'refresh', data: 'id="chat-again"' }))}</div>`;
    $('#chat-again').onclick = () => { CHAT.agents = null; openChat(); };
  } else {
    TALK.current ||= talkById(state.talk) || newTalk();
    box.innerHTML = `<div class="cin">${head(`${button('', { icon: 'k_clock', kind: 'gh', name: 'Conversas', data: 'id="chat-log" data-tip="Conversas"' })}${button('', { icon: 'edit', kind: 'gh', name: 'Nova conversa', data: 'id="chat-new" data-tip="Nova conversa"' })}`)}<div class="talk" id="talk" role="log" aria-live="off" tabindex="0"></div><button type="button" class="btn ic" id="to-end" aria-label="Ir para o fim">${glyph('down')}</button>${composerHtml()}</div>`;
    const talk = $('#talk');
    $('#chat-log').onclick = e => openHistory(e.currentTarget); $('#chat-new').onclick = () => showTalk(newTalk());
    talk.onclick = onTalkClick; talk.onscroll = () => { SCROLL.follow = talk.scrollHeight - talk.scrollTop - talk.clientHeight <= FOLLOW_WITHIN; $('#to-end').classList.toggle('show', !SCROLL.follow); };
    talk.onwheel = e => { if (e.deltaY < 0 && talk.scrollTop > 0) SCROLL.follow = false; };
    $('#to-end').onclick = () => { SCROLL.follow = true; followTalk(); };
    new ResizeObserver(() => { followTalk(); if ($('#ask')) growAsk(); }).observe(talk);
    wireComposer(); drawTalk(true);
  }
  $('#chat-x').onclick = closeChat;
}
/* below this width the assistant covers the screen instead of sitting beside it */
const CHAT_COVERS = matchMedia('(max-width: 860px)');
function closeChat() { const held = $('#chat').contains(document.activeElement); closePopover(); $('#chat').classList.add('shut'); if (held) $('#chat-open').focus(); $('#app').classList.remove('talking'); $('#chat-open').setAttribute('aria-pressed', 'false'); state.chatOpen = false; save(); }
async function openChat() {
  setChatWidth(state.chatWidth || CHAT_WIDTH.standard); $('#chat-grip').setAttribute('aria-valuenow', state.chatWidth || CHAT_WIDTH.standard);
  $('#chat').classList.remove('shut'); $('#app').classList.add('talking'); $('#chat-open').setAttribute('aria-pressed', 'true'); state.chatOpen = true; CHAT.unread = false; save();
  if (!CHAT.agents) { drawChat(); try { if (!CHOICES) await needChoices(); CHAT.agents = CHOICES?.agents || []; } catch (e) { CHAT.agents = []; complain(e); } drawChat(); }
  else if (!$('#ask')) drawChat();
  paintBusy(); followTalk(); $('#ask')?.focus();
}
const toggleChat = () => { if (chatOpen()) closeChat(); else if (D) openChat(); };
/* the screens call it when what is open changes */
function contextChanged() { if ($('#cpr-chips')) paintChips(); if (TALK.current && !TALK.current.msgs.length) drawTalk(); }

(() => {
  const grip = $('#chat-grip'), set = px => { state.chatWidth = Math.max(CHAT_WIDTH.min, Math.min(CHAT_WIDTH.max, px)); setChatWidth(state.chatWidth); grip.setAttribute('aria-valuenow', state.chatWidth); };
  grip.onpointerdown = e => { grip.setPointerCapture(e.pointerId); $('#app').classList.add('sizing'); grip.onpointermove = m => set(innerWidth - m.clientX - 8); };
  grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = null; $('#app').classList.remove('sizing'); save(); };
  grip.ondblclick = () => { set(CHAT_WIDTH.standard); save(); };
  grip.onkeydown = e => { const by = { ArrowLeft: 20, ArrowRight: -20 }[e.key]; if (by) { set((state.chatWidth || CHAT_WIDTH.standard) + by); save(); } };
})();
