/* prices of the currency exchange, as poe.ninja publishes them */
const MARKET_ROWS = 60;
const MARKET_SORTS = { divine: ['Preço', q => q.divine], week: ['7 dias', q => weekOf(q)], volume: ['Volume', q => q.volume] };
const weekOf = q => q.trend.at(-1) || 0;
const pileOf = name => state.stash[name] || 0;
const weekText = q => { const by = weekOf(q); return Math.abs(by) < .5 ? '<span class="d">estável</span>' : signed(by, 0, '%'); };
/* price of each day, from the change since the first one */
const pastPrices = q => [0, ...q.trend].map(by => q.divine * (1 + by / 100) / (1 + weekOf(q) / 100));
/* sem rede os preços podem ser de outro dia, e só a hora enganaria */
const readAt = () => { const at = new Date(MARKET.data.at * 1000), old = at.toDateString() !== new Date().toDateString(); return `${old ? `de ${at.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' })} ` : ''}às ${at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`; };
const priceNote = q => priceParts(q.divine, MARKET.data.exalted).join(' ');
/* três algarismos que contam, porque uma gema pode valer 0,0006 divine */
const exact = n => n >= 100 ? fmt(n) : n.toLocaleString('pt-BR', { maximumSignificantDigits: 3 });

/* Divine negociados por dia. Medido em 25/12/2026 em 663 itens da liga Conquerors of Wraeclast: abaixo de 2 o preço salta
   de 10% a 18% de um dia para o outro sem ser tendência; daí para cima o salto para de cair e fica perto de 9%.
   shortcut: valor fixo de uma liga só; medir de novo se a economia de outra liga for muito diferente. */
const MIN_VOLUME = 2;
const thin = q => q.volume < MIN_VOLUME;
const thinTag = q => q && thin(q) ? tag('warn', 'pouca negociação', 'wa') : '';
const volumeText = q => `${fmt(q.volume, q.volume < 10 ? 1 : 0)} div`;

const MOVERS = 5;
function movers(items) {
  const solid = items.filter(q => !thin(q)).sort((a, b) => weekOf(b) - weekOf(a));
  return { up: solid.filter(q => weekOf(q) > 0).slice(0, MOVERS), down: solid.filter(q => weekOf(q) < 0).slice(-MOVERS).reverse() };
}
const moverRows = list => list.map(q => `<button type="button" class="mrow" data-open="${esc(q.name)}">${quotePic(q)}<span class="t2">${esc(q.name)}</span>${weekText(q)}<b>${priceHtml(q.divine)}</b></button>`).join('') || '<p class="m">Nenhum item com negociação bastante mudou de preço.</p>';

const convert = (n, from, to) => to.divine > 0 ? n * from.divine / to.divine : NaN;
function conversion(text, from, to) {
  const n = readNumber(text), one = convert(1, from, to);
  if (!n) return '<p class="m">Digite uma quantidade maior que zero.</p>';
  if (Number.isNaN(one)) return '<p class="m">Um dos itens está sem preço agora.</p>';
  const weak = [from, to].filter(thin).map(q => q.name);
  return `<p class="big2">${exact(n * one)} <span>${esc(to.name)}</span></p><p class="m">Cada ${esc(from.name)} vale ${exact(one)} ${esc(to.name)}${to.name === 'Divine Orb' ? '' : `, ou ${exact(from.divine)} divine`}.</p><p class="m">Preços do poe.ninja ${readAt()}.</p>${weak.length ? `<p>${thinTag(weak[0] === from.name ? from : to)} <span class="m">em ${esc(LIST.format(new Set(weak)))}</span></p>` : ''}`;
}

/* o que ganha um preço por dia; o Exalted Orb vai junto para mostrar o preço antigo em exalted com o câmbio daquele dia */
function tracked() { const names = new Set([...state.favorites, ...Object.keys(state.stash)]); return names.size ? [...names.add('Exalted Orb')] : []; }
const marketDay = () => new Date(MARKET.data.at * 1000).toLocaleDateString('sv');
async function keepPrices() {
  if (!MARKET.data) return;
  try { MARKET.log = await api.priceHistory(marketDay(), tracked()); } catch (e) { complain(e); }
}
function pastOf(name, league) {
  const kept = MARKET.log[league] || {}, coin = kept['Exalted Orb'] || {}, days = Object.entries(kept[name] || {});
  const dear = name === 'Exalted Orb' || days.some(([day, price]) => price >= 1 || !coin[day]);
  return { unit: dear ? 'divine' : 'exalted', days: days.map(([day, price]) => ({ day: day.split('-').reverse().join('/'), value: dear ? price : price / coin[day] })) };
}
function paintPast(name, league = MARKET.data.league) {
  const box = $('#quote-past'); if (box?.dataset.name !== name) return;
  const leagues = [MARKET.data.league, ...Object.keys(MARKET.log).filter(l => l !== MARKET.data.league && MARKET.log[l][name])], { unit, days } = pastOf(name, league), now = league === MARKET.data.league;
  const text = !days.length ? tracked().includes(name) ? 'Ainda não há preço guardado nesta liga.' : 'Favorite o item ou some ao stash, e o app guarda um preço por dia.'
    : days.length === 1 ? `${days[0].day}: ${exact(days[0].value)} ${unit}.${now ? ' O gráfico começa no segundo dia.' : ''}` : '';
  box.innerHTML = `<h3>Guardado neste computador<span>${days.length > 1 ? `em ${unit}` : ''}</span></h3>${leagues.length > 1 ? select('quote-league', leagues.map(l => [l, l]), league, { label: 'Liga do histórico', full: true }) : ''}${text ? `<p class="m">${text}</p>` : '<div class="plot" id="past-plot" style="height:170px;margin-top:10px;flex:none"></div>'}`;
  if (leagues.length > 1) onSelect('quote-league', leagues.map(l => [l, l]), l => { paintPast(name, l); $('#quote-league').focus(); });
  if (!text) lineChart('past-plot', { labels: days.map(d => d.day.slice(0, 5)), values: days.map(d => d.value), format: exact, tip: i => [days[i].day, [`${exact(days[i].value)} ${unit}`]] });
}

let paintQuotes = () => {};
const favoriteButton = name => state.favorites.includes(name) ? button('Tirar dos favoritos', { icon: 'star', data: 'id="quote-fav"' }) : button('Favoritar', { icon: 'star', data: 'id="quote-fav"' });
function setFavorite(name, on) {
  state.favorites = state.favorites.filter(n => n !== name).concat(on ? name : []); save();
  if (ROUTE.id === 'market') { paintQuotes(); $(`#quotes [data-i="${CSS.escape(name)}"]`)?.setAttribute('aria-pressed', 'true'); }
  if ($('#quote-past')?.dataset.name === name) { const held = document.activeElement?.id === 'quote-fav'; $('#quote-fav').outerHTML = favoriteButton(name); if (held) $('#quote-fav').focus(); }
  paintTarget(name); keepPrices().then(() => paintPast(name));
  if (!on) say({ icon: glyph('star'), text: `${name} saiu dos favoritos`, value: 'Desfazer', run: () => setFavorite(name, true) });
}
const marketDown = () => empty('Sem preços agora', esc(MARKET.error || 'O mercado só abre no aplicativo.'), button('Tentar de novo', { icon: 'refresh', kind: 'pri', data: 'data-market-again' }));
const wireAgain = () => $('[data-market-again]')?.addEventListener('click', () => { MARKET.data = null; route(); });
function putPile(name, count) {
  if (count > 0) state.stash[name] = count; else delete state.stash[name];
  state.stashAt = Date.now(); save();
}

function openQuote(name) {
  const q = MARKET.byName.get(name), { exalted, chaos } = MARKET.data, past = pastPrices(q), big = Math.max(...past) >= 1, unit = big ? 1 : exalted, days = past.map((_, i) => i === past.length - 1 ? 'Hoje' : `−${past.length - 1 - i}d`);
  openSide(KIND_NAMES[q.kind] || q.kind, `<div class="it"><div class="pic">${quotePic(q)}</div><div><h2>${esc(q.name)}</h2><p>${priceHtml(q.divine)}</p><p>${weekText(q)} em 7 dias</p></div></div>
    <section class="sec"><div class="acts" style="margin:0">${favoriteButton(q.name)}${thinTag(q)}</div>${thin(q) ? `<p class="m" style="margin-top:8px">Menos de ${MIN_VOLUME} divine negociados no dia. O preço pode estar longe do que alguém paga.</p>` : ''}</section>
    <section class="sec" id="quote-target" data-name="${esc(q.name)}" hidden></section>
    <section class="sec"><h3>Preço em 7 dias<span>em ${big ? 'divine' : 'exalted'}</span></h3><div class="plot" id="quote-plot" style="height:170px;flex:none"></div></section>
    <section class="sec"><h3>Vale</h3>${[['divine', q.divine], ['exalted', q.divine * exalted], ['chaos', q.divine * chaos]].map(([id, v]) => `<div class="mrow" style="grid-template-columns:20px 1fr auto">${coinPic(id)}<span class="m">${id[0].toUpperCase() + id.slice(1)}</span><b>${fmt(v, v < 1 ? 4 : v < 100 ? 2 : 0)}</b></div>`).join('')}<div class="mrow" style="grid-template-columns:20px 1fr auto">${glyph('k_up')}<span class="m">Volume do dia</span><b>${volumeText(q)}</b></div></section>
    <section class="sec" id="quote-past" data-name="${esc(q.name)}"></section>
    <section class="sec"><h3>No seu stash</h3><div style="display:grid;grid-template-columns:136px 1fr;gap:14px;align-items:center">${stepper(q.name, pileOf(q.name), `Quantidade de ${q.name}`)}<span id="quote-pile"></span></div></section>`);
  const worth = () => { const n = pileOf(q.name); $('#quote-pile').innerHTML = n ? priceHtml(n * q.divine) : '<span class="m">nenhum</span>'; };
  worth(); onSteps($('#side>div'), (_, n) => { putPile(q.name, n); worth(); if (ROUTE.id === 'stash') paintStash(); keepPrices().then(() => paintPast(q.name)); });
  $('#side>div').addEventListener('click', e => { if (e.target.closest('#quote-fav')) setFavorite(q.name, !state.favorites.includes(q.name)); });
  paintTarget(q.name); paintPast(q.name); keepPrices().then(() => paintPast(q.name));
  lineChart('quote-plot', { labels: days, values: past.map(v => v * unit), color: weekOf(q) < 0 ? 'var(--no)' : 'var(--ok)', format: v => fmt(v, v < 10 ? 2 : 0), tip: i => [days[i], [`${fmt(past[i] * unit, past[i] * unit < 10 ? 2 : 0)} ${big ? 'div' : 'ex'}`]] });
}

const FAVORITES = 'favorites';
/* o título do grupo é a dica de que a lista aceita digitação */
const convOptions = () => [...MARKET.data.items].sort((a, b) => b.volume - a.volume).map(q => [q.name, q.name, { icon: quotePic(q), group: 'Digite para achar' }]);
const convSelect = (side, label) => select(`conv-${side}`, convOptions(), state.convert[side], { label, full: true });
function onConvert() {
  const options = convOptions(), item = side => MARKET.byName.get(chosen(`conv-${side}`));
  const paint = () => { markNumber($('#conv-n')); $('#conv-out').innerHTML = conversion($('#conv-n').value, item('from'), item('to')); };
  const keep = () => { state.convert = { n: $('#conv-n').value, from: chosen('conv-from'), to: chosen('conv-to') }; save(); paint(); };
  $('#conv-n').oninput = keep; ['from', 'to'].forEach(side => onSelect(`conv-${side}`, options, keep));
  $('#conv-swap').onclick = () => { const from = $('#conv-from'), to = $('#conv-to'); [from.innerHTML, to.innerHTML, from.dataset.value, to.dataset.value] = [to.innerHTML, from.innerHTML, to.dataset.value, from.dataset.value]; keep(); };
  paint();
}

PAGES.market = {
  title: 'Mercado', need: needMarket,
  top: () => MARKET.data ? `<span class="m t2">${esc(MARKET.data.league)}, poe.ninja ${readAt()}</span><span class="sp"></span><div class="srch">${glyph('search')}<input class="inp" id="market-q" placeholder="Procurar no mercado" aria-label="Procurar no mercado" autocomplete="off"></div>` : '<span class="sp"></span>',
  html() {
    if (!MARKET.data) return marketDown();
    const { exalted, chaos, items } = MARKET.data, faces = Object.keys(KIND_NAMES).map(kind => [kind, items.filter(q => q.kind === kind)]).filter(([, l]) => l.length), best = movers(items);
    return `<section class="rates"><span class="eq">${coinPic('divine')}1<span>=</span>${fmt(exalted)}${coinPic('exalted')}<span>=</span>${fmt(chaos, 1)}${coinPic('chaos')}</span><span class="sp"></span>${['Divine Orb', 'Exalted Orb'].map(name => MARKET.byName.get(name)).filter(Boolean).map(q => `<span class="acts">${sparkline([0, ...q.trend])}<span><b class="b">${esc(q.name)}</b><br>${weekText(q)} <span class="m">em 7 dias</span></span></span>`).join('')}</section>
      <div class="row deals">${panel('Converter', `<div class="conv">${amount('conv-n', { value: state.convert.n, label: 'Quantidade' })}${convSelect('from', 'Item que você tem')}${button('', { icon: 'swap', kind: 'gh', name: 'Inverter os itens', data: 'id="conv-swap"' })}${convSelect('to', 'Item que você quer')}</div><div id="conv-out" role="status"></div>`)}${panel('Maiores altas em 7 dias', moverRows(best.up))}${panel('Maiores quedas em 7 dias', moverRows(best.down))}</div>
      <div class="row mkt"><section class="pan kinds" id="kinds" role="group" aria-label="Categoria"><button type="button" data-kind="" aria-pressed="${!state.marketKind}"><span class="big">${glyph('m_all')}</span>Tudo<small>${items.length}</small></button><button type="button" data-kind="${FAVORITES}" aria-pressed="${state.marketKind === FAVORITES}"><span class="big">${glyph('star')}</span>Favoritos<small id="fav-count"></small></button>${faces.map(([kind, list]) => `<button type="button" data-kind="${kind}" aria-pressed="${state.marketKind === kind}">${quotePic(list[0])}<span class="t2">${KIND_NAMES[kind]}</span><small>${list.length}</small></button>`).join('')}</section>
      <section class="pan"><div class="qt qhead"><span></span><span></span><span></span>${Object.entries(MARKET_SORTS).map(([k, [l]]) => `<button type="button" data-sort="${k}" aria-pressed="${(state.marketSort || 'volume') === k}">${l}</button>`).join('')}</div><div id="quotes"></div></section></div>`;
  },
  run(part) {
    wireAgain(); if (!MARKET.data) return;
    let shown = MARKET_ROWS;
    const paint = paintQuotes = () => {
      const q = plainText($('#market-q').value.trim()), by = MARKET_SORTS[state.marketSort || 'volume'][1];
      const list = MARKET.data.items.filter(i => (q || !state.marketKind || (state.marketKind === FAVORITES ? state.favorites.includes(i.name) : i.kind === state.marketKind)) && plainText(i.name).includes(q)).sort((a, b) => by(b) - by(a));
      $('#fav-count').textContent = MARKET.data.items.filter(i => state.favorites.includes(i.name)).length;
      $('#quotes').innerHTML = list.slice(0, shown).map(i => `<button type="button" class="li qt" data-i="${esc(i.name)}" aria-pressed="false">${quotePic(i)}<span class="qn"><span class="t2"><span class="b">${esc(i.name)}</span>${pileOf(i.name) ? ` <span class="m">você tem ${fmt(pileOf(i.name))}</span>` : ''}</span>${thinTag(i)}</span>${sparkline([0, ...i.trend])}<span class="r">${priceHtml(i.divine)}</span><span class="r">${weekText(i)}</span><span class="r m vol">${volumeText(i)}</span></button>`).join('')
        + (list.length > shown ? `<div class="li" style="justify-items:center">${button(`Mostrar mais ${fmt(Math.min(MARKET_ROWS, list.length - shown))}`, { kind: 'gh', data: 'data-more' })}</div>` : '') || (q || state.marketKind !== FAVORITES ? empty('Nada com esse nome', 'Os nomes do mercado são em inglês, como no jogo.') : empty('Nenhum favorito com preço', 'Abra um item e escolha Favoritar. Ele aparece aqui e na busca Ctrl K.'));
    };
    const asked = part && decodeURIComponent(part), known = MARKET.byName.has(asked);
    paint(); onPick('quotes', openQuote, known ? null : $('#quotes .li')?.dataset.i);
    if (known) { openQuote(asked); $('#side button').focus(); } else if (asked) say({ icon: glyph('warn'), text: `${asked} está sem preço nesta liga` });
    $('.deals').onclick = e => { const b = e.target.closest('[data-open]'); if (b) openQuote(b.dataset.open); };
    onConvert();
    $('#quotes').addEventListener('click', e => { if (e.target.closest('[data-more]')) { shown += MARKET_ROWS; paint(); } });
    $('#market-q').oninput = () => { shown = MARKET_ROWS; paint(); };
    $('#kinds').onclick = e => { const b = e.target.closest('button'); if (!b) return; state.marketKind = b.dataset.kind; save(); $$('#kinds button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#market-q').value = ''; shown = MARKET_ROWS; paint(); $('#page').scrollTop = 0; };
    $$('[data-sort]').forEach(b => { b.onclick = () => { state.marketSort = b.dataset.sort; save(); $$('[data-sort]').forEach(x => x.setAttribute('aria-pressed', x === b)); paint(); }; });
  }
};
