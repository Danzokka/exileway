const UPDATE = { state: null, error: '', busy: '' };
const ago = ms => { const days = Math.round((Date.now() - ms) / 864e5); return days < 1 ? 'hoje' : days === 1 ? 'ontem' : `há ${days} dias`; };
const buildOptions = () => CHOICES.builds.map(b => [b.name, `${b.name}, ${ago(b.modified)}`]);
const planOptions = () => [['', 'O mais recente da sua ascendência'], ...CHOICES.plans.map(p => [p.id, `${p.title}, de ${p.author || 'autor desconhecido'}`])];

PAGES.settings = {
  title: 'Configurações', need: needChoices, top: () => '<span class="sp"></span>',
  html() {
    if (!CHOICES) return empty('Abra pelo aplicativo', 'As configurações só existem no app instalado.');
    const c = CHOICES, key = c.captureKey;
    return `<div class="row c2">${panel('Personagem', `<div class="stack" style="gap:14px"><div class="field"><span class="m">Build do Path of Building</span>${select('set-build', buildOptions(), c.active, { label: 'Build', full: true })}</div><div class="field"><span class="m">Guia que você segue</span>${select('set-plan', planOptions(), c.settings.plan || '', { label: 'Guia', full: true })}</div><p class="d">Para seguir outro guia, baixe o arquivo .build no Mobalytics e ponha em Documentos, My Games, Path of Exile 2, BuildPlanner.</p><div class="acts">${button('Usar e recalcular', { kind: 'pri', data: 'id="set-save"' })}</div></div>`)}
      ${panel('Medir um item no jogo', `<div class="stack" style="gap:14px"><p>Deixe o mouse no item e aperte o atalho. O app copia e lê o item uma vez a cada aperto.</p><div class="acts">${button(key ? esc(keyLabel(key)) : 'Desligado', { data: 'id="key-set" aria-describedby="key-note"' })}${key ? button('Desligar', { kind: 'gh', data: 'id="key-off"' }) : ''}</div><p class="${c.captureWorking || !key ? 'd' : 'no'}" id="key-note" role="status">${c.captureWorking || !key ? 'Clique no atalho para trocar.' : 'Outro programa já usa esse atalho. Clique nele para escolher outro.'}</p></div>`)}</div>
      <div class="row c2">${panel('Atualização', '<div class="stack" style="gap:12px" id="update-box"></div>')}${panel('Assistente', c.agents.length ? c.agents.map(a => `<div class="prop"><span>${esc(a.name)}</span><span class="d">${esc(a.version)}</span></div>`).join('') : '<p class="d">Nenhum agente nesta máquina. Instale o Claude Code ou o Codex e entre na sua conta pelo terminal.</p>')}</div>
      ${panel('Sobre', `<p>O ExileWay é gratuito e usa o motor do Path of Building Community. Nada sai da sua máquina, fora as perguntas ao assistente.</p><p class="d" style="margin-top:6px">This product isn't affiliated with or endorsed by Grinding Gear Games in any way.</p>`)}`;
  },
  run() {
    if (!CHOICES) return;
    onSelect('set-build', buildOptions()); onSelect('set-plan', planOptions());
    $('#set-save').onclick = async () => { try { await api.choose({ ...CHOICES.settings, build: chosen('set-build') || null, plan: chosen('set-plan') || null }); } catch (e) { return complain(e); } recollect(); };
    $('#key-set').onclick = recordKey; $('#key-off')?.addEventListener('click', () => saveKey(''));
    paintUpdate();
  }
};
async function saveKey(captureKey) {
  try { await api.choose({ ...CHOICES.settings, captureKey }); say({ icon: glyph('check'), text: captureKey ? 'Atalho trocado' : 'Atalho desligado', value: captureKey ? esc(keyLabel(captureKey)) : '' }); } catch (e) { complain(e); }
  go('settings');
}
function recordKey() {
  const b = $('#key-set'), label = $('span', b), before = label.textContent; label.textContent = 'Aperte as teclas…';
  const stop = () => { b.removeEventListener('keydown', press); b.removeEventListener('blur', cancel); };
  const cancel = () => { stop(); label.textContent = before; };
  const press = e => {
    if (e.key === 'Tab') return;
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') return cancel();
    if (/^(Control|Alt|AltGraph|Shift|Meta)/.test(e.key)) return;
    stop(); saveKey([e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.code].filter(Boolean).join('+'));
  };
  b.addEventListener('keydown', press); b.addEventListener('blur', cancel);
}
function paintUpdate() {
  const box = $('#update-box'), u = UPDATE.state; if (!box) return;
  box.innerHTML = `<p>${u ? `Versão ${esc(u.current)}. ${u.version ? `A ${esc(u.version)} está pronta para instalar.` : 'É a mais nova.'}` : UPDATE.error ? esc(UPDATE.error) : 'Procurando…'}</p>${u?.notes ? `<div class="ans">${markdown(u.notes)}</div>` : ''}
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
