/* what the person has, counted with the shortcut of the game or by hand, at the prices of the exchange */
const LOG_DAYS = 60, STASH_VIEWS = [['have', 'O que você tem'], ['sell', 'Vender primeiro']];
const piles = () => Object.entries(state.stash).map(([name, count]) => { const q = MARKET.byName.get(name); return { name, count, q, worth: q ? q.divine * count : 0 }; }).sort((a, b) => b.worth - a.worth);
const stashWorth = () => piles().reduce((n, p) => n + p.worth, 0);
/* one point per day, the last value of each one */
function logStash() {
  const day = new Date().toLocaleDateString('sv'), rest = state.stashLog.filter(p => p.day !== day);
  state.stashLog = Object.keys(state.stash).length || rest.length ? [...rest, { day, worth: stashWorth() }].slice(-LOG_DAYS) : []; save();
}
const stashKey = () => CHOICES?.captureKey ? keyCaps(CHOICES.captureKey) : 'o atalho de medir item';
/* a pile read again takes the place of the old count; single items add up */
function countPile({ stack, quote }) {
  if (STASH_FILE.error) return complain(STASH_FILE.error);
  const was = pileOf(quote.name);
  ITEM_TAGS.filter.stash = ''; putPile(quote.name, stack.piled ? stack.count : was + stack.count);
  say({ icon: quotePic(quote), text: `${fmt(pileOf(quote.name))} ${quote.name} no stash`, value: 'Desfazer', run: () => { putPile(quote.name, was); if (ROUTE.id === 'stash') route(); } });
  if (ROUTE.id === 'stash') route(); else keepPrices();
}
const stashRow = p => `<div class="li qt sth">${quotePic(p.q)}<span class="qn"><button type="button" class="t2" data-open="${esc(p.name)}"${p.q ? '' : ' disabled'}><span class="b">${esc(p.name)}</span> <span class="m">${p.q ? priceHtml(p.q.divine) : 'sem preço hoje'}</span></button>${thinTag(p.q)}${pileButton(p.name)}</span>${sparkline(p.q ? [0, ...p.q.trend] : [])}<span class="r wk">${p.q ? weekText(p.q) : ''}</span>${stepper(p.name, p.count, `Quantidade de ${p.name}`)}<span class="r" data-worth-of="${esc(p.name)}">${priceHtml(p.worth)}</span>${button('', { icon: 'x', kind: 'gh', name: `Tirar ${esc(p.name)}`, data: `data-out="${esc(p.name)}"` })}${pileTags(p.name)}</div>`;
function paintStash() {
  const all = piles(), total = stashWorth(), box = $('#stash-worth'); if (!box) return;
  const days = state.stashLog, [value, unit] = priceParts(total, MARKET.data.exalted);
  logStash(); keepPrices(); paintPaidWishes(); box.innerHTML = `${coinPic(unit)}${value}`;
  $('#stash-note').innerHTML = days.length > 1 ? `${signed(pct(total, days[0].worth), 1, '%')} <span class="m">desde ${new Date(`${days[0].day}T12:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}</span>` : `<span class="m">${fmt(total * MARKET.data.exalted)} ex em ${plural(all.length, 'item', 'itens')}</span>`;
  all.forEach(p => { const cell = $(`[data-worth-of="${CSS.escape(p.name)}"]`); if (cell) cell.innerHTML = priceHtml(p.worth); });
  const parts = all.slice(0, 5);
  paintSell();
  $('#stash-top').innerHTML = ranks(parts.map(p => ({ icon: quotePic(p.q), label: esc(p.name), value: p.worth, text: `${fmt(p.worth / (total || 1) * 100)}%` })));
}

PAGES.stash = {
  title: 'Stash', need: () => Promise.all([loadStash(), needMarket(), needItemTags(), needWishes(), CHOICES || needChoices()]),
  top: () => STASH_FILE.error ? '<span class="sp"></span>' : TAB.rows ? '<span class="m t2">Confira a leitura antes de guardar</span><span class="sp"></span>' : MARKET.data ? `<span class="m t2">preços do poe.ninja ${readAt()}</span>${tagFilter('stash', piles().map(p => pileMark(p.name)))}<span class="sp"></span>${Object.keys(state.stash).length ? button('Esvaziar', { icon: 'trash', kind: 'gh', data: 'id="stash-clear"' }) : ''}${button('Somar um item', { icon: 'plus', data: 'id="stash-add" aria-haspopup="listbox"' })}${Object.keys(state.stash).length ? button('Ler uma aba', { icon: 'import', kind: 'pri', data: 'data-tab-help' }) : ''}` : '<span class="sp"></span>',
  html() {
    if (STASH_FILE.error) return empty('Não deu para abrir o stash', `${esc(STASH_FILE.error)} O app não troca o que está guardado.`);
    if (!MARKET.data) return marketDown();
    if (TAB.rows) return tabHtml();
    const all = piles();
    if (!all.length) return empty('Quanto vale o seu stash?', `Leia uma aba inteira por imagem, ou ponha o mouse em cada pilha no jogo e aperte ${stashKey()}.`, `<div class="acts" style="justify-content:center">${button('Ler uma aba', { icon: 'import', kind: 'pri', data: 'data-tab-help' })}${button('Somar um item à mão', { icon: 'plus', data: 'id="stash-first-add"' })}</div>`);
    return `${ITEM_TAGS.error ? `<p class="wa">${esc(ITEM_TAGS.error)}</p>` : ''}<section class="worth"><div><span class="m">O seu stash vale</span><div class="bigv" id="stash-worth"></div><span id="stash-note"></span></div>${state.stashLog.length > 1 ? '<div class="plot" id="stash-plot"></div>' : '<p class="m" style="align-self:center;max-width:420px">O gráfico começa amanhã: o app guarda um valor por dia.</p>'}</section>
      <div id="stash-wishes" class="gnote" role="status" hidden></div>
      <div class="row stk" style="grid-template-columns:minmax(0,1fr) 380px;align-items:start">${panel('<span id="stash-title"></span>', `<div id="piles">${byTag('stash', all, p => pileMark(p.name)).map(stashRow).join('')}</div><div id="sell-list" hidden></div>`, { flush: true, action: `<span class="m" id="stash-hint" style="padding-right:6px">No jogo: mouse na pilha e ${stashKey()}</span>${seg('stash-view', STASH_VIEWS, state.stashView || 'have')}` })}
      ${panel('Onde está o valor', '<div id="stash-top"></div>')}</div>`;
  },
  run() {
    wireAgain(); if (!MARKET.data || STASH_FILE.error) return;
    $$('[data-tab-help]').forEach(b => { b.onclick = openTabHelp; });
    if (TAB.rows) return runTab();
    const add = owner => openMenu(owner, [...MARKET.data.items].sort((a, b) => b.volume - a.volume).map(q => [q.name, q.name, { icon: quotePic(q), end: priceHtml(q.divine) }]), { width: 340, pick: name => { ITEM_TAGS.filter.stash = ''; putPile(name, pileOf(name) + 1); route(); }, head: '<p class="m" style="padding:6px 10px">Digite para achar. Os que mais giram vêm primeiro.</p>' });
    ['#stash-add', '#stash-first-add'].forEach(id => $(id)?.addEventListener('click', e => add(e.currentTarget)));
    if (!Object.keys(state.stash).length) return;
    const show = view => { const sell = view === 'sell'; state.stashView = view; save(); $('#stash-title').textContent = STASH_VIEWS[+sell][1]; $('#piles').hidden = $('#stash-hint').hidden = sell; $('#sell-list').hidden = !sell; };
    show(state.stashView || 'have'); onSeg('stash-view', show); paintStash(); onTagFilter('stash', piles().map(p => pileMark(p.name)));
    if ($('#stash-plot')) lineChart('stash-plot', { labels: state.stashLog.map(p => p.day.slice(8) + '/' + p.day.slice(5, 7)), values: state.stashLog.map(p => p.worth), format: v => fmt(v, v < 10 ? 1 : 0), tip: i => [state.stashLog[i].day.split('-').reverse().join('/'), [`${fmt(state.stashLog[i].worth, 2)} div`]] });
    onSteps($('#piles'), (name, n) => { if (!n) return drop(name); putPile(name, n); paintStash(); });
    const back = (was, text, tabs) => { say({ icon: glyph('trash'), text, value: 'Desfazer', run: () => { state.stash = { ...was, ...state.stash }; if (tabs) state.tabs = tabs; save(); if (ROUTE.id === 'stash') route(); } }); route(); };
    const drop = name => { const was = { ...state.stash }; delete state.stash[name]; save(); back({ [name]: was[name] || 1 }, `${name} saiu do stash`); };
    $('#page').onclick = e => { const open_ = e.target.closest('[data-open]'), out = e.target.closest('[data-out]'); if (ROUTE.id !== 'stash') return; if (open_) openQuote(open_.dataset.open); else if (out) drop(out.dataset.out); };
    $('#stash-clear').onclick = () => { const was = state.stash, tabs = state.tabs; state.stash = {}; state.tabs = []; save(); back(was, 'Stash esvaziado', tabs); };
  }
};
