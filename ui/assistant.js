/* assistant: a panel on the right that stays open while the screens change */
const CHAT = { busy: false, agents: null, listening: false, frame: 0 };
const ASKS = ['O que mais trava o meu dano hoje?', 'O que eu compro primeiro com 10 chaos?', 'Compare o meu personagem com a build que eu sigo'];
const MAX_MESSAGES = 40;

/* minimal Markdown: the text is escaped first, and only https becomes a link */
function markdown(source) {
  const inline = t => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const BLOCK = /^(```|#{1,4}\s|\s*[-*]\s|\s*\d+[.)]\s|\s*\|)/, out = [], lines = source.split('\n'); let i = 0;
  const take = test => { const got = []; while (i < lines.length && test(lines[i])) got.push(lines[i++]); return got; };
  const list = (tag, mark) => `<${tag}>${take(x => mark.test(x)).map(x => `<li>${inline(x.replace(mark, ''))}</li>`).join('')}</${tag}>`;
  while (i < lines.length) {
    const line = lines[i];
    if (/^```/.test(line)) { i++; out.push(`<pre>${esc(take(x => !/^```/.test(x)).join('\n'))}</pre>`); i++; }
    else if (/^\s*\|/.test(line)) {
      const rows = take(x => /^\s*\|/.test(x)).filter(r => !/^\s*\|[\s:|-]+\|?\s*$/.test(r)).map(r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim())));
      if (rows.length) out.push(`<div style="overflow-x:auto"><table><thead><tr>${rows[0].map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
    }
    else if (/^#{1,4}\s/.test(line)) { out.push(`<h3>${inline(line.replace(/^#+\s/, ''))}</h3>`); i++; }
    else if (/^\s*[-*]\s/.test(line)) out.push(list('ul', /^\s*[-*]\s/));
    else if (/^\s*\d+[.)]\s/.test(line)) out.push(list('ol', /^\s*\d+[.)]\s/));
    else if (!line.trim()) i++;
    else { const text = take(x => x.trim() && !BLOCK.test(x)); out.push(`<p>${inline(text.length ? text.join(' ') : lines[i++])}</p>`); }
  }
  return out.join('');
}

const agent = () => CHAT.agents?.find(a => a.agent === state.chat.agent) || CHAT.agents?.[0];
const chatOpen = () => !$('#chat').classList.contains('shut');
function closeChat() { $('#chat').classList.add('shut'); markChat(); }
const markChat = () => $$('[data-chat]').forEach(b => b.setAttribute('aria-pressed', chatOpen()));
async function openChat() {
  closeSide(); $('#chat').classList.remove('shut'); $('#nav .new')?.remove(); markChat();
  if (!CHAT.agents) { $('#chat').innerHTML = `<div>${sideHead('Assistente')}</div>`; try { await needChoices(); CHAT.agents = CHOICES?.agents || []; } catch (e) { CHAT.agents = null; complain(e); } }
  drawChat();
}
const toggleChat = () => chatOpen() ? closeChat() : openChat();

function drawChat() {
  const box = $('#chat'), a = agent();
  if (!a) {
    box.innerHTML = `<div>${sideHead('Assistente')}${empty('Nenhum agente encontrado', `Instale o ${extLink('https://code.claude.com/docs', 'Claude Code')} ou o ${extLink('https://developers.openai.com/codex', 'Codex')} e entre na sua conta pelo terminal. O app não pede nem guarda chave.`, button('Procurar de novo', { icon: 'refresh', data: 'id="chat-again"' }))}</div>`;
    $('#chat-again').onclick = () => { CHAT.agents = null; openChat(); };
  } else {
    const options = CHAT.agents.map(x => [x.agent, x.name]);
    box.innerHTML = `<div><div class="hd">${options.length > 1 ? select('chat-agent', options, a.agent, { label: 'Agente' }) : esc(a.name)}<span class="sp"></span>${button('Nova conversa', { kind: 'gh', data: 'id="chat-new"' })}${button('', { icon: 'x', kind: 'gh', name: 'Fechar', data: 'data-close' })}</div><div class="talk" id="talk" aria-live="polite"></div><div class="askb">${area('ask', { placeholder: 'Pergunte sobre a build, um item ou uma mecânica', label: 'Pergunta' })}${button('Enviar', { kind: 'pri', data: 'id="send"' })}</div></div>`;
    if (options.length > 1) onSelect('chat-agent', options, k => { state.chat = { session: null, agent: k, msgs: [] }; save(); drawChat(); });
    $('#chat-new').onclick = () => { if (CHAT.busy) api.stop(); state.chat = { ...state.chat, session: null, msgs: [] }; save(); paintTalk(); };
    onArea('ask');
    const send = () => { const q = $('#ask'), text = q.value; if (!CHAT.busy) { q.value = ''; q.dispatchEvent(new Event('input')); } sendChat(text); };
    $('#send').onclick = send;
    $('#ask').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!CHAT.busy) send(); } };
    paintTalk(true); $('#ask').focus();
  }
  $('[data-close]', box).onclick = closeChat;
}
function paintTalk(end) {
  const talk = $('#talk'); if (!talk) return;
  const follow = end || talk.scrollHeight - talk.scrollTop - talk.clientHeight < 80;
  talk.innerHTML = state.chat.msgs.map(m => m.role === 'user' ? `<div class="me">${esc(m.text)}</div>` : `<div class="ans">${m.tools.length ? `<ul class="did">${m.tools.map((t, i) => `<li class="${m.open && i === m.tools.length - 1 ? 'on' : ''}">${esc(t)}</li>`).join('')}</ul>` : ''}${markdown(m.parts.filter(Boolean).join('\n\n'))}${m.open && !m.tools.length && !m.parts.some(Boolean) ? '<p class="d">Pensando…</p>' : ''}${m.error ? `<p class="no" role="alert">${esc(m.error)}</p>` : ''}</div>`).join('')
    || `<p class="m">Pesquisa builds e itens e faz as contas no seu Path of Building. A pergunta e os dados do personagem vão para a sua conta do ${esc(agent().name)}.</p><div class="asks">${ASKS.map(q => `<button type="button" class="btn">${q}</button>`).join('')}</div>`;
  $$('.asks .btn', talk).forEach(b => { b.onclick = () => sendChat(b.textContent); });
  const send = $('#send'); $('span', send).textContent = CHAT.busy ? 'Parar' : 'Enviar'; send.classList.toggle('pri', !CHAT.busy);
  if (follow) talk.scrollTop = talk.scrollHeight;
}
/* the last piece is provisional: the complete message replaces it */
function onAnswer({ payload: e }) {
  const m = state.chat.msgs.at(-1); if (!m?.open) return;
  if (e.kind === 'session') state.chat.session = e.value;
  else if (e.kind === 'tool') m.tools.push(toolText(e.value));
  else if (e.kind === 'delta') { m.draft = (m.draft || '') + e.value; m.parts[m.done] = m.draft; }
  else if (e.kind === 'text') { m.parts[m.done++] = e.value; m.draft = ''; }
  else if (e.kind === 'failed') m.error = errorText(e.value);
  CHAT.frame ||= requestAnimationFrame(() => { CHAT.frame = 0; paintTalk(); });
}
async function sendChat(text) {
  if (CHAT.busy) return api.stop();
  text = text.trim(); if (!text) return;
  if (!CHAT.listening) { CHAT.listening = true; await listen('assistant-event', onAnswer); }
  const m = { role: 'agent', tools: [], parts: [], done: 0, open: true };
  state.chat.msgs.push({ role: 'user', text }, m); CHAT.busy = true; paintTalk(true);
  try { await api.ask(agent().agent, text, state.chat.session); } catch (e) { m.error ||= errorText(e); }
  delete m.open; delete m.draft; CHAT.busy = false;
  state.chat.msgs = state.chat.msgs.slice(-MAX_MESSAGES); save(); paintTalk();
  if (!chatOpen()) { say({ icon: glyph('spark'), text: 'O assistente respondeu', value: 'Ler', run: openChat }); $('#nav [data-chat]')?.insertAdjacentHTML('beforeend', '<i class="new"></i>'); }
}
