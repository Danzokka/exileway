/* panel on the right: header, conversation and composer */
const CHAT_WIDTH = { standard: 420, min: 360, max: 640 };
const FOLLOW_WITHIN = 40, REVEAL_MS = 250;
const NODES = new WeakMap(), OPEN_WORK = new WeakSet();
const SCROLL = { follow: true, frame: 0 };
const chatOpen = () => !$('#chat').classList.contains('shut');
const setChatWidth = px => { $('#app').style.setProperty('--chat', `${px}px`); };

const SCREEN_ASKS = { leveling: 'k_node', gear: 'm_arm', gems: 'm_level', tree: 'k_node', atlas: 'm_all', lab: 'k_up', compare: 'm_arm' };
function starters() {
  const spirit = D.base.SpiritUnreserved, low = ELEMENTS().map(([k, l]) => [l, D.base[`${k}Resist`]]).filter(([, v]) => v < RESIST_CAP).sort((a, b) => a[1] - b[1])[0];
  const screen = ROUTE.id, here = SCREEN_ASKS[screen] && [SCREEN_ASKS[screen], tr(`assistantPanel.title_${screen}`), tr(`assistantPanel.note_${screen}`), tr(`assistantPanel.ask_${screen}`)];
  const resist = low && { element: low[0].toLowerCase(), percent: fmt(low[1]) };
  return [here, spirit < 0 && ['k_spirit', tr('assistantComposer.title_spirit'), tr('assistantPanel.over_spirit', { amount: fmt(-spirit) }), tr('assistantComposer.ask_spirit')], ['k_dps', tr('assistantPanel.my_damage'), tr('assistantPanel.my_damage_note'), tr('assistantComposer.ask_damage')],
    low && ['k_ehp', tr('assistantPanel.resist', resist), tr('assistantPanel.resist_note', resist), tr('assistantPanel.resist_ask', resist)], ['search', tr('assistantComposer.title_buy'), tr('assistantPanel.buy_note'), tr('assistantComposer.ask_buy')]].filter(Boolean).slice(0, 4);
}
/* the first suggestion stands out, the others are a list */
const leadAsk = ([icon, title, note, ask]) => `<button type="button" class="lead" data-ask="${esc(ask)}">${glyph(icon).replace('class="g"', 'class="g lk"')}<span><b>${esc(title)}</b><small>${esc(note)}</small></span>${glyph('right')}</button>`;
const emptyTalk = () => `<div class="hello"><h2>${tr('assistantPanel.hello')}</h2>${D ? leadAsk(starters()[0]) : ''}<div class="hi">${D ? starters().slice(1).map(([icon, title, note, ask]) => `<button type="button" data-ask="${esc(ask)}">${glyph(icon)}<span><b>${esc(title)}</b><small>${esc(note)}</small></span></button>`).join('') : ''}</div><p class="pre">${agentMark(agent().agent)}<span>${tr('assistantPanel.privacy', { name: esc(agent().name) })}</span></p></div>`;

/* messages */
const chipRow = chips => chips?.length ? `<div class="chips">${chips.map(c => `<span class="cp">${c.kind === 'gem' ? gemPic(c.label) : itemPic(c.label)}<span class="t2">${esc(chipName(c))}</span></span>`).join('')}</div>` : '';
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
  if (live) return waiting ? `<p class="think"><i class="spin"></i><span>${tr('assistantPanel.thinking')}</span></p>` : '';
  const took = m.ms ? clock(Math.max(1, Math.round(m.ms / 1000))) : '', text = m.parts.some(p => p.kind === 'text');
  return `${m.error && !(m.limited && CHAT.limit) ? `<p class="fail" role="alert">${glyph('x')}<span>${esc(errorText(m.error))}</span></p>` : ''}${usedHtml(m)}<div class="foot">${took ? `<span class="d">${tr(m.stopped ? 'assistantPanel.stopped_after' : 'assistantPanel.took', { time: took })}</span>` : ''}<span class="sp"></span>${text ? button('', { icon: 'copy', kind: 'gh', name: tr('assistantPanel.copy_answer'), data: `data-m="copy" data-tip="${tr('assistantPanel.copy')}"` }) : ''}${button('', { icon: 'refresh', kind: 'gh', name: tr('assistantPanel.ask_again'), data: `data-m="again" data-tip="${tr('assistantPanel.ask_again')}"` })}</div>`;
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
  $('#chat-title').textContent = title || tr('shell.assistant');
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
  const rows = () => state.talks.length ? state.talks.map((t, i, all) => `${i && ago(all[i - 1].at) === ago(t.at) ? '' : `<small class="ph">${capital(ago(t.at))}</small>`}<div class="hrow"><button type="button" data-talk="${t.id}" ${t === TALK.current ? 'aria-current="true"' : ''}>${agentMark(t.agent)}<span class="t2">${esc(t.title || tr('assistantPanel.untitled'))}</span><small>${CHAT.run?.talk === t ? tr('assistantPanel.working') : new Date(t.at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}</small></button>${button('', { icon: 'trash', kind: 'gh', name: tr('assistantPanel.erase_talk', { name: esc(t.title || tr('assistantPanel.untitled')) }), data: `data-drop="${t.id}"${CHAT.run?.talk === t ? ' disabled' : ''}` })}</div>`).join('') : `<p class="d">${tr('assistantPanel.no_talks')}</p>`;
  const box = popover(owner, rows(), { width: 340 });
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.drop) { if (CHAT.run?.talk.id === b.dataset.drop) return; const was = TALK.current, bringBack = dropTalk(b.dataset.drop); box.innerHTML = rows(); say({ icon: glyph('trash'), text: tr('assistantPanel.talk_erased'), value: tr('common.undo'), run: async () => { await openChat(); showTalk(bringBack()); } }); if (TALK.current !== was) showTalk(TALK.current); return; }
    closePopover(); showTalk(talkById(b.dataset.talk));
  };
}
function showTalk(talk) { TALK.current = talk; state.talk = talk.msgs.length ? talk.id : null; DRAFT.screen = true; CHAT.unread = false; save(); drawTalk(true); paintChips(); paintQueue(); paintAgent(); paintBusy(); $('#ask').focus(); }

function drawChat() {
  const box = $('#chat'), head = extra => `<header class="chd">${navIcon('assistant')}<h2 class="t2" id="chat-title">${tr('shell.assistant')}</h2>${extra}${button('', { icon: 'x', kind: 'gh', name: tr('assistantPanel.close'), data: 'id="chat-x"' })}</header>`;
  if (!CHAT.agents) box.innerHTML = `<div class="cin">${head('')}<div class="void"><i class="spin"></i><p>${tr('assistantPanel.looking')}</p></div></div>`;
  else if (!CHAT.agents.length) {
    box.innerHTML = `<div class="cin">${head('')}${empty(tr('assistantPanel.connect'), tr('assistantPanel.connect_note', { claude: extLink('https://code.claude.com/docs', 'Claude Code'), codex: extLink('https://developers.openai.com/codex', 'Codex') }), button(tr('assistantPanel.look_again'), { icon: 'refresh', data: 'id="chat-again"' }))}</div>`;
    $('#chat-again').onclick = () => { CHAT.agents = null; openChat(); };
  } else {
    TALK.current ||= talkById(state.talk) || newTalk();
    box.innerHTML = `<div class="cin">${head(`${button('', { icon: 'k_clock', kind: 'gh', name: tr('assistantPanel.talks'), data: `id="chat-log" data-tip="${tr('assistantPanel.talks')}"` })}${button('', { icon: 'edit', kind: 'gh', name: tr('assistantPanel.new_talk'), data: `id="chat-new" data-tip="${tr('assistantPanel.new_talk')}"` })}`)}<div class="talk" id="talk" role="log" aria-live="off" tabindex="0"></div><button type="button" class="btn ic" id="to-end" aria-label="${tr('assistantPanel.to_end')}">${glyph('down')}</button>${composerHtml()}</div>`;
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
