/* what the person has, counted with the shortcut of the game or by hand, at the prices of the exchange */
const LOG_DAYS = 60, FALLING = -10;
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
  const was = pileOf(quote.name);
  putPile(quote.name, stack.piled ? stack.count : was + stack.count);
  say({ icon: quotePic(quote), text: `${fmt(pileOf(quote.name))} ${quote.name} no stash`, value: 'Desfazer', run: () => { putPile(quote.name, was); if (ROUTE.id === 'stash') route(); } });
  if (ROUTE.id === 'stash') route();
}
const stashRow = p => `<div class="li qt sth">${quotePic(p.q)}<button type="button" class="t2" data-open="${esc(p.name)}"${p.q ? '' : ' disabled'}><span class="b">${esc(p.name)}</span> <span class="m">${p.q ? priceHtml(p.q.divine) : 'sem preço hoje'}</span></button>${sparkline(p.q ? [0, ...p.q.trend] : [])}<span class="r wk">${p.q ? weekText(p.q) : ''}</span>${stepper(p.name, p.count, `Quantidade de ${p.name}`)}<span class="r" data-worth-of="${esc(p.name)}">${priceHtml(p.worth)}</span>${button('', { icon: 'x', kind: 'gh', name: `Tirar ${esc(p.name)}`, data: `data-out="${esc(p.name)}"` })}</div>`;
function paintStash() {
  const all = piles(), total = stashWorth(), box = $('#stash-worth'); if (!box) return;
  const days = state.stashLog, [value, unit] = priceParts(total, MARKET.data.exalted);
  logStash(); box.innerHTML = `${coinPic(unit)}${value}`;
  $('#stash-note').innerHTML = days.length > 1 ? `${signed(pct(total, days[0].worth), 1, '%')} <span class="m">desde ${new Date(`${days[0].day}T12:00`).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })}</span>` : `<span class="m">${fmt(total * MARKET.data.exalted)} ex em ${plural(all.length, 'item', 'itens')}</span>`;
  all.forEach(p => { const cell = $(`[data-worth-of="${CSS.escape(p.name)}"]`); if (cell) cell.innerHTML = priceHtml(p.worth); });
  const falling = all.filter(p => p.q && weekOf(p.q) <= FALLING).slice(0, 5), parts = all.slice(0, 5);
  $('#stash-first').innerHTML = falling.length ? falling.map(p => `<button type="button" class="mrow" style="grid-template-columns:28px minmax(0,1fr) auto auto;min-height:40px" data-open="${esc(p.name)}">${quotePic(p.q)}<span class="t2">${esc(p.name)}</span>${weekText(p.q)}<b>${priceHtml(p.worth)}</b></button>`).join('') : '<p class="m">Nada do que você tem caiu mais de 10% nos últimos 7 dias.</p>';
  $('#stash-top').innerHTML = ranks(parts.map(p => ({ icon: quotePic(p.q), label: esc(p.name), value: p.worth, text: `${fmt(p.worth / (total || 1) * 100)}%` })));
}

PAGES.stash = {
  title: 'Stash', need: () => Promise.all([needMarket(), CHOICES || needChoices()]),
  top: () => TAB.rows ? '<span class="m t2">Confira a leitura antes de guardar</span><span class="sp"></span>' : MARKET.data ? `<span class="m t2">preços do poe.ninja às ${readAt()}</span><span class="sp"></span>${Object.keys(state.stash).length ? button('Esvaziar', { icon: 'trash', kind: 'gh', data: 'id="stash-clear"' }) : ''}${button('Somar um item', { icon: 'plus', data: 'id="stash-add" aria-haspopup="listbox"' })}${Object.keys(state.stash).length ? button('Ler uma aba', { icon: 'import', kind: 'pri', data: 'data-tab-help' }) : ''}` : '<span class="sp"></span>',
  html() {
    if (!MARKET.data) return marketDown();
    if (TAB.rows) return tabHtml();
    const all = piles();
    if (!all.length) return empty('Quanto vale o seu stash?', `Leia uma aba inteira por imagem, ou ponha o mouse em cada pilha no jogo e aperte ${stashKey()}.`, `<div class="acts" style="justify-content:center">${button('Ler uma aba', { icon: 'import', kind: 'pri', data: 'data-tab-help' })}${button('Somar um item à mão', { icon: 'plus', data: 'id="stash-first-add"' })}</div>`);
    return `<section class="worth"><div><span class="m">O seu stash vale</span><div class="bigv" id="stash-worth"></div><span id="stash-note"></span></div>${state.stashLog.length > 1 ? '<div class="plot" id="stash-plot"></div>' : '<p class="m" style="align-self:center;max-width:420px">O gráfico começa amanhã: o app guarda um valor por dia.</p>'}</section>
      <div class="row stk" style="grid-template-columns:minmax(0,1fr) 380px;align-items:start">${panel('O que você tem', `<div id="piles">${all.map(stashRow).join('')}</div>`, { flush: true, action: `<span class="m" style="padding-right:6px">No jogo: mouse na pilha e ${stashKey()}</span>` })}
      <div class="stack">${panel('Caindo de preço, venda primeiro', '<div id="stash-first"></div>')}${panel('Onde está o valor', '<div id="stash-top"></div>')}</div></div>`;
  },
  run() {
    wireAgain(); if (!MARKET.data) return;
    $$('[data-tab-help]').forEach(b => { b.onclick = openTabHelp; });
    if (TAB.rows) return runTab();
    const add = owner => openMenu(owner, [...MARKET.data.items].sort((a, b) => b.volume - a.volume).map(q => [q.name, q.name, { icon: quotePic(q), end: priceHtml(q.divine) }]), { width: 340, pick: name => { putPile(name, pileOf(name) + 1); route(); }, head: '<p class="m" style="padding:6px 10px">Digite para achar. Os que mais giram vêm primeiro.</p>' });
    ['#stash-add', '#stash-first-add'].forEach(id => $(id)?.addEventListener('click', e => add(e.currentTarget)));
    if (!Object.keys(state.stash).length) return;
    paintStash();
    if ($('#stash-plot')) lineChart('stash-plot', { labels: state.stashLog.map(p => p.day.slice(8) + '/' + p.day.slice(5, 7)), values: state.stashLog.map(p => p.worth), format: v => fmt(v, v < 10 ? 1 : 0), tip: i => [state.stashLog[i].day.split('-').reverse().join('/'), [`${fmt(state.stashLog[i].worth, 2)} div`]] });
    onSteps($('#piles'), (name, n) => { if (!n) return drop(name); putPile(name, n); paintStash(); });
    const back = (was, text, tabs) => { say({ icon: glyph('trash'), text, value: 'Desfazer', run: () => { state.stash = { ...was, ...state.stash }; if (tabs) state.tabs = tabs; save(); if (ROUTE.id === 'stash') route(); } }); route(); };
    const drop = name => { const was = { ...state.stash }; delete state.stash[name]; save(); back({ [name]: was[name] || 1 }, `${name} saiu do stash`); };
    $('#page').onclick = e => { const open_ = e.target.closest('[data-open]'), out = e.target.closest('[data-out]'); if (ROUTE.id !== 'stash') return; if (open_) openQuote(open_.dataset.open); else if (out) drop(out.dataset.out); };
    $('#stash-clear').onclick = () => { const was = state.stash, tabs = state.tabs; state.stash = {}; state.tabs = []; save(); back(was, 'Stash esvaziado', tabs); };
  }
};
