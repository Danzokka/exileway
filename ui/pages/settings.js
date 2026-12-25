const UPDATE = { state: null, error: '', busy: '' };
/* the date of the save tells an old character from today's */
const ago = ms => { const days = Math.round((Date.now() - ms) / 864e5); return days < 1 ? 'hoje' : days === 1 ? 'ontem' : `há ${days} dias`; };
const buildOptions = () => CHOICES.builds.map(b => [b.name, b.name, { icon: `<span class="big">${navIcon('character')}</span>`, end: `salvo ${ago(b.modified)}`, note: whoIs(b) }]);
const whoIs = b => b.level ? `${esc(b.class)}, nível ${b.level}` : '';
const planOptions = () => [['', 'O mais recente da sua ascendência', { icon: `<span class="big">${glyph('spark')}</span>`, note: 'O app escolhe sozinho' }], ...CHOICES.plans.map(p => [p.id, p.title, { icon: `<span class="big">${glyph('book')}</span>`, note: byAuthor(p) }])];

/* a build from a site or from another person, and the way back to Path of Building */
const importForm = () => `<div class="imp"><div class="field">${area('imp-text', { placeholder: 'Cole o link ou o código do Path of Building', label: 'Link ou código do build' })}<span class="no" id="imp-note" role="alert"></span></div><div class="acts">${button('Importar e medir', { icon: 'import', data: 'id="imp-go" disabled' })}<span class="d" style="font-size:12px">Maxroll, pobb.in, poe.ninja, pob.codes e poe2db</span></div></div>`;
function wireImport() {
  const field = $('#imp-text'), b = $('#imp-go'); if (!field) return;
  onArea('imp-text', text => { $('#imp-note').textContent = ''; b.disabled = !text.trim() || LIVE_ENGINE.collecting; });
  b.onclick = async () => {
    b.disabled = true; b.innerHTML = `${busyMark}<span>Importando</span>`; let name = '';
    try { name = await api.importBuild(field.value); await needChoices(); } catch (e) { $('#imp-note').textContent = errorText(e); field.focus(); }
    b.innerHTML = `${glyph('import')}<span>Importar e medir</span>`; b.disabled = !!name; if (!name) return;
    delete PICKED.build; say({ icon: glyph('check'), text: `${name} importado` });
    if (field.closest('#side')) closeSide();
    if (ROUTE.id === 'settings' && D) go('settings'); else if ($('#wait')) $('#wait').innerHTML = `Medindo peças, suportes e níveis. Leva um ou dois minutos.${meter(0)}`;
    recollect();
  };
}
async function toPob(b) {
  b.disabled = true;
  try { const { name, opened } = await api.sendToPob(); say({ icon: glyph('check'), text: opened ? 'Abrindo o Path of Building. Escolha o build' : 'Está na lista do Path of Building como', value: esc(name) }); } catch (e) { complain(e); }
  b.disabled = false;
}
async function copyCode() { try { await navigator.clipboard.writeText(await api.buildCode()); say({ icon: glyph('copy'), text: 'Código copiado. Cole em Import/Export, no Path of Building' }); } catch (e) { complain(e); } }

/* what was picked and not saved yet, kept while the screen is painted again */
const PICKED = {};
const KEYS = { captureKey: ['Medir um item', 'Quanto ele muda no seu personagem', 'captureWorking', 'm_arm'], craftKey: ['Ideia de craft', 'O próximo passo no item e o preço da moeda', 'craftWorking', 'lab'], tabKey: ['Ler a aba do stash', 'Uma imagem da aba aberta, lida nesta máquina', 'tabWorking', 'stash'], areaKey: ['Ver a área atual', 'Recompensas permanentes e regras de onde você está, pelo log do jogo', 'areaWorking', 'areas'] };
const FIRST_KEYS = { tabKey: 'Alt+KeyS', areaKey: 'Alt+KeyA' };
const keyRow = id => {
  const [name, note, works, icon] = KEYS[id], key = CHOICES[id], taken = key && !CHOICES[works];
  return `<div class="krow">${GLYPHS[icon] ? glyph(icon) : navIcon(icon).replace('class="nv"', 'class="g"')}<span><b>${name}</b><small class="${taken ? 'no' : 'm'}" role="status" data-note="${id}">${taken ? 'Outro programa já usa esse atalho. Escolha outro.' : note}</small></span><button type="button" class="keybtn" data-key="${id}" aria-label="Trocar o atalho de ${name.toLowerCase()}">${key ? keyCaps(key) : '<span>Escolher teclas</span>'}</button><button type="button" role="switch" aria-checked="${!!key}" aria-label="Atalho de ${name.toLowerCase()}" data-off="${id}"><span class="swt" style="display:block"><i></i></span></button></div>`;
};
const MAX_OTHERS = 3;
const otherBuilds = () => CHOICES.settings.otherBuilds;
const freeBuilds = () => buildOptions().filter(([name]) => name !== CHOICES.active && !otherBuilds().includes(name));
const otherRow = name => { const build = CHOICES.builds.find(b => b.name === name), note = name === CHOICES.active ? 'Em uso agora, já é o principal do cartão' : build ? whoIs(build) : 'O build não está mais no Path of Building'; return `<div class="krow">${navIcon('character').replace('class="nv"', 'class="g"')}<span><b class="t2">${esc(name)}</b><small class="m">${note}</small></span><span></span>${button('', { icon: 'x', kind: 'gh', name: `Tirar ${esc(name)} do cartão`, data: `data-other="${esc(name)}"` })}</div>`; };
const othersBox = () => `<div id="others">${otherBuilds().map(otherRow).join('')}</div>${otherBuilds().length < MAX_OTHERS && freeBuilds().length ? `<div class="acts">${button('Adicionar personagem', { icon: 'plus', id: 'add-other', data: 'aria-haspopup="listbox"' })}</div>` : otherBuilds().length ? '' : '<p class="m">Nenhum outro personagem salvo.</p>'}<p class="m" style="font-size:12px">Usa um segundo motor, de 300 a 750 MB de memória. Ele abre na primeira medição e fecha depois de 2 minutos parado.</p>`;
async function saveOthers(list) {
  try { await api.choose({ ...CHOICES.settings, otherBuilds: list }); } catch (e) { return complain(e); }
  await go('settings'); ($('#add-other') || $('#others button'))?.focus();
}
const section_ = (icon, title, note, body) => `<section class="set"><div><h2>${GLYPHS[icon] ? glyph(icon) : navIcon(icon).replace('class="nv"', 'class="g"')}${title}</h2>${note ? `<p>${note}</p>` : ''}</div><div class="stack">${body}</div></section>`;
const shortVersion = text => String(text).match(/\d+(\.\d+)+/)?.[0] || text;
const agentRow = (a, on, extra = '') => `<button type="button" class="acct" role="radio" aria-checked="${on}" data-agent="${esc(a.agent)}">${agentMark(a.agent)}<span><b>${esc(a.name)}</b><small>versão ${esc(shortVersion(a.version))}</small></span>${on ? tag('check', 'em uso', 'ok') : extra}</button>`;
const PRIVACY = () => [['lock', 'O personagem, o stash, os builds guardados, o histórico e a lista de desejos ficam nesta máquina. Só vão junto das perguntas que você faz ao assistente, e fora o personagem dá para desligar cada um.'], ['globe', `O app baixa preços do ${extLink('https://poe.ninja/poe2', 'poe.ninja')}, ícones do ${extLink('https://poe2db.tw', 'poe2db')}, o build do link que você colar e as próprias atualizações.`], ['computer', 'As contas são do Path of Building Community. O item e a aba do stash só são lidos quando você aperta um atalho. A imagem da aba não é salva nem enviada. E o log do jogo, só se você permitir.']];

PAGES.settings = {
  title: 'Configurações', need: needChoices, top: () => '<span class="sp"></span>',
  html() {
    if (!CHOICES) return empty('Abra pelo aplicativo', 'As configurações só existem no app instalado.');
    const c = CHOICES, used = c.agents.find(a => a.agent === state.agent)?.agent || c.agents[0]?.agent;
    return `<div class="body-sets">${section_('character', 'Personagem', 'O build que o app mede, salvo no seu Path of Building.', `${select('set-build', buildOptions(), PICKED.build ?? c.active, { label: 'Build', full: true })}<div class="acts">${button('Abrir no Path of Building', { icon: 'ext', data: 'id="to-pob"' })}${button('Copiar o código', { icon: 'copy', kind: 'gh', data: 'id="copy-code"' })}</div>`)}
      ${section_('import', 'Importar', 'Traga um personagem por link ou código. O login da conta do jogo fica no Path of Building: a GGG não está liberando aplicativos novos.', importForm())}
      ${section_('book', 'Guia', 'A build que você segue. Ela aparece na Trilha e na Árvore.', `${select('set-plan', planOptions(), PICKED.plan ?? (c.settings.plan || ''), { label: 'Guia', full: true })}<div class="acts">${button('Enviar arquivos', { icon: 'import', data: 'data-guide' })}${button('Builds guardados', { icon: 'book', kind: 'gh', data: 'data-go="library"' })}${button('Como trazer outro guia', { icon: 'down', kind: 'gh', data: 'id="guide-how" aria-expanded="false" ' })}</div><div id="guide-steps" hidden>${guideSteps()}</div><div class="acts" id="save-row"><button type="button" class="btn pri" id="set-save"></button><span class="m" id="save-note"></span></div>`)}
      ${section_('keys', 'Atalhos no jogo', 'Para um item, deixe o mouse nele e aperte. O app lê uma vez a cada aperto.', `<div id="keys">${Object.keys(KEYS).map(keyRow).join('')}</div>`)}
      ${section_('compare', 'Outros personagens', 'O cartão de medir um item mostra também o ganho neles. Até três.', othersBox())}
      ${section_('computer', 'Log do jogo', LOG_READS, '<div class="stack" style="gap:8px" id="game-box"></div>')}
      ${lookSection()}
      ${noticeSection()}
      ${presenceSection()}
      ${section_('spark', 'Assistente', 'Usa a conta que você já tem. O app não pede nem guarda chave.', c.agents.length ? `<div id="agents" role="radiogroup" aria-label="Agente">${c.agents.map(a => agentRow(a, a.agent === used)).join('')}</div>${modelField(c.agents.find(a => a.agent === used))}` : `<p>Nenhum agente nesta máquina. Instale o ${extLink('https://code.claude.com/docs', 'Claude Code')} ou o ${extLink('https://developers.openai.com/codex', 'Codex')} e entre na sua conta pelo terminal.</p>`) + section_('lock', 'O que o assistente pode ler', 'Só quando você pergunta, e a resposta diz o que usou. Desligar vale para as próximas leituras: o que ele já leu continua na conversa.', '<div id="shared-data"></div>')}
      ${section_('refresh', 'Atualização', '', '<div class="stack" style="gap:12px" id="update-box"></div>')}
      ${section_('lock', 'Privacidade', '', `<ul class="facts3">${PRIVACY().map(([icon, text]) => `<li>${glyph(icon)}<span>${text}</span></li>`).join('')}</ul><p class="m" style="font-size:12px">This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</p>`)}</div>`;
  },
  run(part) {
    if (!CHOICES) return;
    wireImport(); $('#to-pob').onclick = e => toPob(e.currentTarget); $('#copy-code').onclick = copyCode; if (part === 'import') $('#imp-text').focus();
    onSelect('set-build', buildOptions(), k => { PICKED.build = k; paintSave(); }); onSelect('set-plan', planOptions(), k => { PICKED.plan = k; paintSave(); });
    $('#set-save').onclick = async () => {
      try { await api.choose({ ...CHOICES.settings, build: chosen('set-build') || null, plan: chosen('set-plan') || null }); } catch (e) { return complain(e); }
      delete PICKED.build; delete PICKED.plan; recollect(); paintSave();
    };
    $('#guide-how').onclick = e => { const b = e.currentTarget, on = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', on); $('#guide-steps').hidden = !on; };
    $('#keys').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (!b.dataset.off) return recordKey(b); const id = b.dataset.off; if (CHOICES[id]) { state.lastKeys = { ...state.lastKeys, [id]: CHOICES[id] }; save(); saveKey(id, ''); } else if (state.lastKeys?.[id] || FIRST_KEYS[id]) saveKey(id, state.lastKeys?.[id] || FIRST_KEYS[id]); else recordKey($(`[data-key="${id}"]`)); };
    $('#agents')?.addEventListener('click', e => { const b = e.target.closest('[data-agent]'); if (!b) return; state.agent = b.dataset.agent; save(); if ($('#ask')) pickAgent(b.dataset.agent); go('settings'); });
    $('#agents')?.addEventListener('keydown', e => { const by = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = $$('#agents button'); if (!by) return; e.preventDefault(); const next = all[(all.indexOf(e.target.closest('button')) + by + all.length) % all.length].dataset.agent; $(`#agents [data-agent="${next}"]`).click(); setTimeout(() => $(`#agents [data-agent="${next}"]`)?.focus(), 60); });
    if ($('#set-model')) { const used = state.agent && CHOICES.agents.find(a => a.agent === state.agent) || CHOICES.agents[0]; onSelect('set-model', modelOptions(used), k => { setModel(used.agent, k); }); }
    paintPresence(); paintNotices(); wireLook();
    $('#others').onclick = e => { const b = e.target.closest('[data-other]'); if (b) saveOthers(otherBuilds().filter(name => name !== b.dataset.other)); };
    $('#add-other')?.addEventListener('click', e => openMenu(e.currentTarget, freeBuilds(), { width: 340, pick: name => saveOthers([...otherBuilds(), name]) }));
    paintGameBox(); $('#game-box').onclick = onGame;
    paintSave(); paintUpdate(); paintShared();
  }
};
const modelField = a => a?.models?.length ? `<div class="field"><span class="m">Modelo do ${esc(a.name)}</span>${select('set-model', modelOptions(a), modelOf(a.agent), { label: 'Modelo', full: true })}</div>` : '';
function paintSave() {
  const b = $('#set-save'); if (!b) return;
  const busy = LIVE_ENGINE.collecting, changed = chosen('set-build') !== CHOICES.active || chosen('set-plan') !== (CHOICES.settings.plan || '');
  $('#save-row').hidden = !busy && !changed; $('#save-note').textContent = busy ? 'Pode continuar usando o app.' : 'Leva um ou dois minutos.'; b.disabled = busy || !changed; b.innerHTML = busy ? `${busyMark}<span>Recalculando</span>` : '<span>Usar e recalcular</span>';
}
async function saveKey(id, key) {
  try { await api.choose({ ...CHOICES.settings, [id]: key }); say({ icon: glyph('check'), text: key ? 'Atalho trocado' : 'Atalho desligado', value: key ? esc(keyLabel(key)) : '' }); } catch (e) { complain(e); }
  go('settings');
}
/* the caps light up as the person holds them */
function recordKey(b) {
  if ('recording' in b.dataset) return;
  const id = b.dataset.key, note = $(`[data-note="${id}"]`), before = [b.innerHTML, note.textContent], hint = '<span>Aperte as teclas</span>';
  const caps = e => { const held = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean); b.innerHTML = held.length ? `<span class="keys">${held.map(k => `<kbd class="lit">${k}</kbd>`).join('')}<kbd>…</kbd></span>` : hint; };
  b.dataset.recording = ''; b.innerHTML = hint; note.textContent = 'Use Ctrl, Alt ou Shift com outra tecla. Esc cancela.'; b.focus();
  const stop = () => { delete b.dataset.recording; b.removeEventListener('keydown', press); b.removeEventListener('keyup', caps); b.removeEventListener('blur', cancel); };
  const cancel = () => { stop(); [b.innerHTML, note.textContent] = before; };
  const press = e => {
    if (e.key === 'Tab') return;
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') return cancel();
    if (/^(Control|Alt|AltGraph|Shift|Meta)/.test(e.key)) return caps(e);
    stop(); saveKey(id, [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.code].filter(Boolean).join('+'));
  };
  b.addEventListener('keydown', press); b.addEventListener('keyup', caps); b.addEventListener('blur', cancel);
}
function paintUpdate() {
  const box = $('#update-box'), u = UPDATE.state; if (!box) return;
  const loaded = +(UPDATE.busy.match(/\d+/)?.[0] ?? (UPDATE.busy ? 100 : 0));
  box.innerHTML = `<div class="acts"><b class="b">${u ? `Versão ${esc(u.current)}` : 'ExileWay'}</b>${u && !(UPDATE.error && !u.version) ? u.version ? tag('down', `a ${esc(u.version)} está pronta`) : tag('check', 'é a mais nova', 'ok') : UPDATE.error ? tag('warn', esc(UPDATE.error), 'wa') : tag('', 'Procurando…')}<span class="sp"></span>${u?.version ? button(esc(UPDATE.busy || 'Instalar e reabrir'), { icon: UPDATE.busy ? '' : 'down', kind: 'pri', data: `id="update-go" ${UPDATE.busy ? 'disabled' : ''}` }) : button('Procurar agora', { icon: 'refresh', data: 'id="update-check"' })}</div>${UPDATE.busy ? meter(loaded / 100) : ''}${u?.notes ? `<div class="md">${markdown(u.notes)}</div>` : ''}`;
  $('#update-go')?.addEventListener('click', installUpdate); $('#update-check')?.addEventListener('click', checkUpdate);
}
async function checkUpdate() {
  const known = UPDATE.state?.version; UPDATE.error = '';
  try { UPDATE.state = await api.updateCheck(); } catch (e) { UPDATE.error = errorText(e); }
  const fresh = UPDATE.state?.version;
  if (fresh && fresh !== known) notify('version', 1, fresh);
  paintUpdate();
}
async function installUpdate() {
  if (UPDATE.busy) return;
  UPDATE.busy = 'Baixando…'; UPDATE.error = ''; paintUpdate();
  const stop = await listen('update-progress', e => { UPDATE.busy = e.payload == null ? 'Baixando…' : e.payload < 100 ? `Baixando ${e.payload}%` : 'Instalando…'; paintUpdate(); });
  try { await api.updateInstall(); } catch (e) { complain(e); }
  stop(); UPDATE.busy = ''; paintUpdate();
}
