/* shell: navigation, search, window and start */
const NAV = [
  ['Path of Leveling', [['leveling', 'Trilha'], ['character', 'Personagem'], ['gear', 'Equipamento'], ['gems', 'Gemas'], ['tree', 'Árvore'], ['atlas', 'Atlas'], ['fight', 'Dano real'], ['lab', 'E se']]],
  ['Upgrades', [['upgrades', 'Fila de upgrades'], ['compare', 'Comparar']]],
  ['Economia', [['market', 'Mercado'], ['stash', 'Stash']]]
];
const navButton = (id, label, data = `data-go="${id}"`) => `<button type="button" ${data} aria-label="${label}">${navIcon(id)}<span>${label}</span></button>`;
$('#nav').innerHTML = `<button type="button" class="finder" id="finder" aria-label="Buscar">${glyph('search').replace('class="g"', 'class="nv"')}<span>Buscar</span>${keyCaps('Ctrl+K')}</button>${NAV.map(([title, pages]) => `<small><i>${title}</i></small>${pages.map(([id, l]) => navButton(id, l)).join('')}`).join('')}<span class="sp"></span>${navButton('settings', 'Configurações')}<button type="button" id="fold" aria-label="Recolher a barra">${glyph('sidebar').replace('class="g"', 'class="nv"')}<span>Recolher</span><em>Ctrl B</em></button>`;

const ROUTE = { id: '', turn: 0 };
/* `to` is a page, or page/part to open one piece of it */
function go(to, part) { const target = part ? `${to}/${part}` : to; if (location.hash.slice(1) === target) return route(); location.hash = target; }
async function route() {
  if (!D) return;
  const [wanted, part] = location.hash.slice(1).split('/'), id = PAGES[wanted] ? wanted : 'character', page = PAGES[id], turn = ++ROUTE.turn, box = $('#page');
  $$('#nav [data-go]').forEach(b => b.dataset.go === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  // a screen that is measuring shows where it is before the numbers arrive
  const slow = page.need && ROUTE.id !== id ? setTimeout(() => { if (turn !== ROUTE.turn) return; ROUTE.id = ''; dropCharts(); closeSide(); $('#top').innerHTML = `<h1>${page.title}</h1><span class="m">Medindo</span>`; box.innerHTML = `<section class="pan"><div class="in skel" style="gap:18px;padding:20px">${[40, 72, 64, 80, 56].map(w => `<i style="width:${w}%;justify-self:start"></i>`).join('')}</div></section>`; }, 120) : 0;
  try { await page.need?.(); } catch (e) { complain(e); }
  clearTimeout(slow); if (turn !== ROUTE.turn) return;
  const same = ROUTE.id === id, at = box.scrollTop, held = same ? heldField() : null; ROUTE.id = id;
  dropCharts(); hideTip(); closeMenu(); closePopover(); if (!(same && $('#side:not(.shut) #paste'))) closeSide();
  $('#top').innerHTML = `<h1>${page.title}</h1>${page.top()}`; box.innerHTML = page.html();
  box.scrollTop = same ? at : 0; document.title = `${page.title} · ExileWay`;
  await page.run(part); held?.(); contextChanged();
  if (part) history.replaceState(null, '', `#${id}`);
}
/* a screen painted again gives the focus back to the same control */
function heldField() {
  const el = document.activeElement, data = el && [...el.attributes].find(a => a.name.startsWith('data-')), from = el?.selectionStart, to = el?.selectionEnd;
  if (!el?.closest('#page,#top') || !(el.id || data)) return null;
  return () => { const again = $(el.id ? `#${el.id}` : `[${data.name}="${CSS.escape(data.value)}"]`); if (!again) return; again.focus({ preventScroll: true }); if (from != null) again.setSelectionRange(from, to); };
}
addEventListener('hashchange', route);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go],[data-chat],[data-recalc],[data-paste]'); if (!b) return;
  if ('paste' in b.dataset) return openPaste();
  if (b.dataset.go) { if (CHAT_COVERS.matches && b.closest('#chat')) closeChat(); go(b.dataset.go); } else if ('chat' in b.dataset) toggleChat(); else recollect();
});

function fold(on = !state.slim) { state.slim = on; save(); $('#app').classList.toggle('slim', on); $('#fold').setAttribute('aria-label', on ? 'Expandir a barra' : 'Recolher a barra'); }
$('#fold').onclick = () => fold(); $('#finder').onclick = () => openSearch(true);
$('#nav').addEventListener('pointermove', e => { const b = e.target.closest('button'); if (b && ($('#app').classList.contains('slim') || innerWidth <= 760 || innerWidth <= 1100 && chatOpen())) { TIP.textContent = b.getAttribute('aria-label'); const r = b.getBoundingClientRect(); placeTip(r.right - 6, r.top - 13); } else hideTip(); });
$('#nav').addEventListener('pointerleave', hideTip);

addEventListener('load', e => { const i = e.target; if (i.tagName === 'IMG' && i.naturalHeight > 2.2 * i.naturalWidth) i.classList.add('tall'); }, true);

/* search: what to do first, then where to go and what the character has */
const COMMANDS = () => [
  ['Ações', [{ icon: glyph('paste'), label: 'Medir um item', run: () => go('compare', 'paste') }, { icon: glyph('search'), label: 'Achar o que comprar', run: () => go('upgrades', 'search') }, { icon: glyph('import'), label: 'Importar um personagem', run: () => go('settings', 'import') }, { icon: glyph('refresh'), label: 'Recalcular', run: recollect }, { icon: navIcon('assistant'), label: 'Perguntar ao assistente', keys: 'Ctrl+J', run: openChat }]],
  ['Telas', [...NAV.flatMap(([, pages]) => pages), ['settings', 'Configurações']].map(([id, label]) => ({ icon: navIcon(id), label, run: () => { go(id); $('#page').focus(); } }))],
  ['Equipamento', Object.entries(D.gear).map(([slot, i]) => ({ icon: itemPic(i.name, i.base), label: i.name, tone: i.rarity, note: slotName(slot), run: () => openFrom('gear', () => openGear(slot)) }))],
  ['Skills', D.groups.map((g, i) => ({ icon: gemPic(g.gems[0].name), label: g.gems[0].name, note: g.dps > 1 ? `${fmt(g.dps)} de DPS` : `nível ${g.gems[0].level}`, run: () => openFrom('gems', () => openSkill(i)) }))]
];
const openFrom = async (page, open) => { go(page); await new Promise(r => setTimeout(r, 60)); open(); $('#side button')?.focus(); };
let found = [], cursor = 0, focusBack = null;
const plainText = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const moveFound = i => { cursor = i; $$('#res [role=option]').forEach((li, n) => { li.classList.toggle('on', n === i); li.setAttribute('aria-selected', n === i); if (n === i) li.scrollIntoView({ block: 'nearest' }); }); $('#q').setAttribute('aria-activedescendant', `res-${i}`); };
function search() {
  const q = plainText($('#q').value.trim()); found = [];
  const groups = COMMANDS().slice(0, q ? 4 : 2).map(([title, list]) => [title, list.filter(c => plainText(`${c.label} ${c.note || ''}`).includes(q))]).filter(([, l]) => l.length);
  $('#res').innerHTML = groups.map(([title, list]) => `<li class="mgrp" role="presentation">${title}</li>${list.map(c => { const n = found.push(c) - 1; return `<li role="option" id="res-${n}" data-n="${n}">${c.icon}<span class="${c.tone || ''}">${esc(c.label)}</span><span class="sp"></span>${c.keys ? keyCaps(c.keys) : `<span class="m">${esc(c.note || '')}</span>`}</li>`; }).join('')}`).join('') || `<li class="m" style="padding:14px">Nada com esse nome. Procure por tela, item, skill ou ação.</li>`;
  moveFound(0); $('#res').scrollTop = 0;
}
function openSearch(on) { if (!D) return; $('#cmd').hidden = !on; if (on) { closeMenu(); closePopover(); focusBack = document.activeElement; $('#q').value = ''; search(); $('#q').focus(); } else focusBack?.focus?.(); }
const runFound = i => { const c = found[i]; if (c) { openSearch(false); c.run(); } };
$('#q').oninput = search;
$('#res').onclick = e => { const li = e.target.closest('[role=option]'); if (li) runFound(+li.dataset.n); };
$('#res').onpointermove = e => { const li = e.target.closest('[role=option]'); if (li && +li.dataset.n !== cursor) moveFound(+li.dataset.n); };
$('#cmd').onclick = e => { if (e.target.id === 'cmd') openSearch(false); };
$('#q').onkeydown = e => {
  if (e.key === 'Tab') e.preventDefault();
  const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (e.key === 'Enter') runFound(cursor);
  else if (by && found.length) { e.preventDefault(); moveFound((cursor + by + found.length) % found.length); }
};
addEventListener('keydown', e => {
  const key = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && key === 'k') { e.preventDefault(); openSearch($('#cmd').hidden); }
  else if (ctrl && key === 'b') { e.preventDefault(); fold(); }
  else if (ctrl && key === 'j') { e.preventDefault(); toggleChat(); }
  else if (key === 'escape') { if (!$('#cmd').hidden) openSearch(false); else if (!$('#log').classList.contains('shut')) openLog(false); else if (running(TALK.current) && $('#chat').contains(document.activeElement)) stopAsk(); else if ($('#side').contains(document.activeElement)) closeSide(); else if (chatOpen()) closeChat(); else closeSide(); }
});

/* window */
$('#chat-open').innerHTML = navIcon('assistant');
if (TAURI && window.__TAURI__.window) {
  const frame = window.__TAURI__.window.getCurrentWindow(), big = on => on ? ['w_restore', 'Restaurar'] : ['w_max', 'Maximizar'];
  const control = (act, icon, label) => `<button type="button" data-w="${act}" aria-label="${label}">${glyph(icon)}</button>`;
  $('#win').innerHTML = control('minimize', 'w_min', 'Minimizar') + control('toggleMaximize', ...big(false)) + control('close', 'w_close', 'Fechar'); $('#win').hidden = false;
  const paint = async () => { const [icon, label] = big(await frame.isMaximized()), b = $('[data-w=toggleMaximize]'); b.innerHTML = glyph(icon); b.setAttribute('aria-label', label); };
  $('#win').onclick = e => { const b = e.target.closest('button'); if (b) frame[b.dataset.w](); };
  frame.onResized?.(paint); paint();
}

/* data */
const LIVE_ENGINE = { on: false, modified: null, collecting: false };
const idleMessage = () => ({ icon: `<i class="dot${LIVE_ENGINE.on ? '' : ' off'}"></i>`, text: `${D.char.asc || D.char.class}, nível ${D.char.level}`, value: `${fmt(D.base.CombinedDPS)} de DPS` });
const labKey = () => `${D.build}|${D.modified}`;
function adopt(data) {
  D = data; T = null; LAB.result = null; $('#app').classList.remove('blank');
  if (state.labOf !== labKey() || !state.lab?.swaps) { state.labOf = labKey(); state.lab = freshLab(); }
  if (!stageAt(state.stage)) state.stage = ''; if (!stageAt(state.treeStage)) state.treeStage = '';
  LIVE_ENGINE.modified = D.modified; save(); route(); setIdle(idleMessage());
}
function progressText({ step, done, total }) { return step === 'engine' ? ['Carregando o motor', 0] : done < total ? ['Recalculando', done / total] : ['Finalizando', 1]; }
async function recollect() {
  if (LIVE_ENGINE.collecting) return;
  LIVE_ENGINE.collecting = true; let last = '';
  const bar = part => `<span class="run"><i style="--f:${part}"></i></span>`;
  const stop = await listen('collect-progress', e => { const [text, part] = progressText(e.payload); $('#wait .meter')?.style.setProperty('--f', part); if (text !== last) { last = text; say({ text, value: bar(part) }, { keep: true, log: false }); } else $('#isl > span:not(.out) .run i')?.style.setProperty('--f', part); });
  say({ text: 'Recalculando', value: bar(0) }, { keep: true, log: false });
  try { await api.recollect(); adopt(await api.data()); say({ icon: glyph('check'), text: 'Personagem atualizado', value: `${fmt(D.base.CombinedDPS)} de DPS` }); checkEngine(); }
  catch (e) { complain(e); const wait = $('#wait'); if (wait) { wait.textContent = ''; $$('#builds .go').forEach(x => { x.innerHTML = glyph('right'); }); } }
  stop(); LIVE_ENGINE.collecting = false; paintSave();
}
async function checkEngine() {
  let health = null; try { health = await api.health(); } catch {}
  LIVE_ENGINE.on = !!health; if (!D) return;
  setIdle(idleMessage());
  if (health?.modified && health.modified !== LIVE_ENGINE.modified) { LIVE_ENGINE.modified = health.modified; say({ icon: glyph('refresh'), text: 'Seu build mudou no Path of Building', value: 'Recalcular', run: recollect }); }
}
listen('item-captured', async ({ payload }) => { if (!D) return; const { item } = await addItems(payload.text); announce(item); if (item?.slot) { state.compareSlot = item.slot; save(); } if (['compare', 'upgrades'].includes(ROUTE.id)) route(); });
listen('stack-captured', async ({ payload }) => { if (!D) return; await needMarket(); countPile(payload); });
addEventListener('focus', () => { if (D && TAURI && !LIVE_ENGINE.collecting) checkEngine(); });

/* first use */
async function welcome(again) {
  $('#app').classList.add('blank'); $('#top').innerHTML = '<h1>Boas-vindas</h1>';
  const page = $('#page');
  if (!TAURI) { page.innerHTML = empty('Abra pelo aplicativo', 'As telas precisam do motor do Path of Building, que só roda no app.'); return; }
  try { await needChoices(); } catch (e) { return complain(e); }
  if (again && !CHOICES.builds.length) say({ icon: glyph('search'), text: 'Ainda não achei nenhum build' });
  page.innerHTML = CHOICES.builds.length
    ? `<div class="void first" style="max-width:520px"><h2>Escolha o seu personagem</h2><p>São os builds salvos no seu Path of Building. Dá para trocar depois, em Configurações.</p><div id="builds" class="stack" style="gap:4px">${CHOICES.builds.map(b => `<button type="button" class="acct" data-name="${esc(b.name)}" style="background:var(--bg1);min-height:60px">${navIcon('character')}<span><b>${esc(b.name)}</b><small>salvo ${ago(b.modified)}</small></span><span class="go">${glyph('right')}</span></button>`).join('')}</div><p id="wait" role="status"></p><p class="m">Ou traga outro personagem:</p>${importForm()}</div>`
    : `<div class="void first"><h2>Falta o seu personagem</h2><p>O app lê o personagem do Path of Building para Path of Exile 2.</p><ol><li><i>1</i><span>Instale o ${extLink('https://pathofbuilding.community', 'Path of Building Community')}.</span></li><li><i>2</i><span>Em Import/Export Build, entre com a sua conta e importe o personagem.</span></li><li><i>3</i><span>Salve o build com ${keyCaps('Ctrl+S')} e volte aqui.</span></li></ol>${button('Já salvei, procurar de novo', { icon: 'refresh', kind: 'pri', data: 'id="again"' })}<p class="m">Já tem um link ou código do Path of Building?</p>${importForm()}<p id="wait" role="status"></p></div>`;
  wireImport();
  $('#again')?.addEventListener('click', () => welcome(true));
  $('#builds')?.addEventListener('click', async e => {
    const b = e.target.closest('.acct'); if (!b || LIVE_ENGINE.collecting) return;
    try { await api.choose({ ...CHOICES.settings, build: b.dataset.name }); } catch (err) { return complain(err); }
    b.lastElementChild.innerHTML = busyMark; $('#wait').innerHTML = `Medindo peças, suportes e níveis. Leva um ou dois minutos.${meter(0)}`;
    recollect();
  });
}

async function start() {
  if (state.slim) fold(true);
  const data = await api.data().catch(() => null);
  if (TAURI) { checkUpdate(); setInterval(checkUpdate, 6 * 3600e3); }
  // data from another version of the app is collected again with the build already in use
  if (data?.version === DATA_VERSION) { adopt(data); if (state.chatOpen && !CHAT_COVERS.matches) openChat(); if (TAURI) checkEngine(); }
  else if (data && TAURI) {
    $('#app').classList.add('blank'); $('#top').innerHTML = '<h1>Atualizando</h1>';
    $('#page').innerHTML = empty('Medindo o seu personagem de novo', 'Esta versão mostra mais coisas, e os dados salvos são da anterior. Leva um ou dois minutos.');
    await recollect(); if (!D) welcome();
  } else welcome();
}
start();
