/* builds de outras pessoas guardados como referência e o que mudou entre as versões */
const COPY_CODE = 'Copie o código do Path of Building nessa página e cole aqui.';
/* páginas que o app abre mas não lê, com o que trazer de cada uma */
const GUIDE_PAGES = {
  'mobalytics.gg': 'Clique em Download Build File nessa página e traga aqui os arquivos .build.',
  'maxroll.gg': COPY_CODE, 'poe.ninja': COPY_CODE, 'pobb.in': COPY_CODE, 'pob.codes': COPY_CODE, 'poe2db.tw': COPY_CODE
};
/* um site conhecido ou nada: link de outro lugar não é aberto */
function guidePage(text) {
  const url = httpsUrl(text.trim()), how = url && GUIDE_PAGES[new URL(url).hostname.replace(/^www\./, '')];
  return how ? { url, how } : null;
}
const NO_ACCESS = ['unknown_build_link', 'download_failed'];
const byAuthor = p => p.author ? `de ${esc(p.author)}` : 'autor não informado';
const savedOn = ms => new Date(ms).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
const savedAt = ms => new Date(ms).toLocaleString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
/* o guia escolhido ou o que o app pegou na última medição */
const followedId = () => CHOICES?.plans.find(p => p.id === CHOICES.settings.plan)?.id || D.plan?.id;

/* um guia mudou durante a medição: medir de novo depois dela */
async function remeasure() {
  while (LIVE_ENGINE.collecting) await new Promise(done => setTimeout(done, 400));
  return recollect();
}

/* é um arquivo por etapa, então a pessoa escolhe todos juntos */
let guideInput; // kept here so it is not collected while the file window is open
function pickGuide() {
  guideInput = Object.assign(document.createElement('input'), { type: 'file', accept: '.build', multiple: true });
  guideInput.onchange = () => sendGuide([...guideInput.files]); guideInput.click();
}
async function sendGuide(files) {
  if (!files.length) return;
  try { await openReference({ files: await Promise.all(files.map(async f => ({ name: f.name, text: await f.text() }))) }); } catch (e) { complain(e); }
}

/* o que chegou, para confirmar antes de guardar */
async function openReference(source) {
  const read = await api.readReference(source), { builds } = read; await needChoices();
  const sent = source.files ? source : { text: read.text, link: read.link }, kept = CHOICES.plans.filter(p => p.saved);
  const alone = builds.length === 1 && !builds[0].saved && kept.length > 0, versions = [['', 'É outro build'], ...kept.map(p => [p.id, p.title, { note: byAuthor(p) }])];
  openSide('Guardar como referência', `${builds.map(b => `<section class="sec"><p class="b">${esc(b.title)}</p><p class="m">${byAuthor(b)}${b.link ? `, ${extLink(b.link, 'abrir a página')}` : ''}</p>${b.saved ? `<p style="margin-top:8px">${tag('refresh', 'Já está guardado e ganha uma versão nova')}</p>` : ''}<ul class="stgs">${b.stages.map(s => `<li><span>${esc(stageName(s.name))}</span><span class="m">${plural(s.points, 'ponto')}</span></li>`).join('')}</ul></section>`).join('')}
    ${alone ? `<section class="sec"><div class="field"><span class="m">É uma versão nova de um build guardado?</span>${select('ref-into', versions, kept.find(p => p.id === builds[0].id)?.id || '', { label: 'Build guardado', full: true })}</div></section>` : ''}
    <section class="sec"><div class="acts">${button('Guardar e seguir', { icon: 'check', kind: 'pri', data: 'data-keep="follow"' })}${button('Só guardar', { data: 'data-keep=""' })}</div><p class="m" style="margin-top:10px">O seu personagem continua o mesmo. Seguir mede cada etapa com ele e leva um ou dois minutos.</p></section>`);
  if (alone) onSelect('ref-into', versions);
  $('#side').onclick = async e => {
    const b = e.target.closest('[data-keep]'); if (!b) return;
    $$('[data-keep]', $('#side')).forEach(x => { x.disabled = true; });
    try { await keepReference(sent, alone ? chosen('ref-into') : '', !!b.dataset.keep); } catch (err) { complain(err); $$('[data-keep]', $('#side')).forEach(x => { x.disabled = false; }); }
  };
  $('#side [data-keep]').focus();
}
async function keepReference(sent, into, follow) {
  const saved = await api.saveReference(sent, into || null), [first] = saved, was = D.plan?.id;
  await needChoices();
  if (follow) { await api.choose({ ...CHOICES.settings, plan: first.id }); await needChoices(); delete PICKED.plan; }
  const title = CHOICES.plans.find(p => p.id === first.id)?.title || 'Build', updated = saved.find(s => s.outcome === 'updated');
  closeSide();
  say({ icon: glyph('check'), text: saved.length > 1 ? `${plural(saved.length, 'build guardado', 'builds guardados')}` : { new: `${title} guardado`, updated: `${title} tem uma versão nova`, same: `Nada mudou em ${title}` }[first.outcome] });
  if (updated) openChanges(updated.id); else if (['library', 'settings'].includes(ROUTE.id)) go(ROUTE.id);
  if (follow && first.id !== was || saved.some(s => s.outcome !== 'same' && s.id === (follow ? first.id : was))) remeasure();
}

async function followReference(id) {
  try { await api.choose({ ...CHOICES.settings, plan: id }); await needChoices(); } catch (e) { return complain(e); }
  delete PICKED.plan; go('library'); remeasure();
}
/* a medição espera o prazo de desfazer, então um engano não custa nada */
async function dropReference(ref) {
  const paint = async () => { await needChoices(); if (['library', 'settings'].includes(ROUTE.id)) go(ROUTE.id); }, followed = ref.id === D.plan?.id;
  try { await api.removeReference(ref.id); await paint(); } catch (e) { return complain(e); }
  const timer = followed ? setTimeout(remeasure, BACK_MS * 3) : 0;
  say({ icon: glyph('trash'), text: `${ref.title} saiu dos guardados`, value: 'Desfazer', run: async () => {
    clearTimeout(timer);
    try { await api.restoreReference(ref.id); await paint(); } catch (e) { return complain(e); }
    if (followed && (D.plan?.id !== ref.id || LIVE_ENGINE.collecting)) remeasure();
  } });
  $('#isl').focus(); // o botão usado saiu da tela, e o Desfazer está aqui
}

const referenceRow = (p, on) => `<div class="ref"><span class="big">${glyph('book')}</span><span><b>${esc(p.title)}</b><small>${byAuthor(p)}, ${plural(p.stages.length, 'etapa')}, ${p.saved ? `guardado em ${savedOn(p.modified)}` : `arquivo de ${savedOn(p.modified)}`}</small></span><div class="acts">${on ? tag('check', 'seguindo', 'ok') : button('Seguir', { data: `data-follow="${esc(p.id)}"` })}${button('Simular troca', { icon: 'm_level', kind: 'gh', data: `data-respec="${esc(p.id)}"` })}${p.versions.length ? button('O que mudou', { icon: 'swap', kind: 'gh', data: `data-changes="${esc(p.id)}"` }) : ''}${p.saved ? '' : tag('folder', 'na pasta do jogo')}${extLink(p.link, glyph('ext'), `class="btn gh ic" aria-label="Abrir a página de ${esc(p.title)}"`)}${p.saved ? button('', { icon: 'trash', kind: 'gh', name: `Remover ${esc(p.title)}`, data: `data-drop="${esc(p.id)}"` }) : ''}</div></div>`;
const bringForm = () => `<div class="imp"><div class="field">${area('ref-text', { placeholder: 'Cole o link do guia, ou o link ou código do Path of Building', label: 'Link ou código do build' })}<span class="no" id="ref-note" role="alert"></span></div><p class="m" id="ref-how" role="status"></p><div class="acts">${button('Ler', { icon: 'import', kind: 'pri', data: 'id="ref-go" disabled' })}${button('Escolher arquivos', { icon: 'folder', data: 'data-guide' })}</div></div>`;
function wireBring() {
  const field = $('#ref-text'), go = $('#ref-go'); let page = '';
  onArea('ref-text', text => { $('#ref-note').textContent = ''; go.disabled = !text.trim(); });
  go.onclick = async () => {
    go.disabled = true; go.innerHTML = `${busyMark}<span>Lendo</span>`; const text = field.value;
    try { await openReference({ text, link: page }); } catch (e) {
      const closed = NO_ACCESS.includes(e?.code) && guidePage(text);
      if (closed) { page = closed.url; field.value = ''; $('#ref-how').innerHTML = `Esse site não libera a leitura pelo app, então abri a página no navegador. ${closed.how}`; api.openLink(page).catch(complain); }
      else $('#ref-note').textContent = errorText(e);
      field.focus();
    }
    go.innerHTML = `${glyph('import')}<span>Ler</span>`; go.disabled = !field.value.trim();
  };
}

PAGES.library = {
  title: 'Builds guardados', need: needChoices,
  top: () => '<span class="m t2">Referências de outras pessoas, separadas dos seus personagens</span><span class="sp"></span>',
  html() {
    if (!CHOICES) return empty('Abra pelo aplicativo', 'Os builds guardados só existem no app instalado.');
    const on = followedId();
    return `<div class="row" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);align-items:start">${panel('Guardados', CHOICES.plans.length ? CHOICES.plans.map(p => referenceRow(p, p.id === on)).join('') : empty('Nenhum build ainda', 'Traga o guia de alguém para comparar e seguir.'), { flush: true, icon: 'book' })}${panel('Trazer um build', `${bringForm()}<div style="margin-top:16px">${guideSteps()}</div>`, { icon: 'import' })}</div>`;
  },
  run() {
    if (!CHOICES) return;
    wireBring();
    $('#page .row').onclick = e => {
      const { follow, changes, drop, respec } = e.target.closest('.ref button')?.dataset || {};
      if (follow) followReference(follow); else if (changes) openChanges(changes); else if (respec) openRespec(respec); else if (drop) dropReference(CHOICES.plans.find(p => p.id === drop));
    };
  }
};

/* o que mudou desde uma versão antiga */
const CHANGED = { id: '', version: null, data: null };
function openChanges(id, version = null) { Object.assign(CHANGED, { id, version, data: null }); go('changes'); }
const sideOf = came => came ? tag('plus', 'entrou', 'ok') : tag('minus', 'saiu', 'no');
const changeRow = (came, pic, name, note = '') => `<div class="vch">${pic}<span><p>${esc(name)}</p>${note ? `<small>${note}</small>` : ''}</span>${sideOf(came)}</div>`;
const bothSides = ({ gone, came }, row) => [...gone.map(x => row(x, false)), ...came.map(x => row(x, true))];
const changeGroup = (title, rows) => rows.length ? `<div class="vchs"><h3>${title}</h3>${rows.join('')}</div>` : '';
function stageChanges(s, more = '') {
  if (s.state !== 'kept') return `<div class="acts">${s.state === 'new' ? tag('plus', 'etapa nova', 'ok') : tag('minus', 'etapa que saiu', 'no')} <span class="m">${plural(s.points, 'ponto')}</span></div>`;
  const passive = ({ id, node }, came) => { const n = T.nodes[node]; return changeRow(came, n ? nodeSprite(node, 34) : `<span class="big">${glyph('k_node')}</span>`, n?.[3] || id, esc(n && nodeLines(n).slice(0, 2).join(', ') || '')); };
  const gem = (name, came) => changeRow(came, gemPic(name), name), item = (slot, came) => stageItems({ slots: [slot] }).map(it => changeRow(came, itemPic(it.name), it.name, esc([slotName(it.slot), ...it.mods].join(', '))));
  return `<div class="vgrid">${more}${changeGroup('Suportes', s.supports.flatMap(x => bothSides(x, (name, came) => changeRow(came, gemPic(name), name, `em ${esc(x.skill)}`))))}${changeGroup('Gemas', bothSides(s.gems, gem))}${changeGroup('Itens', bothSides(s.items, item).flat())}${changeGroup('Passivas', bothSides(s.passives, passive))}</div>`;
}
const versionOptions = () => (CHOICES?.plans.find(p => p.id === CHANGED.id)?.versions || []).map(v => [String(v), savedAt(v)]);

PAGES.changes = {
  title: 'O que mudou',
  async need() { CHANGED.data = null; await needTree(); await needChoices(); if (CHANGED.id) CHANGED.data = await api.referenceChanges(CHANGED.id, CHANGED.version); },
  top: () => `${CHANGED.data ? `<span class="m t2">${esc(CHANGED.data.title)}</span>` : ''}<span class="sp"></span>${CHANGED.data ? `<span class="m xs">Comparar com a versão de</span>${select('chg-from', versionOptions(), String(CHANGED.data.from), { label: 'Versão anterior' })}` : ''}${button('Builds guardados', { icon: 'book', kind: 'gh', data: 'data-go="library"' })}`,
  html() {
    if (!CHANGED.data) return empty('Nada para comparar', 'Escolha um build com mais de uma versão.', button('Builds guardados', { icon: 'book', data: 'data-go="library"' }));
    const { stages } = CHANGED.data;
    return stages.map(s => panel(esc(stageName(s.name)), stageChanges(s), { icon: 'm_level' })).join('') || empty('Passivas, gemas, suportes e itens iguais', 'A versão nova só mexe em textos ou níveis.');
  },
  run() {
    paintNodeArt();
    if (CHANGED.data) onSelect('chg-from', versionOptions(), v => openChanges(CHANGED.id, +v));
  }
};
