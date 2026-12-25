/* prices of the currency exchange, as poe.ninja publishes them */
const MARKET_ROWS = 60;
const MARKET_SORTS = { divine: ['Preço', q => q.divine], week: ['7 dias', q => weekOf(q)], volume: ['Volume', q => q.volume] };
const weekOf = q => q.trend.at(-1) || 0;
const pileOf = name => state.stash[name] || 0;
const weekText = q => { const by = weekOf(q); return Math.abs(by) < .5 ? '<span class="d">estável</span>' : signed(by, 0, '%'); };
/* price of each day, from the change since the first one */
const pastPrices = q => [0, ...q.trend].map(by => q.divine * (1 + by / 100) / (1 + weekOf(q) / 100));
const readAt = () => new Date(MARKET.data.at * 1000).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const marketDown = () => empty('Sem preços agora', esc(MARKET.error || 'O mercado só abre no aplicativo.'), button('Tentar de novo', { icon: 'refresh', kind: 'pri', data: 'data-market-again' }));
const wireAgain = () => $('[data-market-again]')?.addEventListener('click', () => { MARKET.data = null; route(); });
function putPile(name, count) {
  if (count > 0) state.stash[name] = count; else delete state.stash[name];
  save();
}

function openQuote(name) {
  const q = MARKET.byName.get(name), { exalted, chaos } = MARKET.data, past = pastPrices(q), big = Math.max(...past) >= 1, unit = big ? 1 : exalted, days = past.map((_, i) => i === past.length - 1 ? 'Hoje' : `−${past.length - 1 - i}d`);
  openSide(KIND_NAMES[q.kind] || q.kind, `<div class="it"><div class="pic">${quotePic(q)}</div><div><h2>${esc(q.name)}</h2><p>${priceHtml(q.divine)}</p><p>${weekText(q)} em 7 dias</p></div></div>
    <section class="sec"><h3>Preço em 7 dias<span>em ${big ? 'divine' : 'exalted'}</span></h3><div class="plot" id="quote-plot" style="height:170px;flex:none"></div></section>
    <section class="sec"><h3>Vale</h3>${[['divine', q.divine], ['exalted', q.divine * exalted], ['chaos', q.divine * chaos]].map(([id, v]) => `<div class="mrow" style="grid-template-columns:20px 1fr auto">${coinPic(id)}<span class="m">${id[0].toUpperCase() + id.slice(1)}</span><b>${fmt(v, v < 1 ? 4 : v < 100 ? 2 : 0)}</b></div>`).join('')}<div class="mrow" style="grid-template-columns:20px 1fr auto">${glyph('k_up')}<span class="m">Volume do dia</span><b>${fmt(q.volume)} div</b></div></section>
    <section class="sec"><h3>No seu stash</h3><div style="display:grid;grid-template-columns:136px 1fr;gap:14px;align-items:center">${stepper(q.name, pileOf(q.name), `Quantidade de ${q.name}`)}<span id="quote-pile"></span></div></section>`);
  const worth = () => { const n = pileOf(q.name); $('#quote-pile').innerHTML = n ? priceHtml(n * q.divine) : '<span class="m">nenhum</span>'; };
  worth(); onSteps($('#side>div'), (_, n) => { putPile(q.name, n); worth(); if (ROUTE.id === 'stash') paintStash(); });
  lineChart('quote-plot', { labels: days, values: past.map(v => v * unit), color: weekOf(q) < 0 ? 'var(--no)' : 'var(--ok)', format: v => fmt(v, v < 10 ? 2 : 0), tip: i => [days[i], [`${fmt(past[i] * unit, past[i] * unit < 10 ? 2 : 0)} ${big ? 'div' : 'ex'}`]] });
}

PAGES.market = {
  title: 'Mercado', need: needMarket,
  top: () => MARKET.data ? `<span class="m t2">${esc(MARKET.data.league)}, poe.ninja às ${readAt()}</span><span class="sp"></span><div class="srch">${glyph('search')}<input class="inp" id="market-q" placeholder="Procurar no mercado" aria-label="Procurar no mercado" autocomplete="off"></div>` : '<span class="sp"></span>',
  html() {
    if (!MARKET.data) return marketDown();
    const { exalted, chaos, items } = MARKET.data, faces = Object.keys(KIND_NAMES).map(kind => [kind, items.filter(q => q.kind === kind)]).filter(([, l]) => l.length);
    return `<section class="rates"><span class="eq">${coinPic('divine')}1<span>=</span>${fmt(exalted)}${coinPic('exalted')}<span>=</span>${fmt(chaos, 1)}${coinPic('chaos')}</span><span class="sp"></span>${['Divine Orb', 'Exalted Orb'].map(name => MARKET.byName.get(name)).filter(Boolean).map(q => `<span class="acts">${sparkline([0, ...q.trend])}<span><b class="b">${esc(q.name)}</b><br>${weekText(q)} <span class="m">em 7 dias</span></span></span>`).join('')}</section>
      <div class="row mkt"><section class="pan kinds" id="kinds" role="group" aria-label="Categoria"><button type="button" data-kind="" aria-pressed="${!state.marketKind}"><span class="big">${glyph('m_all')}</span>Tudo<small>${items.length}</small></button>${faces.map(([kind, list]) => `<button type="button" data-kind="${kind}" aria-pressed="${state.marketKind === kind}">${quotePic(list[0])}<span class="t2">${KIND_NAMES[kind]}</span><small>${list.length}</small></button>`).join('')}</section>
      <section class="pan"><div class="qt qhead"><span></span><span></span><span></span>${Object.entries(MARKET_SORTS).map(([k, [l]]) => `<button type="button" data-sort="${k}" aria-pressed="${(state.marketSort || 'volume') === k}">${l}</button>`).join('')}</div><div id="quotes"></div></section></div>`;
  },
  run() {
    wireAgain(); if (!MARKET.data) return;
    let shown = MARKET_ROWS;
    const paint = () => {
      const q = plainText($('#market-q').value.trim()), by = MARKET_SORTS[state.marketSort || 'volume'][1];
      const list = MARKET.data.items.filter(i => (q || !state.marketKind || i.kind === state.marketKind) && plainText(i.name).includes(q)).sort((a, b) => by(b) - by(a));
      $('#quotes').innerHTML = list.slice(0, shown).map(i => `<button type="button" class="li qt" data-i="${esc(i.name)}" aria-pressed="false">${quotePic(i)}<span class="t2"><span class="b">${esc(i.name)}</span>${pileOf(i.name) ? ` <span class="m">você tem ${fmt(pileOf(i.name))}</span>` : ''}</span>${sparkline([0, ...i.trend])}<span class="r">${priceHtml(i.divine)}</span><span class="r">${weekText(i)}</span><span class="r m vol">${fmt(i.volume)} div</span></button>`).join('')
        + (list.length > shown ? `<div class="li" style="justify-items:center">${button(`Mostrar mais ${fmt(Math.min(MARKET_ROWS, list.length - shown))}`, { kind: 'gh', data: 'data-more' })}</div>` : '') || empty('Nada com esse nome', 'Os nomes do mercado são em inglês, como no jogo.');
    };
    paint(); onPick('quotes', openQuote, $('#quotes .li')?.dataset.i);
    $('#quotes').addEventListener('click', e => { if (e.target.closest('[data-more]')) { shown += MARKET_ROWS; paint(); } });
    $('#market-q').oninput = () => { shown = MARKET_ROWS; paint(); };
    $('#kinds').onclick = e => { const b = e.target.closest('button'); if (!b) return; state.marketKind = b.dataset.kind; save(); $$('#kinds button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#market-q').value = ''; shown = MARKET_ROWS; paint(); $('#page').scrollTop = 0; };
    $$('[data-sort]').forEach(b => { b.onclick = () => { state.marketSort = b.dataset.sort; save(); $$('[data-sort]').forEach(x => x.setAttribute('aria-pressed', x === b)); paint(); }; });
  }
};
