/* shell: navigation, search, window and start */
const NAV = [
  ['Path of Leveling', [['leveling', 'Trilha'], ['character', 'Personagem'], ['gear', 'Equipamento'], ['gems', 'Gemas'], ['tree', 'Árvore'], ['atlas', 'Atlas'], ['lab', 'E se']]],
  ['Upgrades', [['upgrades', 'Fila de upgrades'], ['compare', 'Comparar']]]
];
const navButton = (id, label, data = `data-go="${id}"`) => `<button type="button" ${data} aria-label="${label}">${navIcon(id)}<span>${label}</span></button>`;
$('#nav').innerHTML = `${NAV.map(([title, pages]) => `<small><i>${title}</i></small>${pages.map(([id, l]) => navButton(id, l)).join('')}`).join('')}<span class="sp"></span>${navButton('assistant', 'Assistente', 'data-chat aria-pressed="false"')}${navButton('settings', 'Configurações')}<button type="button" id="fold" aria-label="Recolher a barra">${glyph('sidebar').replace('class="g"', 'class="nv"')}<span>Recolher</span><em>Ctrl B</em></button>`;

const ROUTE = { id: '', turn: 0 };
/* `to` is a page, or page/part to open one piece of it */
function go(to, part) { const target = part ? `${to}/${part}` : to; if (location.hash.slice(1) === target) return route(); location.hash = target; }
async function route() {
  if (!D) return;
  const [wanted, part] = location.hash.slice(1).split('/'), id = PAGES[wanted] ? wanted : 'character', page = PAGES[id], turn = ++ROUTE.turn, box = $('#page');
  try { await page.need?.(); } catch (e) { complain(e); }
  if (turn !== ROUTE.turn) return;
  const same = ROUTE.id === id, at = box.scrollTop; ROUTE.id = id;
  dropCharts(); hideTip(); closeMenu(); closeSide();
  $$('#nav [data-go]').forEach(b => b.dataset.go === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  $('#top').innerHTML = `<h1>${page.title}</h1>${page.top()}`; box.innerHTML = page.html();
  box.scrollTop = same ? at : 0; document.title = `${page.title} · ExileWay`;
  const talking = chatOpen(); await page.run(part); if (talking) openChat();
  if (part) history.replaceState(null, '', `#${id}`);
}
addEventListener('hashchange', route);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go],[data-chat],[data-recalc]'); if (!b) return;
  if (b.dataset.go) go(b.dataset.go); else if ('chat' in b.dataset) toggleChat(); else recollect();
});

function fold(on = !state.slim) { state.slim = on; save(); $('#app').classList.toggle('slim', on); $('#fold').setAttribute('aria-label', on ? 'Expandir a barra' : 'Recolher a barra'); }
$('#fold').onclick = () => fold();
$('#nav').addEventListener('pointermove', e => { const b = e.target.closest('button'); if (b && ($('#app').classList.contains('slim') || innerWidth <= 760)) { TIP.textContent = b.getAttribute('aria-label'); const r = b.getBoundingClientRect(); placeTip(r.right - 6, r.top - 13); } else hideTip(); });
$('#nav').addEventListener('pointerleave', hideTip);

/* search */
const COMMANDS = () => [...NAV.flatMap(([, pages]) => pages), ['settings', 'Configurações']].map(([id, label]) => ({ icon: navIcon(id), label, run: () => go(id) }))
  .concat([{ icon: glyph('refresh'), label: 'Recalcular', run: recollect }, { icon: glyph('plus'), label: 'Medir um item', run: () => go('compare', 'paste') }, { icon: navIcon('assistant'), label: 'Assistente', run: openChat }])
  .concat(Object.entries(D.gear).map(([slot, i]) => ({ icon: itemPic(i.name, i.base), label: i.name, note: slotName(slot), run: async () => { go('gear'); await new Promise(r => setTimeout(r, 60)); openGear(slot); } })));
let found = [], cursor = 0, focusBack = null;
const plainText = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function search() {
  const q = plainText($('#q').value.trim()); cursor = 0;
  found = COMMANDS().filter(c => plainText(`${c.label} ${c.note || ''}`).includes(q)).slice(0, 12);
  $('#res').innerHTML = found.map((c, i) => `<li><button type="button" data-n="${i}" class="${i ? '' : 'on'}">${c.icon}<span>${esc(c.label)}</span><span class="sp"></span><span class="d">${esc(c.note || '')}</span></button></li>`).join('') || '<li class="d" style="padding:8px">Nada com esse nome.</li>';
  $$('#res img').forEach(i => { i.style.cssText = 'width:20px;height:20px'; });
}
function openSearch(on) { if (!D) return; $('#cmd').hidden = !on; if (on) { focusBack = document.activeElement; $('#q').value = ''; search(); $('#q').focus(); } else focusBack?.focus?.(); }
const runFound = i => { const c = found[i]; if (c) { openSearch(false); c.run(); } };
$('#q').oninput = search;
$('#res').onclick = e => { const b = e.target.closest('button'); if (b) runFound(+b.dataset.n); };
$('#cmd').onclick = e => { if (e.target.id === 'cmd') openSearch(false); };
$('#q').onkeydown = e => {
  const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (e.key === 'Enter') runFound(cursor);
  else if (by && found.length) { e.preventDefault(); cursor = (cursor + by + found.length) % found.length; $$('#res button').forEach((b, i) => { b.classList.toggle('on', i === cursor); if (i === cursor) b.scrollIntoView({ block: 'nearest' }); }); }
};
addEventListener('keydown', e => {
  const key = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && key === 'k') { e.preventDefault(); openSearch($('#cmd').hidden); }
  else if (ctrl && key === 'b') { e.preventDefault(); fold(); }
  else if (key === 'escape') { if (!$('#cmd').hidden) openSearch(false); else if (!$('#log').classList.contains('shut')) openLog(false); else if (chatOpen()) closeChat(); else closeSide(); }
});

/* window */
if (TAURI && window.__TAURI__.window) {
  $('#win').hidden = false;
  $('#win').onclick = e => { const b = e.target.closest('button'); if (b) window.__TAURI__.window.getCurrentWindow()[b.dataset.w](); };
}

/* data */
const LIVE_ENGINE = { on: false, modified: null, collecting: false };
const idleMessage = () => ({ icon: `<i class="dot${LIVE_ENGINE.on ? '' : ' off'}"></i>`, text: `${D.char.asc || D.char.class}, nível ${D.char.level}`, value: `${fmt(D.base.CombinedDPS)} de DPS` });
const labKey = () => `${D.build}|${D.modified}`;
function adopt(data) {
  D = data; T = null; LAB.result = null; $('#app').classList.remove('blank');
  if (state.labOf !== labKey() || !state.lab?.on) { state.labOf = labKey(); state.lab = freshLab(); }
  if (!stageAt(state.stage)) state.stage = ''; if (!stageAt(state.treeStage)) state.treeStage = '';
  LIVE_ENGINE.modified = D.modified; save(); route(); setIdle(idleMessage());
}
function progressText({ step, done, total }) { return step === 'engine' ? ['Carregando o motor', 0] : done < total ? ['Recalculando', done / total] : ['Finalizando', 1]; }
async function recollect() {
  if (LIVE_ENGINE.collecting) return;
  LIVE_ENGINE.collecting = true; let last = '';
  const bar = part => `<span class="run"><i style="--f:${part}"></i></span>`;
  const stop = await listen('collect-progress', e => { const [text, part] = progressText(e.payload); if (text !== last) { last = text; say({ text, value: bar(part) }, { keep: true, log: false }); } else $('#isl > span:not(.out) .run i')?.style.setProperty('--f', part); });
  say({ text: 'Recalculando', value: bar(0) }, { keep: true, log: false });
  try { await api.recollect(); adopt(await api.data()); say({ icon: glyph('check'), text: 'Personagem atualizado', value: `${fmt(D.base.CombinedDPS)} de DPS` }); checkEngine(); }
  catch (e) { complain(e); }
  stop(); LIVE_ENGINE.collecting = false;
}
async function checkEngine() {
  let health = null; try { health = await api.health(); } catch {}
  LIVE_ENGINE.on = !!health; if (!D) return;
  setIdle(idleMessage());
  if (health?.modified && health.modified !== LIVE_ENGINE.modified) { LIVE_ENGINE.modified = health.modified; say({ icon: glyph('refresh'), text: 'Seu build mudou no Path of Building', value: 'Recalcular', run: recollect }); }
}
listen('item-captured', async ({ payload }) => { if (!D) return; const item = await addItems(payload.text); announce(item); if (item?.slot) { state.compareSlot = item.slot; save(); } if (['compare', 'upgrades'].includes(ROUTE.id)) route(); });
addEventListener('focus', () => { if (D && TAURI && !LIVE_ENGINE.collecting) checkEngine(); });

/* first use */
async function welcome() {
  $('#app').classList.add('blank'); $('#top').innerHTML = '<h1>Boas-vindas</h1>';
  const page = $('#page');
  if (!TAURI) { page.innerHTML = empty('Abra pelo aplicativo', 'As telas precisam do motor do Path of Building, que só roda no app.'); return; }
  try { await needChoices(); } catch (e) { return complain(e); }
  page.innerHTML = CHOICES.builds.length
    ? `<div class="void" style="max-width:460px;width:100%"><b>Escolha o seu personagem</b><p>São os builds salvos no seu Path of Building. Dá para trocar depois, em Configurações.</p><section class="pan" style="width:100%;text-align:left" id="builds">${CHOICES.builds.map(b => `<button type="button" class="li" data-name="${esc(b.name)}" style="grid-template-columns:minmax(0,1fr) auto"><span class="b t2">${esc(b.name)}</span><span class="d">${ago(b.modified)}</span></button>`).join('')}</section></div>`
    : `<div class="void"><b>Falta o seu personagem</b><p>O app lê o personagem do Path of Building para Path of Exile 2.</p><ol style="display:grid;gap:6px;text-align:left"><li>1. Instale o ${extLink('https://pathofbuilding.community', 'Path of Building Community')}.</li><li>2. Em Import/Export Build, entre com a sua conta e importe o personagem.</li><li>3. Salve o build com Ctrl+S e volte aqui.</li></ol>${button('Já salvei, procurar de novo', { kind: 'pri', data: 'id="again"' })}</div>`;
  $('#again')?.addEventListener('click', welcome);
  $('#builds')?.addEventListener('click', async e => {
    const b = e.target.closest('.li'); if (!b || LIVE_ENGINE.collecting) return;
    try { await api.choose({ ...CHOICES.settings, build: b.dataset.name }); } catch (err) { return complain(err); }
    recollect();
  });
}

async function start() {
  if (state.slim) fold(true);
  const data = await api.data().catch(() => null);
  if (TAURI) { checkUpdate(); setInterval(checkUpdate, 6 * 3600e3); }
  // data from another version of the app is collected again with the build already in use
  if (data?.version === DATA_VERSION) { adopt(data); if (TAURI) checkEngine(); }
  else if (data && TAURI) {
    $('#app').classList.add('blank'); $('#top').innerHTML = '<h1>Atualizando</h1>';
    $('#page').innerHTML = empty('Medindo o seu personagem de novo', 'Esta versão mostra mais coisas, e os dados salvos são da anterior. Leva um ou dois minutos.');
    await recollect(); if (!D) welcome();
  } else welcome();
}
start();
