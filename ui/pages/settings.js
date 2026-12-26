const UPDATE = { state: null, error: '', busy: '' };
/* the date of the save tells an old character from today's */
const ago = ms => { const days = Math.round((Date.now() - ms) / 864e5); return days < 1 ? tr('settings.today') : days === 1 ? tr('settings.yesterday') : tr('settings.days_ago', { days }); };
const buildOptions = () => CHOICES.builds.map(b => [b.name, b.name, { icon: `<span class="big">${navIcon('character')}</span>`, end: tr('settings.saved', { ago: ago(b.modified) }), note: whoIs(b) }]);
const whoIs = b => b.level ? tr('common.class_level', { name: esc(b.class), level: b.level }) : '';
const planOptions = () => [['', tr('settings.latest_plan'), { icon: `<span class="big">${glyph('spark')}</span>`, note: tr('settings.latest_plan_note') }], ...CHOICES.plans.map(p => [p.id, p.title, { icon: `<span class="big">${glyph('book')}</span>`, note: byAuthor(p) }])];

/* a build from a site or from another person, and the way back to Path of Building */
const importForm = () => `<div class="imp"><div class="field">${area('imp-text', { placeholder: tr('settings.paste_hint'), label: tr('settings.paste_label') })}<span class="no" id="imp-note" role="alert"></span></div><div class="acts">${button(tr('settings.import_go'), { icon: 'import', data: 'id="imp-go" disabled' })}<span class="d" style="font-size:12px">${tr('settings.import_sites')}</span></div></div>`;
function wireImport() {
  const field = $('#imp-text'), b = $('#imp-go'); if (!field) return;
  onArea('imp-text', text => { $('#imp-note').textContent = ''; b.disabled = !text.trim() || LIVE_ENGINE.collecting; });
  b.onclick = async () => {
    b.disabled = true; b.innerHTML = `${busyMark}<span>${tr('settings.importing')}</span>`; let name = '';
    try { name = await api.importBuild(field.value); await needChoices(); } catch (e) { $('#imp-note').textContent = errorText(e); field.focus(); }
    b.innerHTML = `${glyph('import')}<span>${tr('settings.import_go')}</span>`; b.disabled = !!name; if (!name) return;
    delete PICKED.build; say({ icon: glyph('check'), text: tr('settings.imported', { name }) });
    if (IN_EXAMPLE) return leaveExample(name);
    if (field.closest('#side')) closeSide();
    if (ROUTE.id === 'settings' && D) go('settings'); else if ($('#wait')) $('#wait').innerHTML = `${tr('settings.measuring')}${meter(0)}`;
    recollect();
  };
}
async function toPob(b) {
  b.disabled = true;
  try { const { name, opened } = await api.sendToPob(); say({ icon: glyph('check'), text: tr(opened ? 'settings.pob_opening' : 'settings.pob_listed'), value: esc(name) }); } catch (e) { complain(e); }
  b.disabled = false;
}
async function copyCode() { try { await navigator.clipboard.writeText(await api.buildCode()); say({ icon: glyph('copy'), text: tr('settings.code_copied') }); } catch (e) { complain(e); } }

/* what was picked and not saved yet, kept while the screen is painted again */
const PICKED = {};
const KEYS = { captureKey: ['captureWorking', 'm_arm'], craftKey: ['craftWorking', 'lab'], tabKey: ['tabWorking', 'stash'], areaKey: ['areaWorking', 'areas'] };
const FIRST_KEYS = { tabKey: 'Alt+KeyS', areaKey: 'Alt+KeyA' };
const keyRow = id => {
  const [works, icon] = KEYS[id], name = tr(`settings.name_${id}`), key = CHOICES[id], taken = key && !CHOICES[works];
  return `<div class="krow">${GLYPHS[icon] ? glyph(icon) : navIcon(icon).replace('class="nv"', 'class="g"')}<span><b>${name}</b><small class="${taken ? 'no' : 'm'}" role="status" data-note="${id}">${taken ? tr('settings.key_taken') : tr(`settings.note_${id}`)}</small></span><button type="button" class="keybtn" data-key="${id}" aria-label="${tr('settings.key_change', { name: name.toLowerCase() })}">${key ? keyCaps(key) : `<span>${tr('settings.key_pick')}</span>`}</button><button type="button" role="switch" aria-checked="${!!key}" aria-label="${tr('settings.key_of', { name: name.toLowerCase() })}" data-off="${id}"><span class="swt" style="display:block"><i></i></span></button></div>`;
};
const MAX_OTHERS = 3;
const otherBuilds = () => CHOICES.settings.otherBuilds;
const freeBuilds = () => buildOptions().filter(([name]) => name !== CHOICES.active && !otherBuilds().includes(name));
const otherRow = name => { const build = CHOICES.builds.find(b => b.name === name), note = name === CHOICES.active ? tr('settings.other_active') : build ? whoIs(build) : tr('settings.other_gone'); return `<div class="krow">${navIcon('character').replace('class="nv"', 'class="g"')}<span><b class="t2">${esc(name)}</b><small class="m">${note}</small></span><span></span>${button('', { icon: 'x', kind: 'gh', name: tr('settings.other_drop', { name: esc(name) }), data: `data-other="${esc(name)}"` })}</div>`; };
const othersBox = () => `<div id="others">${otherBuilds().map(otherRow).join('')}</div>${otherBuilds().length < MAX_OTHERS && freeBuilds().length ? `<div class="acts">${button(tr('settings.other_add'), { icon: 'plus', id: 'add-other', data: 'aria-haspopup="listbox"' })}</div>` : otherBuilds().length ? '' : `<p class="m">${tr('settings.other_none')}</p>`}<p class="m" style="font-size:12px">${tr('settings.other_cost')}</p>`;
async function saveOthers(list) {
  try { await api.choose({ otherBuilds: list }); } catch (e) { return complain(e); }
  await go('settings'); ($('#add-other') || $('#others button'))?.focus();
}
const section_ = (icon, title, note, body) => `<section class="set"><div><h2>${GLYPHS[icon] ? glyph(icon) : navIcon(icon).replace('class="nv"', 'class="g"')}${title}</h2>${note ? `<p>${note}</p>` : ''}</div><div class="stack">${body}</div></section>`;
const shortVersion = text => String(text).match(/\d+(\.\d+)+/)?.[0] || text;
const agentRow = (a, on, extra = '') => `<button type="button" class="acct" role="radio" aria-checked="${on}" data-agent="${esc(a.agent)}">${agentMark(a.agent)}<span><b>${esc(a.name)}</b><small>${tr('settings.version', { version: esc(shortVersion(a.version)) })}</small></span>${on ? tag('check', tr('settings.in_use'), 'ok') : extra}</button>`;
const PRIVACY = () => [['lock', tr('settings.privacy_local')], ['globe', tr('settings.privacy_net', { ninja: extLink('https://poe.ninja/poe2', 'poe.ninja'), db: extLink('https://poe2db.tw', 'poe2db') })], ['computer', tr('settings.privacy_reads')]];

PAGES.settings = {
  need: needChoices, top: () => '<span class="sp"></span>',
  html() {
    if (!CHOICES) return empty(tr('common.open_app'), tr('settings.only_app'));
    const c = CHOICES, used = c.agents.find(a => a.agent === state.agent)?.agent || c.agents[0]?.agent;
    return `<div class="body-sets">${section_('character', tr('settings.character'), tr('settings.character_note'), `${select('set-build', buildOptions(), PICKED.build ?? c.active, { label: 'Build', full: true })}<div class="acts">${button(tr('settings.open_in_pob'), { icon: 'ext', data: 'id="to-pob"' })}${button(tr('settings.copy_code'), { icon: 'copy', kind: 'gh', data: 'id="copy-code"' })}</div>`)}
      ${section_('import', tr('common.import'), tr('settings.import_note'), importForm())}
      ${section_('book', tr('settings.guide'), tr('settings.guide_note'), `${select('set-plan', planOptions(), PICKED.plan ?? (c.settings.plan || ''), { label: tr('settings.guide'), full: true })}<div class="acts">${button(tr('settings.guide_send'), { icon: 'import', data: 'data-guide' })}${button(tr('nav.library'), { icon: 'book', kind: 'gh', data: 'data-go="library"' })}${button(tr('settings.guide_how'), { icon: 'down', kind: 'gh', data: 'id="guide-how" aria-expanded="false" ' })}</div><div id="guide-steps" hidden>${guideSteps()}</div><div class="acts" id="save-row"><button type="button" class="btn pri" id="set-save"></button><span class="m" id="save-note"></span></div>`)}
      ${section_('keys', tr('settings.keys'), tr('settings.keys_note'), `<div id="keys">${Object.keys(KEYS).map(keyRow).join('')}</div>`)}
      ${section_('compare', tr('settings.others'), tr('settings.others_note'), othersBox())}
      ${section_('computer', tr('settings.log'), LOG_READS(), '<div class="stack" style="gap:8px" id="game-box"></div>')}
      ${lookSection()}
      ${section_('k_node', tr('tour.title'), tr('tour.settings_note'), `<div class="acts">${button(tr('tour.open'), { icon: 'right', id: 'tour-open' })}</div>`)}
      ${shopSection()}
      ${noticeSection()}
      ${patchSection()}
      ${presenceSection()}
      ${section_('spark', tr('shell.assistant'), tr('settings.assistant_note'), c.agents.length ? `<div id="agents" role="radiogroup" aria-label="${tr('settings.agent')}">${c.agents.map(a => agentRow(a, a.agent === used)).join('')}</div>${modelField(c.agents.find(a => a.agent === used))}` : `<p>${tr('settings.no_agent', { claude: extLink('https://code.claude.com/docs', 'Claude Code'), codex: extLink('https://developers.openai.com/codex', 'Codex') })}</p>`) + section_('lock', tr('settings.shared'), tr('settings.shared_note'), '<div id="shared-data"></div>')}
      ${section_('refresh', tr('settings.update'), '', '<div class="stack" style="gap:12px" id="update-box"></div>')}
      ${section_('lock', tr('settings.privacy'), '', `<ul class="facts3">${PRIVACY().map(([icon, text]) => `<li>${glyph(icon)}<span>${text}</span></li>`).join('')}</ul><p class="m" style="font-size:12px">This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</p>`)}</div>`;
  },
  run(part) {
    if (!CHOICES) return;
    wireImport(); $('#to-pob').onclick = e => toPob(e.currentTarget); $('#copy-code').onclick = copyCode; if (part === 'import') $('#imp-text').focus();
    onSelect('set-build', buildOptions(), k => { PICKED.build = k; paintSave(); }); onSelect('set-plan', planOptions(), k => { PICKED.plan = k; paintSave(); });
    $('#set-save').onclick = async () => {
      try { await api.choose({ build: chosen('set-build') || null, plan: chosen('set-plan') || null }); } catch (e) { return complain(e); }
      delete PICKED.build; delete PICKED.plan; recollect(); paintSave();
    };
    $('#guide-how').onclick = e => { const b = e.currentTarget, on = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', on); $('#guide-steps').hidden = !on; };
    $('#keys').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (!b.dataset.off) return recordKey(b); const id = b.dataset.off; if (CHOICES[id]) { state.lastKeys = { ...state.lastKeys, [id]: CHOICES[id] }; save(); saveKey(id, ''); } else if (state.lastKeys?.[id] || FIRST_KEYS[id]) saveKey(id, state.lastKeys?.[id] || FIRST_KEYS[id]); else recordKey($(`[data-key="${id}"]`)); };
    $('#agents')?.addEventListener('click', e => { const b = e.target.closest('[data-agent]'); if (!b) return; state.agent = b.dataset.agent; save(); if ($('#ask')) pickAgent(b.dataset.agent); go('settings'); });
    $('#agents')?.addEventListener('keydown', e => { const by = { ArrowDown: 1, ArrowUp: -1 }[e.key], all = $$('#agents button'); if (!by) return; e.preventDefault(); const next = all[(all.indexOf(e.target.closest('button')) + by + all.length) % all.length].dataset.agent; $(`#agents [data-agent="${next}"]`).click(); setTimeout(() => $(`#agents [data-agent="${next}"]`)?.focus(), 60); });
    if ($('#set-model')) { const used = state.agent && CHOICES.agents.find(a => a.agent === state.agent) || CHOICES.agents[0]; onSelect('set-model', modelOptions(used), k => { setModel(used.agent, k); }); }
    paintPresence(); paintNotices(); wirePatchSection(); paintShopBox(); wireLook(); $('#tour-open').onclick = startTour;
    $('#others').onclick = e => { const b = e.target.closest('[data-other]'); if (b) saveOthers(otherBuilds().filter(name => name !== b.dataset.other)); };
    $('#add-other')?.addEventListener('click', e => openMenu(e.currentTarget, freeBuilds(), { width: 340, pick: name => saveOthers([...otherBuilds(), name]) }));
    paintGameBox(); $('#game-box').onclick = onGame;
    paintSave(); paintUpdate(); paintShared();
  }
};
const modelField = a => a?.models?.length ? `<div class="field"><span class="m">${tr('settings.model_of', { agent: esc(a.name) })}</span>${select('set-model', modelOptions(a), modelOf(a.agent), { label: tr('settings.model'), full: true })}</div>` : '';
function paintSave() {
  const b = $('#set-save'); if (!b) return;
  const busy = LIVE_ENGINE.collecting, changed = chosen('set-build') !== CHOICES.active || chosen('set-plan') !== (CHOICES.settings.plan || '');
  $('#save-row').hidden = !busy && !changed; $('#save-note').textContent = tr(busy ? 'settings.keep_using' : 'settings.takes'); b.disabled = busy || !changed; b.innerHTML = busy ? `${busyMark}<span>${tr('settings.recalculating')}</span>` : `<span>${tr('settings.use_and_measure')}</span>`;
}
async function saveKey(id, key) {
  try { await api.choose({ [id]: key }); say({ icon: glyph('check'), text: tr(key ? 'settings.key_changed' : 'settings.key_off'), value: key ? esc(keyLabel(key)) : '' }); } catch (e) { complain(e); }
  go('settings');
}
/* the caps light up as the person holds them */
function recordKey(b) {
  if ('recording' in b.dataset) return;
  const id = b.dataset.key, note = $(`[data-note="${id}"]`), before = [b.innerHTML, note.textContent], hint = `<span>${tr('settings.key_press')}</span>`;
  const caps = e => { const held = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift'].filter(Boolean); b.innerHTML = held.length ? `<span class="keys">${held.map(k => `<kbd class="lit">${k}</kbd>`).join('')}<kbd>…</kbd></span>` : hint; };
  b.dataset.recording = ''; b.innerHTML = hint; note.textContent = tr('settings.key_help'); b.focus();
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
/* scripts/sign.sh publica o português e, depois deste título, o inglês */
function releaseNotes(text) { const [pt, en] = text.split(/^## English$/m); return (language === 'en' && en || pt).trim(); }
function paintUpdate() {
  const box = $('#update-box'), u = UPDATE.state; if (!box) return;
  const loaded = +(UPDATE.busy.match(/\d+/)?.[0] ?? (UPDATE.busy ? 100 : 0));
  box.innerHTML = `<div class="acts"><b class="b">${u ? tr('settings.app_version', { version: esc(u.current) }) : 'ExileWay'}</b>${u && !(UPDATE.error && !u.version) ? u.version ? tag('down', tr('settings.version_ready', { version: esc(u.version) })) : tag('check', tr('settings.version_newest'), 'ok') : UPDATE.error ? tag('warn', esc(UPDATE.error), 'wa') : tag('', tr('settings.looking'))}<span class="sp"></span>${u?.version ? button(esc(UPDATE.busy || tr('settings.install')), { icon: UPDATE.busy ? '' : 'down', kind: 'pri', data: `id="update-go" ${UPDATE.busy ? 'disabled' : ''}` }) : button(tr('settings.look_now'), { icon: 'refresh', data: 'id="update-check"' })}</div>${UPDATE.busy ? meter(loaded / 100) : ''}${u?.notes ? `<div class="md">${markdown(releaseNotes(u.notes))}</div>` : ''}`;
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
  UPDATE.busy = tr('settings.downloading'); UPDATE.error = ''; paintUpdate();
  const stop = await listen('update-progress', e => { UPDATE.busy = e.payload == null ? tr('settings.downloading') : e.payload < 100 ? tr('settings.downloading_part', { part: e.payload }) : tr('settings.installing'); paintUpdate(); });
  try { await api.updateInstall(); } catch (e) { complain(e); }
  stop(); UPDATE.busy = ''; paintUpdate();
}
