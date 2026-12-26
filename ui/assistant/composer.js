/* composer: text, attached context, menus of @ and /, queue and the send button */
const DRAFT = { chips: [], screen: true, recall: -1, menu: null };
/* o que estava equipado no outro build não segue na pergunta; o item copiado segue */
FORGET.push(other => { if (other) DRAFT.chips = DRAFT.chips.filter(c => c.kind === 'item'); });
const EFFORTS = () => ['low', 'standard', 'high'].map(id => [id, tr(`assistantComposer.effort_${id}`), tr(`assistantComposer.effort_note_${id}`)]);
const effortNow = () => EFFORTS().find(e => e[0] === state.effort) || EFFORTS()[1];
/* empty means the one of the account */
const modelOf = id => state.models[id] ?? '';
const modelOptions = a => [...(a?.models || []).map(m => [m.id, m.name, { note: tr(`assistantComposer.model_${m.id}`) || '' }]), ['', tr('assistantComposer.default_model'), { note: tr('assistantComposer.default_note', { name: esc(a?.name || tr('assistantComposer.default_agent')) }) }]];
const modelName = a => a?.models?.find(m => m.id === modelOf(a.agent))?.name;
function setModel(agent, id) { state.models = { ...state.models, [agent]: id }; save(); paintAgent(); }
/* [palavra depois da barra, nome, pergunta, ícone] */
const COMMANDS_CHAT = () => Object.entries({ damage: 'k_dps', defence: 'k_ehp', buy: 'search', guide: 'k_node', spirit: 'k_spirit' }).map(([id, icon]) => [tr(`assistantComposer.word_${id}`), tr(`assistantComposer.title_${id}`), tr(`assistantComposer.ask_${id}`), icon]);
const screenContext = () => { const part = $('#side:not(.shut) h2')?.textContent; return PAGES[ROUTE.id] && { page: tr(`nav.${ROUTE.id}`), part }; };
const MENTIONS = () => [
  ...Object.entries(D.gear).map(([slot, i]) => ({ kind: 'gear', group: tr('assistantComposer.equipped'), label: i.name, note: slotName(slot), icon: itemPic(i.name, i.base), body: `"${i.name}", equipped in ${slot}` })),
  ...RATED.items.filter(i => !i.error).map(i => ({ kind: 'item', group: tr('assistantComposer.copied'), label: i.title, note: slotName(i.slot), icon: itemPic(i.title, i.base), body: `"${i.title}", an item the player copied and may buy:\n${i.text}` })),
  ...D.groups.map(g => g.gems[0]).filter(Boolean).map(g => ({ kind: 'gem', group: 'Skills', label: g.name, note: tr('common.level_n', { level: g.level }), icon: gemPic(g.name), body: `the skill "${g.name}", level ${g.level}` }))
].filter((m, i, all) => all.findIndex(o => o.label === m.label) === i);

function promptOf(text, chips, screen) {
  const lines = [screen && `Open screen: ${screen.page}${screen.part ? `, with "${screen.part}" selected` : ''}`, ...chips.map(c => `Mentioned: ${c.body}`)].filter(Boolean);
  // a pasted item cannot close the block and pass for the player
  return lines.length ? `[context]\n${lines.join('\n').replace(/\[\s*\/?\s*context\s*\]/gi, '(context)')}\n[/context]\n\n${text}` : text;
}

const composerHtml = () => `<form class="cpr" id="cpr"><div class="cbn" id="cpr-note" role="status"></div><div id="cpr-queue"></div>
  <div class="cbox"><div class="chips" id="cpr-chips"></div><textarea id="ask" rows="1" spellcheck="false" aria-label="${tr('assistantComposer.question')}" aria-controls="cpr-menu"></textarea>
  <div class="cbar">${button('', { icon: 'at', kind: 'gh', name: tr('assistantComposer.mention'), data: `id="cpr-add" data-put="@" data-tip="${tr('assistantComposer.mention_tip')}"` })}${button('', { icon: 'slash', kind: 'gh', name: tr('assistantComposer.ready'), data: `id="cpr-cmd" data-put="/" data-tip="${tr('assistantComposer.ready_tip')}"` })}<button type="button" class="btn gh" id="cpr-agent" aria-haspopup="menu"></button><span class="sp"></span><span class="d ctime" id="cpr-time"></span><button type="submit" class="send" id="send"></button></div></div></form>`;

/* um item colado pode não ter nome */
const chipName = c => c.label || tr('assistantComposer.pasted_item');
function paintChips() {
  const box = $('#cpr-chips'); if (!box) return;
  const screen = DRAFT.screen && screenContext();
  box.innerHTML = (screen ? `<span class="cp" data-tip="${esc(tip(tr('assistantComposer.knows_screen'), tr('assistantComposer.knows_screen_note')))}">${navIcon(ROUTE.id)}<span class="t2">${esc(screen.part || screen.page)}</span><button type="button" data-chip="screen" aria-label="${tr('assistantComposer.drop_screen')}">${glyph('x')}</button></span>` : '')
    + DRAFT.chips.map((c, i) => `<span class="cp">${c.icon}<span class="t2">${esc(chipName(c))}</span><button type="button" data-chip="${i}" aria-label="${tr('assistantComposer.drop_chip', { name: esc(chipName(c)) })}">${glyph('x')}</button></span>`).join('');
}
function paintQueue() {
  const box = $('#cpr-queue'); if (!box) return;
  box.innerHTML = CHAT.queue.map((a, i) => a.talk !== TALK.current ? '' : `<div class="qrow${a.held ? ' held' : ''}">${glyph(a.held ? 'k_clock' : 'queue')}<span class="t2">${esc(a.text)}</span>${a.held ? `<small class="m">${tr('assistantComposer.waiting')}</small>` : ''}${button(a.held ? tr('assistantComposer.send') : tr('assistantComposer.send_now'), { kind: 'gh', data: `data-q="now" data-n="${i}"` })}${button('', { icon: 'edit', kind: 'gh', name: tr('assistantComposer.edit'), data: `data-q="edit" data-n="${i}"` })}${button('', { icon: 'x', kind: 'gh', name: a.held ? tr('common.discard') : tr('assistantComposer.unqueue'), data: `data-q="drop" data-n="${i}"` })}</div>`).join('');
}
const clock = s => s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
let ticking = 0;
/* everything that depends on an answer being in progress */
function paintBusy() {
  const mine = running(TALK.current), open = $('#chat-open'), send = $('#send');
  open.classList.toggle('busy', !!CHAT.run); open.classList.toggle('new', CHAT.unread);
  open.setAttribute('aria-label', CHAT.run ? tr('assistantComposer.working') : CHAT.unread ? tr('assistantComposer.new_answer') : tr('shell.assistant'));
  if (!send) return;
  const text = $('#ask').value.trim(), stop = mine && !text;
  send.className = `send${stop ? ' stop' : ''}`; send.disabled = !stop && !text || !!CHAT.run?.stopped && stop;
  send.setAttribute('aria-label', stop ? tr('assistantComposer.stop') : CHAT.run ? tr('assistantComposer.queue') : tr('assistantComposer.send')); send.innerHTML = stop ? '<i></i>' : glyph(CHAT.run ? 'queue' : 'up');
  $('#ask').placeholder = tr(mine ? 'assistantComposer.hint_running' : CHAT.run ? 'assistantComposer.hint_elsewhere' : TALK.current.msgs.length ? 'assistantComposer.hint_more' : 'assistantComposer.hint_first');
  clearInterval(ticking);
  const tick = () => { const box = $('#cpr-time'); if (box) box.textContent = mine && CHAT.run ? CHAT.run.stopped ? tr('assistantComposer.stopping') : clock(Math.round((Date.now() - CHAT.run.started) / 1000)) : ''; };
  tick(); if (mine) ticking = setInterval(tick, 1000);
  $('#talk')?.classList.toggle('live', !!mine); paintNote();
}
function paintNote() {
  const box = $('#cpr-note'), other = CHAT.agents.find(a => a.agent !== CHAT.limit?.agent); if (!box) return;
  const at = CHAT.limit?.at && new Date(CHAT.limit.at * 1000).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  box.innerHTML = CHAT.limit ? `<span>${tr(at ? 'assistantComposer.limit_until' : 'assistantComposer.limit', { name: esc(CHAT.agents.find(a => a.agent === CHAT.limit.agent)?.name || tr('assistantComposer.the_agent')), time: at })}</span>${other ? button(tr('assistantComposer.use_agent', { name: esc(other.name) }), { data: `data-use="${other.agent}"` }) : ''}` : '';
}
function paintAgent() {
  const box = $('#cpr-agent'), effort = effortNow();
  if (box) box.innerHTML = `${agentMark(agent().agent)}<span>${esc(modelName(agent()) || agent().name)}</span><span class="m" style="display:flex;align-items:center;gap:5px">${levelMark(EFFORTS().findIndex(e => e[0] === effort[0]) + 1)}${effort[1]}</span>${glyph('down')}`;
}
function pickAgent(id) {
  if (id === agent().agent) return;
  state.agent = id; CHAT.limit = null;
  if (TALK.current.msgs.length) { TALK.current = newTalk(); state.talk = null; }
  TALK.current.agent = id; save(); drawTalk(true); paintQueue(); paintAgent(); paintBusy();
}
function openAgentMenu(owner) {
  const html = () => { const on = agent().agent, effort = effortNow(); return `<small class="ph">${tr('settings.agent')}</small>${CHAT.agents.map(a => `<button type="button" class="apick" role="menuitemradio" aria-checked="${a.agent === on}" data-use="${esc(a.agent)}">${agentMark(a.agent)}<span><b>${esc(a.name)}</b><small>${tr('settings.version', { version: esc(shortVersion(a.version)) })}</small></span>${glyph('check')}</button>`).join('')}
    ${agent().models?.length ? `<small class="ph">${tr('settings.model')}</small><div class="mdls">${modelOptions(agent()).map(([id, name, { note }]) => `<button type="button" role="menuitemradio" aria-checked="${id === modelOf(on)}" data-model="${esc(id)}"><span><b>${esc(name)}</b><small>${note}</small></span>${glyph('check')}</button>`).join('')}</div>` : ''}
    <small class="ph">${tr('assistantComposer.effort')}</small><div class="effs">${EFFORTS().map(([k, name], i) => `<button type="button" role="menuitemradio" aria-checked="${k === effort[0]}" data-effort="${k}">${levelMark(i + 1)}${name}</button>`).join('')}</div><p class="m">${effort[2]}.${TALK.current.msgs.length && CHAT.agents.length > 1 ? ` ${tr('assistantComposer.switching')}` : ''}</p>`; };
  const box = popover(owner, html(), { width: 320 });
  box.onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('model' in b.dataset) { setModel(agent().agent, b.dataset.model); box.innerHTML = html(); $('.mdls [aria-checked=true]', box).focus({ focusVisible: false }); } else if (b.dataset.effort) { state.effort = b.dataset.effort; save(); paintAgent(); box.innerHTML = html(); $(`[data-effort="${state.effort}"]`, box).focus({ focusVisible: false }); } else { pickAgent(b.dataset.use); closePopover(true); } };
}

/* menu of @ and /, driven from the field */
function trigger() {
  const box = $('#ask'), before = box.value.slice(0, box.selectionStart), mention = before.match(/(?:^|\s)@([^@\n]{0,30})$/), command = box.value.match(/^\/(\S*)$/);
  if (command) { const q = plainText(command[1]); return { from: 0, rows: COMMANDS_CHAT().filter(([id, label]) => plainText(`${id} ${label}`).includes(q)).map(([id, label, text, icon]) => ({ icon: glyph(icon), label, note: `/${id}`, text })) }; }
  if (mention && D) { const q = plainText(mention[1]), rows = MENTIONS().filter(m => plainText(`${m.label} ${m.note}`).includes(q)); return rows.length ? { from: before.length - mention[1].length - 1, rows } : null; }
  return null;
}
function paintMenu() {
  const found = trigger(), was = DRAFT.menu; $('#cpr-menu')?.remove();
  DRAFT.menu = found?.rows.length ? { ...found, at: 0 } : null; if (!DRAFT.menu) return;
  $('.cbox').insertAdjacentHTML('beforebegin', `<ul class="menu up" id="cpr-menu" role="listbox">${found.rows.map((r, i) => `${r.group && r.group !== found.rows[i - 1]?.group ? `<li class="mgrp" role="presentation">${r.group}</li>` : ''}<li role="option" id="cm-${i}" data-n="${i}">${r.icon}<span class="t2">${esc(r.label)}</span><span class="d">${esc(r.note)}</span></li>`).join('')}</ul>`);
  moveMenu(was && was.rows.length === found.rows.length ? was.at : 0);
  $('#cpr-menu').onpointerdown = e => { const li = e.target.closest('[role=option]'); e.preventDefault(); if (li) takeMenu(+li.dataset.n); };
  $('#cpr-menu').onpointermove = e => { const li = e.target.closest('[role=option]'); if (li && +li.dataset.n !== DRAFT.menu.at) moveMenu(+li.dataset.n); };
}
function moveMenu(i) { const m = DRAFT.menu; m.at = (i + m.rows.length) % m.rows.length; $$('#cpr-menu [role=option]').forEach((li, n) => { li.classList.toggle('on', n === m.at); li.setAttribute('aria-selected', n === m.at); }); $('#cm-' + m.at).scrollIntoView({ block: 'nearest' }); $('#ask').setAttribute('aria-activedescendant', `cm-${m.at}`); }
function takeMenu(i) {
  const box = $('#ask'), { from, rows } = DRAFT.menu, row = rows[i], end = box.selectionStart;
  if (row.text) fillAsk(row.text);
  else { addChip(row); const start = box.value.slice(0, from), rest = box.value.slice(end); box.value = `${start}${row.label} ${rest.trimStart()}`; box.selectionStart = box.selectionEnd = from + row.label.length + 1; changedAsk(); }
}
/* dois itens podem ter o mesmo nome, e vale o último */
function addChip(chip) { DRAFT.chips = [...DRAFT.chips.filter(c => c.label !== chip.label), chip]; paintChips(); }
const growAsk = () => { const box = $('#ask'); box.style.height = ''; if (box.value) box.style.height = `${box.scrollHeight}px`; };
function changedAsk() { growAsk(); paintMenu(); paintBusy(); }
function fillAsk(text) { const box = $('#ask'); box.value = text; box.focus(); box.selectionStart = box.selectionEnd = text.length; changedAsk(); }

function takeDraft() {
  const text = $('#ask').value.trim(), chips = DRAFT.chips; if (!text) return null;
  const ask = draftOf(text, chips, DRAFT.screen && screenContext());
  DRAFT.chips = []; DRAFT.recall = -1; $('#ask').value = ''; paintChips(); changedAsk();
  return ask;
}
function submitAsk() {
  const ask = takeDraft();
  if (ask) putAsk(ask); else if (running(TALK.current)) stopAsk();
}
/* arrow up in an empty field brings the previous questions back */
function recall(by) {
  const asked = TALK.current.msgs.filter(m => m.role === 'user').map(m => m.text).reverse(), at = DRAFT.recall + by;
  if (at >= asked.length || at < -1) return;
  DRAFT.recall = at; fillAsk(asked[at] ?? '');
}
/* an item pasted from the game or from the trade becomes a chip */
function pasteAsk(e) { if (attachItems(e.clipboardData.getData('text/plain'))) e.preventDefault(); }
/* a pergunta fica pronta e só a pessoa envia; o que ela já escreveu continua no campo */
function attachItems(text) {
  const items = splitItems(text).filter(t => /^(Item Class|Rarity):/.test(t)); if (!items.length) return false;
  items.forEach(t => { const lines = t.split('\n').map(l => l.trim()), name = lines[lines.findIndex(l => l.startsWith('Rarity:')) + 1] || ''; addChip({ kind: 'item', label: name, icon: itemPic(name), body: `"${name || 'Pasted item'}", an item the player pasted:\n${t}` }); });
  if ($('#ask')?.value.trim() === '') fillAsk(tr(items.length > 1 ? 'assistantComposer.worth_many' : 'assistantComposer.worth_one'));
  return true;
}

function wireComposer() {
  const box = $('#ask');
  paintChips(); paintQueue(); paintAgent(); paintBusy(); growAsk();
  box.oninput = () => { DRAFT.recall = -1; changedAsk(); }; box.onpaste = pasteAsk; box.onblur = () => { $('#cpr-menu')?.remove(); DRAFT.menu = null; };
  box.onkeydown = e => {
    if (e.isComposing) return;
    const menu = DRAFT.menu, step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (menu && step) { e.preventDefault(); moveMenu(menu.at + step); }
    else if (menu && (e.key === 'Enter' || e.key === 'Tab')) { e.preventDefault(); takeMenu(menu.at); }
    else if (menu && e.key === 'Escape') { e.stopPropagation(); $('#cpr-menu').remove(); DRAFT.menu = null; }
    else if (e.key === 'Escape' && running(TALK.current)) { e.stopPropagation(); stopAsk(); }
    else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (e.ctrlKey && CHAT.run) { const ask = takeDraft(); if (ask) sendNow(ask); } else if (box.value.trim()) submitAsk(); }
    else if (step && (!box.value || DRAFT.recall >= 0)) { e.preventDefault(); recall(-step); }
  };
  $('#cpr').onsubmit = e => { e.preventDefault(); submitAsk(); };
  $('#cpr').onclick = e => {
    const b = e.target.closest('button'); if (!b) { if (e.target.closest('.cbox') && e.target !== box) box.focus(); return; }
    if (b.dataset.chip === 'screen') { DRAFT.screen = false; paintChips(); } else if (b.dataset.chip) { DRAFT.chips.splice(+b.dataset.chip, 1); paintChips(); }
    else if (b.dataset.use) pickAgent(b.dataset.use);
    else if (b.id === 'cpr-agent') openAgentMenu(b);
    else if (b.id === 'cpr-cmd') { if (!box.value.trim()) { box.value = '/'; box.focus(); changedAsk(); } else say({ icon: glyph('slash'), text: tr('assistantComposer.ready_empty') }, { log: false }); }
    else if (b.id === 'cpr-add') { box.focus(); const at = box.selectionStart, gap = at && !/\s$/.test(box.value.slice(0, at)) ? ' ' : ''; box.setRangeText(`${gap}@`, at, box.selectionEnd, 'end'); changedAsk(); }
    else if (b.dataset.q) {
      const ask = CHAT.queue[+b.dataset.n];
      if (b.dataset.q === 'now') return sendNow(ask);
      // what was being written takes the place of the question being edited
      const draft = b.dataset.q === 'edit' ? takeDraft() : null; if (draft) draft.held = ask.held;
      CHAT.queue.splice(+b.dataset.n, 1, ...draft ? [draft] : []); paintQueue();
      if (b.dataset.q === 'edit') { DRAFT.chips = ask.chips; paintChips(); fillAsk(ask.text); }
    }
  };
}
