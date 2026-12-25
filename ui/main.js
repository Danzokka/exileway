/* shell: navigation, search, window and start */
const NAV = [
  ['Path of Leveling', [['leveling', 'Trilha'], ['library', 'Builds guardados'], ['patch', 'Notas de patch'], ['character', 'Personagem'], ['history', 'Histórico'], ['session', 'Sessão'], ['maps', 'Mapas'], ['death', 'Entender a morte'], ['gear', 'Equipamento'], ['gems', 'Gemas'], ['tree', 'Árvore'], ['atlas', 'Atlas'], ['areas', 'Áreas e notas'], ['fight', 'Dano real'], ['lab', 'E se']]],
  ['Upgrades', [['upgrades', 'Fila de upgrades'], ['compare', 'Comparar'], ['wishlist', 'Lista de desejos']]],
  ['Economia', [['market', 'Mercado'], ['stash', 'Stash'], ['sales', 'Vendas'], ['ledger', 'Livro-caixa'], ['crafting', 'Crafts'], ['recipes', 'Crafts da liga']]]
];
const navButton = (id, label, data = `data-go="${id}"`) => `<button type="button" ${data} aria-label="${label}">${navIcon(id)}<span>${label}</span></button>`;
$('#nav').innerHTML = `<button type="button" id="who" class="who" aria-haspopup="listbox" aria-label="Trocar de personagem"></button><button type="button" class="finder" id="finder" aria-label="Buscar">${glyph('search').replace('class="g"', 'class="nv"')}<span>Buscar</span>${keyCaps('Ctrl+K')}</button>${NAV.map(([title, pages]) => `<small><i>${title}</i></small>${pages.map(([id, l]) => navButton(id, l)).join('')}`).join('')}<span class="sp"></span>${navButton('settings', 'Configurações')}<button type="button" id="fold" aria-label="Recolher a barra">${glyph('sidebar').replace('class="g"', 'class="nv"')}<span>Recolher</span><em>Ctrl B</em></button>`;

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
  dropCharts(); hideTip(); closeMenu(); closePopover(); if (!(same && $('#side:not(.shut) :is(#paste,#tag-editor)'))) closeSide();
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
  const b = e.target.closest('[data-go],[data-chat],[data-recalc],[data-paste],[data-guide]'); if (!b) return;
  if ('paste' in b.dataset) return openPaste();
  if ('guide' in b.dataset) return pickGuide();
  if (b.dataset.go) { if (CHAT_COVERS.matches && b.closest('#chat')) closeChat(); go(b.dataset.go); } else if ('chat' in b.dataset) toggleChat(); else refreshCharacter();
});

function fold(on = !state.slim) { state.slim = on; save(); $('#app').classList.toggle('slim', on); $('#fold').setAttribute('aria-label', on ? 'Expandir a barra' : 'Recolher a barra'); }
$('#fold').onclick = () => fold(); $('#finder').onclick = () => openSearch(true);
$('#nav').addEventListener('pointermove', e => { const b = e.target.closest('button'); if (b && ($('#app').classList.contains('slim') || innerWidth <= 760 || innerWidth <= 1100 && chatOpen())) { TIP.textContent = b.getAttribute('aria-label'); const r = b.getBoundingClientRect(); placeTip(r.right - 6, r.top - 13); } else hideTip(); });
$('#nav').addEventListener('pointerleave', hideTip);

addEventListener('load', e => { const i = e.target; if (i.tagName === 'IMG' && i.naturalHeight > 2.2 * i.naturalWidth) i.classList.add('tall'); }, true);

/* search: what to do first, then where to go and what the character has */
const COMMANDS = () => [
  ['Ações', [{ icon: glyph('paste'), label: 'Medir um item', run: () => go('compare', 'paste') }, { icon: glyph('search'), label: 'Achar o que comprar', run: () => go('upgrades', 'search') }, { icon: glyph('import'), label: 'Importar um personagem', run: () => go('settings', 'import') }, { icon: glyph('refresh'), label: 'Atualizar o personagem', run: refreshCharacter }, { icon: navIcon('assistant'), label: 'Perguntar ao assistente', keys: 'Ctrl+J', run: openChat }]],
  ['Telas', [...NAV.flatMap(([, pages]) => pages), ['settings', 'Configurações']].map(([id, label]) => ({ icon: navIcon(id), label, run: () => { go(id); $('#page').focus(); } }))],
  ['Equipamento', Object.entries(D.gear).map(([slot, i]) => ({ icon: itemPic(i.name, i.base), label: i.name, tone: i.rarity, note: slotName(slot), run: () => openFrom('gear', () => openGear(slot)) }))],
  ['Skills', D.groups.map((g, i) => ({ icon: gemPic(g.gems[0].name), label: g.gems[0].name, note: g.dps > 1 ? `${fmt(g.dps)} de DPS` : `nível ${g.gems[0].level}`, run: () => openFrom('gems', () => openSkill(i)) }))],
  ['Favoritos do Mercado', state.favorites.map(name => { const q = MARKET.byName?.get(name); return { icon: quotePic(q), label: name, note: q ? priceNote(q) : '', run: () => go('market', encodeURIComponent(name)) }; })]
];
const openFrom = async (page, open) => { go(page); await new Promise(r => setTimeout(r, 60)); open(); $('#side button')?.focus(); };
let found = [], cursor = 0, focusBack = null;
const plainText = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const moveFound = i => { cursor = i; $$('#res [role=option]').forEach((li, n) => { li.classList.toggle('on', n === i); li.setAttribute('aria-selected', n === i); if (n === i) li.scrollIntoView({ block: 'nearest' }); }); $('#q').setAttribute('aria-activedescendant', `res-${i}`); };
function search() {
  const q = plainText($('#q').value.trim()); found = [];
  const groups = COMMANDS().filter((_, i) => q || i < 2 || i === 4).map(([title, list]) => [title, list.filter(c => plainText(`${c.label} ${c.note || ''}`).includes(q))]).filter(([, l]) => l.length);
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
const LIVE_ENGINE = { on: false, awaiting: false, modified: null, main: null, collecting: false };
const idleMessage = () => ({ icon: `<i class="dot${LIVE_ENGINE.on ? '' : ' off'}"></i>`, text: `${D.char.asc || D.char.class}, nível ${D.char.level}`, value: `${fmt(D.base.CombinedDPS)} de DPS` });
const labKey = () => `${D.build}|${D.modified}|${D.main}`;
function adopt(data) {
  D = data; T = null; LAB.result = null; $('#app').classList.remove('blank');
  if (state.labOf !== labKey() || !state.lab?.swaps) { state.labOf = labKey(); state.lab = freshLab(); }
  if (!stageAt(state.stage)) state.stage = ''; if (!stageAt(state.treeStage)) state.treeStage = '';
  LIVE_ENGINE.modified = D.modified; LIVE_ENGINE.main = D.main; paintWho(); save(); route().then(watchPrices); setIdle(idleMessage());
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
/* the character in use, and the others one click away */
function paintWho() {
  $('#who').innerHTML = `${navIcon('character')}<span><b class="t2">${esc(D.build)}</b><small class="t2${GAME.state === 'behind' ? ' wa' : ''}">${GAME.state === 'behind' ? `nível ${GAME.saved}, no jogo ${GAME.level}` : `${esc(D.char.asc || D.char.class)}, nível ${D.char.level}`}</small></span>${glyph('updown')}`;
}
const IMPORT = '+import';
async function openWho() {
  try { await needChoices(); } catch (e) { return complain(e); }
  const face = `<span class="big">${navIcon('character')}</span>`;
  openMenu($('#who'), [...(CHOICES?.builds || []).map(b => [b.name, b.name, { icon: face, note: whoIs(b), end: `salvo ${ago(b.modified)}` }]), [IMPORT, 'Trazer outro personagem', { icon: `<span class="big">${glyph('import')}</span>`, note: 'Por link ou código do Path of Building' }]],
    { value: D.build, width: 340, pick: name => { if (name === IMPORT) openRefresh('Trazer outro personagem'); else if (name !== D.build) useBuild(name); } });
}
async function useBuild(name) {
  if (LIVE_ENGINE.collecting) return say({ icon: glyph('k_clock'), text: 'Espere a medição terminar para trocar' });
  try {
    if (!await api.useBuild(name)) return recollect();
    adopt(await api.data()); say({ icon: glyph('check'), text: `${name} em uso`, value: `${fmt(D.base.CombinedDPS)} de DPS` });
  } catch (e) { complain(e); }
}
$('#who').onclick = openWho;

/* measuring the same file again changes nothing, so an old file asks for a new one */
async function refreshCharacter() {
  if (LIVE_ENGINE.collecting) return;
  let health; try { health = await api.health(); } catch (e) { return complain(e); }
  if (!D || health.build !== D.build || health.modified !== D.modified) return recollect();
  openRefresh('Atualizar o personagem');
}
function openRefresh(title) {
  if (ROUTE.id === 'settings') return go('settings', 'import');
  openSide(title, `<section class="sec"><p>O app mede o que está salvo no Path of Building. O último save de <b class="b">${esc(D.build)}</b> é nível <b class="b">${D.char.level}</b>, ${new Date(D.modified).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}.${GAME.state === 'behind' ? ` No jogo ele já está no <b class="wa">${GAME.level}</b>.` : ''}</p></section>
    <section class="sec"><h3>Pelo Path of Building</h3><ol class="how2"><li>Abra o build <b>${esc(D.build)}</b> e vá em <b>Import/Export Build</b>.</li><li>Na primeira vez, entre com a conta em <b>Authorize with Path of Exile</b>.</li><li>Escolha ${GAME.name ? `<b>${esc(GAME.name)}</b>` : 'o personagem'} e clique em <b>Passive Tree and Jewels</b> e em <b>Items and Skills</b>.</li><li>Salve com ${keyCaps('Ctrl+S')}.</li></ol><div id="pob-step">${button('Abrir o Path of Building', { icon: 'ext', kind: 'pri', data: 'id="open-pob"' })}</div></section>
    <section class="sec"><h3>Por link ou código</h3>${importForm()}</section>
    <section class="sec">${button('Medir de novo o mesmo save', { icon: 'refresh', kind: 'gh', data: 'id="same-save"' })}</section>`);
  wireImport();
  $('#open-pob').onclick = async () => { let opened = false; try { opened = await api.openPob(); } catch (e) { return complain(e); }
    if (!opened) return say({ icon: glyph('warn'), text: 'Não achei o Path of Building nesta máquina' });
    LIVE_ENGINE.awaiting = true; if ($('#pob-step')) $('#pob-step').innerHTML = `<p class="acts" role="status">${busyMark}<span>Esperando você salvar no Path of Building</span></p>`; };
  $('#same-save').onclick = () => { closeSide(); recollect(); };
}

async function checkEngine() {
  let health = null; try { health = await api.health(); } catch {}
  const was = LIVE_ENGINE.on; LIVE_ENGINE.on = !!health; if (!D) return;
  if (was !== LIVE_ENGINE.on) setIdle(idleMessage());
  if (health?.modified && (health.modified !== LIVE_ENGINE.modified || health.main && health.main !== LIVE_ENGINE.main)) { LIVE_ENGINE.modified = health.modified; LIVE_ENGINE.main = health.main; LIVE_ENGINE.awaiting = false; if ($('#pob-step')) closeSide(); return recollect(); }
  checkGame();
  const fresh = health?.newest;
  if (fresh && fresh.name !== D.build && fresh.modified > Math.max(D.modified, state.seenBuild || 0)) { state.seenBuild = fresh.modified; save(); say({ icon: navIcon('character'), text: `${fresh.name} foi salvo no Path of Building`, value: 'Usar', run: () => useBuild(fresh.name) }); }
}
listen('item-captured', async ({ payload }) => { if (!D) return; const { item } = await addItems(payload.text); announce(item); if (item?.slot) { state.compareSlot = item.slot; save(); } if (['compare', 'upgrades'].includes(ROUTE.id)) route(); });
listen('stack-captured', async ({ payload }) => { if (!D) return; await needMarket(); countPile(payload); });
listen('tab-read', ({ payload }) => { if (D) openTab(payload); });
listen('item-question', async ({ payload }) => { if (!D) return; await openChat(); attachItems(payload); });
listen('capture-failed', ({ payload }) => { if (D) say({ icon: glyph('warn'), text: errorText(payload) }); });
const WATCH_MS = 5000;
const watchBuild = () => { if (D && TAURI && !LIVE_ENGINE.collecting && (!document.hidden || LIVE_ENGINE.awaiting)) checkEngine(); };
addEventListener('focus', watchBuild); setInterval(watchBuild, WATCH_MS);
/* com o app aberto o dia todo, o preço de cada dia é guardado mesmo sem abrir o Mercado */
const watchPrices = () => { if (D && TAURI && tracked().length) needMarket(); };
// needMarket só busca de novo depois de uma hora; checar de hora em hora cairia sempre um pouco antes
setInterval(watchPrices, 600e3);

/* first use */
async function welcome(again) {
  $('#app').classList.add('blank'); $('#top').innerHTML = '<h1>Boas-vindas</h1>';
  const page = $('#page');
  if (!TAURI) { page.innerHTML = empty('Abra pelo aplicativo', 'As telas precisam do motor do Path of Building, que só roda no app.'); return; }
  try { await needChoices(); } catch (e) { return complain(e); }
  if (again && !CHOICES.builds.length) say({ icon: glyph('search'), text: 'Ainda não achei nenhum build' });
  page.innerHTML = CHOICES.builds.length
    ? `<div class="void first" style="max-width:520px"><h2>Escolha o seu personagem</h2><p>São os builds salvos no seu Path of Building. Dá para trocar depois, em Configurações.</p><div id="builds" class="stack" style="gap:4px">${CHOICES.builds.map(b => `<button type="button" class="acct" data-name="${esc(b.name)}" style="background:var(--bg1);min-height:60px">${navIcon('character')}<span><b>${esc(b.name)}</b><small>${b.level ? `${whoIs(b)}, ` : ''}salvo ${ago(b.modified)}</small></span><span class="go">${glyph('right')}</span></button>`).join('')}</div><p id="wait" role="status"></p><p class="m">Ou traga outro personagem:</p>${importForm()}</div>`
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
  await loadStash();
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
