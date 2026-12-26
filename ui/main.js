/* shell: navigation, search, window and start */
const NAV = () => [
  ['Path of Leveling', ['leveling', 'library', 'patch', 'character', 'history', 'session', 'maps', 'death', 'gear', 'gems', 'tree', 'atlas', 'areas', 'fight', 'lab']],
  ['Upgrades', ['upgrades', 'compare', 'wishlist']],
  [tr('shell.economy'), ['market', 'stash', 'sales', 'ledger', 'crafting', 'recipes']]
];
const navButton = id => { const label = tr(`nav.${id}`); return `<button type="button" data-go="${id}" aria-label="${label}">${navIcon(id)}<span>${label}</span></button>`; };
const paintNav = () => { $('#nav').innerHTML = `<button type="button" id="who" class="who" aria-haspopup="listbox" aria-label="${tr('shell.switch_character')}"></button><button type="button" class="finder" id="finder" aria-label="${tr('common.search')}">${glyph('search').replace('class="g"', 'class="nv"')}<span>${tr('common.search')}</span>${keyCaps('Ctrl+K')}</button>${NAV().map(([title, pages]) => `<small><i>${title}</i></small>${pages.map(navButton).join('')}`).join('')}<span class="sp"></span>${navButton('settings')}<button type="button" id="fold">${glyph('sidebar').replace('class="g"', 'class="nv"')}<span>${tr('shell.fold')}</span><em>Ctrl B</em></button>`;
  $('#fold').setAttribute('aria-label', tr(state.slim ? 'shell.unfold_bar' : 'shell.fold_bar')); $('#fold').onclick = () => fold(); $('#finder').onclick = () => openSearch(true); $('#who').onclick = openWho;
  markNav();
};

const ROUTE = { id: '', turn: 0 };
const markNav = (id = ROUTE.id) => $$('#nav [data-go]').forEach(b => b.dataset.go === id ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
/* `to` is a page, or page/part to open one piece of it */
function go(to, part) { const target = part ? `${to}/${part}` : to; if (location.hash.slice(1) === target) return route(); location.hash = target; }
async function route() {
  if (!D) return;
  const [wanted, part] = location.hash.slice(1).split('/'), id = PAGES[wanted] ? wanted : 'character', page = PAGES[id], turn = ++ROUTE.turn, box = $('#page');
  markNav(id);
  // a screen that is measuring shows where it is before the numbers arrive
  const slow = page.need && ROUTE.id !== id ? setTimeout(() => { if (turn !== ROUTE.turn) return; ROUTE.id = ''; dropCharts(); closeSide(); $('#top').innerHTML = `<h1>${tr(`nav.${id}`)}</h1><span class="m">${tr('shell.measuring')}</span>`; box.innerHTML = `<section class="pan"><div class="in skel" style="gap:18px;padding:20px">${[40, 72, 64, 80, 56].map(w => `<i style="width:${w}%;justify-self:start"></i>`).join('')}</div></section>`; }, 120) : 0;
  try { await page.need?.(); } catch (e) { complain(e); }
  clearTimeout(slow); if (turn !== ROUTE.turn) return;
  const same = ROUTE.id === id, at = box.scrollTop, held = same ? heldField() : null; ROUTE.id = id;
  dropCharts(); hideTip(); closeMenu(); closePopover(); if (!(same && $('#side:not(.shut) :is(#paste,#tag-editor)'))) closeSide();
  $('#top').innerHTML = `<h1>${tr(`nav.${id}`)}</h1>${page.top()}`; box.innerHTML = page.html();
  box.scrollTop = same ? at : 0; document.title = `${tr(`nav.${id}`)} · ExileWay`;
  await page.run(part); held?.(); contextChanged(); syncTour();
  if (part) history.replaceState(null, '', `#${id}`);
}
/* a screen painted again gives the focus back to the same control */
function heldField() {
  const el = document.activeElement, home = el?.closest('[id]')?.id, data = el && [...el.attributes].find(a => a.name.startsWith('data-')), from = el?.selectionStart, to = el?.selectionEnd;
  if (!el?.closest('#page,#top') || !(el.id || data)) return null;
  return () => { const again = $(el.id ? `#${el.id}` : `#${home} [${data.name}="${CSS.escape(data.value)}"]`); if (!again) return; again.focus({ preventScroll: true }); if (from != null) again.setSelectionRange(from, to); };
}
addEventListener('hashchange', route);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-go],[data-chat],[data-recalc],[data-paste],[data-guide]'); if (!b) return;
  if ('paste' in b.dataset) return openPaste();
  if ('guide' in b.dataset) return pickGuide();
  if (b.dataset.go) { if (CHAT_COVERS.matches && b.closest('#chat')) closeChat(); go(b.dataset.go); } else if ('chat' in b.dataset) toggleChat(); else refreshCharacter();
});

function fold(on = !state.slim) { state.slim = on; save(); $('#app').classList.toggle('slim', on); $('#fold').setAttribute('aria-label', tr(on ? 'shell.unfold_bar' : 'shell.fold_bar')); }
paintNav();
$('#nav').addEventListener('pointermove', e => { const b = e.target.closest('button'); if (b && ($('#app').classList.contains('slim') || innerWidth <= 760 || innerWidth <= 1100 && chatOpen())) { TIP.textContent = b.getAttribute('aria-label'); const r = b.getBoundingClientRect(); placeTip(r.right - 6, r.top - 13); } else hideTip(); });
$('#nav').addEventListener('pointerleave', hideTip);

addEventListener('load', e => { const i = e.target; if (i.tagName === 'IMG' && i.naturalHeight > 2.2 * i.naturalWidth) i.classList.add('tall'); }, true);

/* search: what to do first, then where to go and what the character has */
const COMMANDS = () => [
  [tr('shell.actions'), [{ icon: glyph('paste'), label: tr('common.measure_item'), run: () => go('compare', 'paste') }, { icon: glyph('search'), label: tr('shell.find_buy'), run: () => go('upgrades', 'search') }, { icon: glyph('import'), label: tr('shell.import_character'), run: () => go('settings', 'import') }, { icon: glyph('refresh'), label: tr('shell.update_character'), run: refreshCharacter }, { icon: navIcon('assistant'), label: tr('shell.ask_assistant'), keys: 'Ctrl+J', run: openChat }]],
  [tr('shell.screens'), [...NAV().flatMap(([, pages]) => pages), 'settings'].map(id => ({ icon: navIcon(id), label: tr(`nav.${id}`), run: () => { go(id); $('#page').focus(); } }))],
  [tr('nav.gear'), Object.entries(D.gear).map(([slot, i]) => ({ icon: itemPic(i.name, i.base), label: i.name, tone: i.rarity, note: slotName(slot), run: () => openFrom('gear', () => openGear(slot)) }))],
  ['Skills', filledGroups().map(g => ({ icon: gemPic(g.gems[0].name), label: g.gems[0].name, note: g.dps > 1 ? tr('common.of_dps', { amount: fmt(g.dps) }) : tr('common.level_n', { level: g.gems[0].level }), run: () => openFrom('gems', () => openSkill(D.groups.indexOf(g))) }))],
  [tr('shell.favorites'), state.favorites.map(name => { const q = MARKET.byName?.get(name); return { icon: quotePic(q), label: name, note: q ? priceNote(q) : '', run: () => go('market', encodeURIComponent(name)) }; })]
];
const openFrom = async (page, open) => { go(page); await new Promise(r => setTimeout(r, 60)); open(); $('#side button')?.focus(); };
let found = [], cursor = 0, focusBack = null;
const plainText = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const moveFound = i => { cursor = i; $$('#res [role=option]').forEach((li, n) => { li.classList.toggle('on', n === i); li.setAttribute('aria-selected', n === i); if (n === i) li.scrollIntoView({ block: 'nearest' }); }); $('#q').setAttribute('aria-activedescendant', `res-${i}`); };
function search() {
  const q = plainText($('#q').value.trim()); found = [];
  const groups = COMMANDS().filter((_, i) => q || i < 2 || i === 4).map(([title, list]) => [title, list.filter(c => plainText(`${c.label} ${c.note || ''}`).includes(q))]).filter(([, l]) => l.length);
  $('#res').innerHTML = groups.map(([title, list]) => `<li class="mgrp" role="presentation">${title}</li>${list.map(c => { const n = found.push(c) - 1; return `<li role="option" id="res-${n}" data-n="${n}">${c.icon}<span class="${c.tone || ''}">${esc(c.label)}</span><span class="sp"></span>${c.keys ? keyCaps(c.keys) : `<span class="m">${esc(c.note || '')}</span>`}</li>`; }).join('')}`).join('') || `<li class="m" style="padding:14px">${tr('shell.nothing_found')}</li>`;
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
let paintWindow = () => {};
$('#chat-open').innerHTML = navIcon('assistant');
if (TAURI && window.__TAURI__.window) {
  const frame = window.__TAURI__.window.getCurrentWindow(), big = on => on ? ['w_restore', tr('shell.restore')] : ['w_max', tr('shell.maximize')];
  const control = (act, icon, label) => `<button type="button" data-w="${act}" aria-label="${label}">${glyph(icon)}</button>`;
  const paint = async () => { const [icon, label] = big(await frame.isMaximized()), b = $('[data-w=toggleMaximize]'); b.innerHTML = glyph(icon); b.setAttribute('aria-label', label); };
  $('#win').onclick = e => { const b = e.target.closest('button'); if (b) frame[b.dataset.w](); };
  paintWindow = () => { $('#win').innerHTML = control('minimize', 'w_min', tr('shell.minimize')) + control('toggleMaximize', ...big(false)) + control('close', 'w_close', tr('common.close')); $('#win').hidden = false; paint(); };
  frame.onResized?.(paint); paintWindow();
}

/* escreve de novo, no idioma escolhido, o que está na tela; o que a pessoa digitou fica, e os avisos já dados ficam como foram ditos */
async function repaint() {
  paintNav(); paintWindow(); paintExample(); if (!D) return;
  const typed = $$('#page :is(input,textarea)[id]').map(field => [`#${field.id}`, field.value]), ask = $('#ask')?.value;
  respellNumbers(); paintWho(); setIdle(idleMessage()); paintLog(); paintUnseen();
  if (CHAT.agents) { drawChat(); if (ask) $('#ask').value = ask; paintBusy(); }
  await route();
  typed.forEach(([id, text]) => { const field = $(id); if (text && field && !field.value) { field.value = text; field.dispatchEvent(new Event('input', { bubbles: true })); } });
}

/* data */
const LIVE_ENGINE = { on: false, awaiting: false, modified: null, main: null, collecting: false };
const idleMessage = () => ({ icon: `<i class="dot${LIVE_ENGINE.on ? '' : ' off'}"></i>`, text: IN_EXAMPLE ? D.build : tr('common.class_level', { name: D.char.asc || D.char.class, level: D.char.level }), value: tr('common.of_dps', { amount: fmt(D.base.CombinedDPS) }) });
function adopt(data) {
  useCharacter(data); $('#app').classList.remove('blank');
  const due = tourDue();
  if (state.labOf !== labKey() || !state.lab?.swaps) { state.labOf = labKey(); state.lab = freshLab(); }
  if (!stageAt(state.stage)) state.stage = ''; if (!stageAt(state.treeStage)) state.treeStage = '';
  LIVE_ENGINE.modified = D.modified; LIVE_ENGINE.main = D.main; paintWho(); save(); paintExample(); setIdle(idleMessage()); route().then(() => { watchPrices(); if (due) startTour(); });
}
function progressText({ step, done, total }) { return step === 'engine' ? [tr('shell.engine_loading'), 0] : done < total ? [tr('shell.recalculating'), done / total] : [tr('shell.finishing'), 1]; }
async function recollect() {
  if (LIVE_ENGINE.collecting) return;
  LIVE_ENGINE.collecting = true; let last = '';
  const bar = part => `<span class="run"><i style="--f:${part}"></i></span>`;
  const stop = await listen('collect-progress', e => { const [text, part] = progressText(e.payload); $('#wait .meter')?.style.setProperty('--f', part); if (text !== last) { last = text; say({ text, value: bar(part) }, { keep: true, log: false }); } else $('#isl > span:not(.out) .run i')?.style.setProperty('--f', part); });
  say({ text: tr('shell.recalculating'), value: bar(0) }, { keep: true, log: false });
  try { await api.recollect(); adopt(await api.data()); say({ icon: glyph('check'), text: tr('shell.character_updated'), value: tr('common.of_dps', { amount: fmt(D.base.CombinedDPS) }) }); checkEngine(); }
  catch (e) { complain(e); const wait = $('#wait'); if (wait) { wait.textContent = ''; $$('#builds .go').forEach(x => { x.innerHTML = glyph('right'); }); } }
  stop(); LIVE_ENGINE.collecting = false; paintSave();
}
/* the character in use, and the others one click away */
function paintWho() {
  $('#who').innerHTML = `${navIcon('character')}<span><b class="t2">${esc(D.build)}</b><small class="t2${GAME.state === 'behind' ? ' wa' : ''}">${GAME.state === 'behind' ? tr('shell.level_behind', GAME) : tr('common.class_level', { name: esc(D.char.asc || D.char.class), level: D.char.level })}</small></span>${glyph('updown')}`;
}
const IMPORT = '+import';
async function openWho() {
  try { await needChoices(); } catch (e) { return complain(e); }
  const face = `<span class="big">${navIcon('character')}</span>`;
  openMenu($('#who'), [...(CHOICES?.builds || []).map(b => [b.name, b.name, { icon: face, note: whoIs(b), end: tr('settings.saved', { ago: ago(b.modified) }) }]), [IMPORT, tr('shell.bring_other'), { icon: `<span class="big">${glyph('import')}</span>`, note: tr('shell.bring_other_note') }]],
    { value: D.build, width: 340, pick: name => { if (name === IMPORT) openRefresh(tr('shell.bring_other')); else if (name !== D.build) useBuild(name); } });
}
async function useBuild(name) {
  if (LIVE_ENGINE.collecting) return say({ icon: glyph('k_clock'), text: tr('shell.wait_measure') });
  try {
    if (!await api.useBuild(name)) return recollect();
    adopt(await api.data()); say({ icon: glyph('check'), text: tr('shell.in_use', { name }), value: tr('common.of_dps', { amount: fmt(D.base.CombinedDPS) }) });
  } catch (e) { complain(e); }
}

/* measuring the same file again changes nothing, so an old file asks for a new one */
async function refreshCharacter() {
  if (LIVE_ENGINE.collecting) return;
  let health; try { health = await api.health(); } catch (e) { return complain(e); }
  if (!D || health.build !== D.build || health.modified !== D.modified) return recollect();
  openRefresh(tr('shell.update_character'));
}
function openRefresh(title) {
  if (IN_EXAMPLE || ROUTE.id === 'settings') return go('settings', 'import');
  openSide(title, `<section class="sec"><p>${tr('shell.last_save', { build: esc(D.build), level: D.char.level, date: new Date(D.modified).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }) })}${GAME.state === 'behind' ? ` ${tr('shell.game_ahead', GAME)}` : ''}</p></section>
    <section class="sec"><h3>${tr('shell.by_pob')}</h3><ol class="how2"><li>${tr('shell.pob_step_open', { build: esc(D.build) })}</li><li>${tr('shell.pob_step_login')}</li><li>${tr('shell.pob_step_import', { name: GAME.name ? `<b>${esc(GAME.name)}</b>` : tr('shell.the_character') })}</li><li>${tr('shell.pob_step_save', { keys: keyCaps('Ctrl+S') })}</li></ol><div id="pob-step">${button(tr('shell.open_pob'), { icon: 'ext', kind: 'pri', data: 'id="open-pob"' })}</div></section>
    <section class="sec"><h3>${tr('shell.by_link')}</h3>${importForm()}</section>
    <section class="sec">${button(tr('shell.same_save'), { icon: 'refresh', kind: 'gh', data: 'id="same-save"' })}</section>`);
  wireImport();
  $('#open-pob').onclick = async () => { let opened = false; try { opened = await api.openPob(); } catch (e) { return complain(e); }
    if (!opened) return say({ icon: glyph('warn'), text: tr('shell.pob_missing') });
    LIVE_ENGINE.awaiting = true; if ($('#pob-step')) $('#pob-step').innerHTML = `<p class="acts" role="status">${busyMark}<span>${tr('shell.waiting_save')}</span></p>`; };
  $('#same-save').onclick = () => { closeSide(); recollect(); };
}

async function checkEngine() {
  let health = null; try { health = await api.health(); } catch {}
  const was = LIVE_ENGINE.on; LIVE_ENGINE.on = !!health; if (!D) return;
  if (was !== LIVE_ENGINE.on) setIdle(idleMessage());
  if (health?.modified && (health.modified !== LIVE_ENGINE.modified || health.main && health.main !== LIVE_ENGINE.main)) { LIVE_ENGINE.modified = health.modified; LIVE_ENGINE.main = health.main; LIVE_ENGINE.awaiting = false; if ($('#pob-step')) closeSide(); return recollect(); }
  checkGame();
  const fresh = health?.newest;
  if (fresh && fresh.name !== D.build && fresh.modified > Math.max(D.modified, state.seenBuild || 0)) { state.seenBuild = fresh.modified; save(); say({ icon: navIcon('character'), text: tr('shell.build_saved', { name: fresh.name }), value: tr('shell.use'), run: () => useBuild(fresh.name) }); }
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
  $('#app').classList.add('blank'); $('#top').innerHTML = `<h1>${tr('shell.welcome')}</h1>`;
  const page = $('#page'); TOUR.welcomed = true;
  if (!TAURI) { page.innerHTML = empty(tr('common.open_app'), tr('shell.needs_engine')); return; }
  try { await needChoices(); } catch (e) { return complain(e); }
  if (again && !CHOICES.builds.length) say({ icon: glyph('search'), text: tr('shell.still_no_build') });
  page.innerHTML = CHOICES.builds.length
    ? `<div class="void first" style="max-width:520px"><h2>${tr('shell.choose_character')}</h2><p>${tr('shell.choose_note')}</p><div id="builds" class="stack" style="gap:4px">${CHOICES.builds.map(b => `<button type="button" class="acct" data-name="${esc(b.name)}" style="background:var(--bg1);min-height:60px">${navIcon('character')}<span><b>${esc(b.name)}</b><small>${b.level ? `${whoIs(b)}, ` : ''}${tr('settings.saved', { ago: ago(b.modified) })}</small></span><span class="go">${glyph('right')}</span></button>`).join('')}</div><p id="wait" role="status"></p><p class="m">${tr('shell.or_bring')}</p>${importForm()}${exampleOffer()}</div>`
    : `<div class="void first"><h2>${tr('shell.no_character')}</h2><p>${tr('shell.no_character_note')}</p><ol><li><i>1</i><span>${tr('shell.first_install', { link: extLink('https://pathofbuilding.community', 'Path of Building Community') })}</span></li><li><i>2</i><span>${tr('shell.first_import')}</span></li><li><i>3</i><span>${tr('shell.first_save', { keys: keyCaps('Ctrl+S') })}</span></li></ol><div class="acts" style="justify-content:center">${button(tr('shell.look_again'), { icon: 'refresh', kind: 'pri', data: 'id="again"' })}${exampleOffer()}</div><p class="m">${tr('shell.have_link')}</p>${importForm()}<p id="wait" role="status"></p></div>`;
  wireImport(); $('#see-example').onclick = enterExample;
  $('#again')?.addEventListener('click', () => welcome(true));
  $('#builds')?.addEventListener('click', async e => {
    const b = e.target.closest('.acct'); if (!b || LIVE_ENGINE.collecting) return;
    try { await api.choose({ build: b.dataset.name }); } catch (err) { return complain(err); }
    b.lastElementChild.innerHTML = busyMark; $('#wait').innerHTML = `${tr('settings.measuring')}${meter(0)}`;
    recollect();
  });
  measureOwn();
}

async function start() {
  // a página e o Rust precisam concordar sobre o exemplo antes de ler qualquer dado
  if (TAURI) try { await api.useExample(IN_EXAMPLE ? tr('example.name') : null); } catch (e) { complain(e); if (IN_EXAMPLE) return leaveExample(); }
  await lookReady; await loadStash(); respellNumbers();
  if (state.slim) fold(true);
  const data = await api.data().catch(() => null);
  if (TAURI) { checkUpdate(); setInterval(checkUpdate, 6 * 3600e3); }
  // o Rust só busca uma vez por dia; o relógio curto pega o dia que virou com o computador dormindo
  if (TAURI) { checkPatches(); setInterval(checkPatches, 600e3); }
  // data from another version of the app is collected again with the build already in use
  if (data?.version === DATA_VERSION) { adopt(data); if (state.chatOpen && !CHAT_COVERS.matches) openChat(); if (TAURI) checkEngine(); }
  else if (data && TAURI) {
    $('#app').classList.add('blank'); $('#top').innerHTML = `<h1>${tr('shell.updating')}</h1>`;
    $('#page').innerHTML = empty(tr('shell.measuring_again'), tr('shell.measuring_again_note'));
    await recollect(); if (!D) welcome();
  } else if (IN_EXAMPLE) openExample(); else welcome();
}
start();
