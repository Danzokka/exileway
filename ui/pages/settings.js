const UPDATE = { state: null, error: '', busy: '' };
const ago = ms => { const days = Math.round((Date.now() - ms) / 864e5); return days < 1 ? 'hoje' : days === 1 ? 'ontem' : `há ${days} dias`; };
const buildOptions = () => CHOICES.builds.map(b => [b.name, `${b.name}, ${ago(b.modified)}`]);
const planOptions = () => [['', 'O mais recente da sua ascendência'], ...CHOICES.plans.map(p => [p.id, `${p.title}, de ${p.author || 'autor desconhecido'}`])];

/* what was picked and not saved yet, kept while the screen is painted again */
const PICKED = {};
const KEYS = { captureKey: ['Medir um item', 'Quanto ele muda no seu personagem', 'captureWorking'], craftKey: ['Ideia de craft', 'O próximo passo no item e o preço da moeda', 'craftWorking'] };
const keyRow = id => {
  const [name, note, works] = KEYS[id], key = CHOICES[id], taken = key && !CHOICES[works];
  return `<div class="krow"><span><b>${name}</b><small class="${taken ? 'no' : 'd'}" role="status" data-note="${id}">${taken ? 'Outro programa já usa esse atalho. Escolha outro.' : note}</small></span>${button(key ? esc(keyLabel(key)) : 'Desligado', { data: `data-key="${id}"` })}${button('', { icon: 'x', kind: 'gh', name: `Desligar o atalho de ${name.toLowerCase()}`, data: `data-off="${id}" ${key ? '' : 'disabled'}` })}</div>`;
};

PAGES.settings = {
  title: 'Configurações', need: needChoices, top: () => '<span class="sp"></span>',
  html() {
    if (!CHOICES) return empty('Abra pelo aplicativo', 'As configurações só existem no app instalado.');
    const c = CHOICES;
    return `<div class="row c2">${panel('Personagem', `<div class="stack" style="gap:14px"><div class="field"><span class="m">Build do Path of Building</span>${select('set-build', buildOptions(), PICKED.build ?? c.active, { label: 'Build', full: true })}</div><div class="field"><span class="m">Guia que você segue</span>${select('set-plan', planOptions(), PICKED.plan ?? (c.settings.plan || ''), { label: 'Guia', full: true })}</div><p class="d">Para seguir outro guia, baixe o arquivo .build no Mobalytics e ponha em Documentos, My Games, Path of Exile 2, BuildPlanner.</p><div class="acts"><button type="button" class="btn pri" id="set-save"></button></div></div>`)}
      ${panel('Atalhos no jogo', `<div id="keys">${Object.keys(KEYS).map(keyRow).join('')}</div><p class="d" style="margin-top:10px">Deixe o mouse no item e aperte. O app copia e lê o item uma vez a cada aperto.</p>`)}</div>
      <div class="row c2">${panel('Atualização', '<div class="stack" style="gap:12px" id="update-box"></div>')}${panel('Assistente', c.agents.length ? c.agents.map(a => `<div class="prop"><span>${esc(a.name)}</span><span class="r d">${esc(a.version)}</span></div>`).join('') : '<p class="d">Nenhum agente nesta máquina. Instale o Claude Code ou o Codex e entre na sua conta pelo terminal.</p>')}</div>
      ${panel('Sobre', `<p>O ExileWay é gratuito e usa o motor do Path of Building Community. Os dados do personagem só saem desta máquina nas perguntas ao assistente. O app também baixa preços do ${extLink('https://poe.ninja/poe2', 'poe.ninja')}, ícones do ${extLink('https://poe2db.tw', 'poe2db')} e as próprias atualizações.</p><p class="d" style="margin-top:6px">This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</p>`)}`;
  },
  run() {
    if (!CHOICES) return;
    onSelect('set-build', buildOptions(), k => { PICKED.build = k; paintSave(); }); onSelect('set-plan', planOptions(), k => { PICKED.plan = k; paintSave(); });
    $('#set-save').onclick = async () => {
      try { await api.choose({ ...CHOICES.settings, build: chosen('set-build') || null, plan: chosen('set-plan') || null }); } catch (e) { return complain(e); }
      delete PICKED.build; delete PICKED.plan; recollect(); paintSave();
    };
    $('#keys').onclick = e => { const b = e.target.closest('button'); if (b) b.dataset.off ? saveKey(b.dataset.off, '') : recordKey(b); };
    paintSave(); paintUpdate();
  }
};
function paintSave() {
  const b = $('#set-save'); if (!b) return;
  const busy = LIVE_ENGINE.collecting, changed = chosen('set-build') !== CHOICES.active || chosen('set-plan') !== (CHOICES.settings.plan || '');
  b.disabled = busy || !changed; b.innerHTML = busy ? `${busyMark}<span>Recalculando</span>` : '<span>Usar e recalcular</span>';
}
async function saveKey(id, key) {
  try { await api.choose({ ...CHOICES.settings, [id]: key }); say({ icon: glyph('check'), text: key ? 'Atalho trocado' : 'Atalho desligado', value: key ? esc(keyLabel(key)) : '' }); } catch (e) { complain(e); }
  go('settings');
}
function recordKey(b) {
  if ('recording' in b.dataset) return;
  const id = b.dataset.key, label = $('span', b), note = $(`[data-note="${id}"]`), before = [label.textContent, note.textContent];
  b.dataset.recording = ''; label.textContent = 'Aperte as teclas'; note.textContent = 'Use Ctrl, Alt ou Shift com outra tecla. Esc cancela.';
  const stop = () => { delete b.dataset.recording; b.removeEventListener('keydown', press); b.removeEventListener('blur', cancel); };
  const cancel = () => { stop(); [label.textContent, note.textContent] = before; };
  const press = e => {
    if (e.key === 'Tab') return;
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') return cancel();
    if (/^(Control|Alt|AltGraph|Shift|Meta)/.test(e.key)) return;
    stop(); saveKey(id, [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.code].filter(Boolean).join('+'));
  };
  b.addEventListener('keydown', press); b.addEventListener('blur', cancel);
}
function paintUpdate() {
  const box = $('#update-box'), u = UPDATE.state; if (!box) return;
  box.innerHTML = `<p>${u ? `Versão ${esc(u.current)}. ${u.version ? `A ${esc(u.version)} está pronta para instalar.` : 'É a mais nova.'}` : UPDATE.error ? esc(UPDATE.error) : 'Procurando…'}</p>${u?.notes ? `<div class="md">${markdown(u.notes)}</div>` : ''}
    <div class="acts">${u?.version ? button(esc(UPDATE.busy || 'Instalar e reabrir'), { kind: 'pri', data: `id="update-go" ${UPDATE.busy ? 'disabled' : ''}` }) : button('Procurar agora', { icon: 'refresh', data: 'id="update-check"' })}</div>`;
  $('#update-go')?.addEventListener('click', installUpdate); $('#update-check')?.addEventListener('click', checkUpdate);
}
async function checkUpdate() {
  const known = UPDATE.state?.version; UPDATE.error = '';
  try { UPDATE.state = await api.updateCheck(); } catch (e) { UPDATE.error = errorText(e); }
  const fresh = UPDATE.state?.version;
  if (fresh && fresh !== known) say({ icon: glyph('down'), text: `Versão ${fresh} pronta`, value: 'Ver', run: () => go('settings') });
  paintUpdate();
}
async function installUpdate() {
  if (UPDATE.busy) return;
  UPDATE.busy = 'Baixando…'; UPDATE.error = ''; paintUpdate();
  const stop = await listen('update-progress', e => { UPDATE.busy = e.payload == null ? 'Baixando…' : e.payload < 100 ? `Baixando ${e.payload}%` : 'Instalando…'; paintUpdate(); });
  try { await api.updateInstall(); } catch (e) { complain(e); }
  stop(); UPDATE.busy = ''; paintUpdate();
}
