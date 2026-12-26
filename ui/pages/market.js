/* prices of the currency exchange, as poe.ninja publishes them */
const MARKET_ROWS = 60;
const MARKET_SORTS = () => ({ divine: [tr('common.price'), q => q.divine], week: [tr('market.week'), q => weekOf(q)], volume: [tr('market.volume'), q => q.volume] });
const weekOf = q => q.trend.at(-1) || 0;
const pileOf = name => state.stash[name] || 0;
const weekText = q => { const by = weekOf(q); return Math.abs(by) < .5 ? `<span class="d">${tr('market.flat')}</span>` : signed(by, 0, '%'); };
/* price of each day, from the change since the first one */
const pastPrices = q => [0, ...q.trend].map(by => q.divine * (1 + by / 100) / (1 + weekOf(q) / 100));
/* sem rede os preços podem ser de outro dia, e só a hora enganaria */
const readAt = () => { const at = new Date(MARKET.data.at * 1000), old = at.toDateString() !== new Date().toDateString(); return tr(old ? 'market.at_day' : 'market.at_time', { day: at.toLocaleDateString(locale(), { day: 'numeric', month: 'short' }), time: at.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) }); };
const priceNote = q => priceParts(q.divine, MARKET.data.exalted).join(' ');
/* três algarismos que contam, porque uma gema pode valer 0,0006 divine */
const exact = n => n >= 100 ? fmt(n) : n.toLocaleString(locale(), { maximumSignificantDigits: 3 });

/* Divine negociados por dia. Medido em 25/12/2026 em 663 itens da liga Conquerors of Wraeclast: abaixo de 2 o preço salta
   de 10% a 18% de um dia para o outro sem ser tendência; daí para cima o salto para de cair e fica perto de 9%.
   shortcut: valor fixo de uma liga só; medir de novo se a economia de outra liga for muito diferente. */
const MIN_VOLUME = 2;
const thin = q => q.volume < MIN_VOLUME;
const thinTag = q => q && thin(q) ? tag('warn', tr('market.thin'), 'wa') : '';
const volumeText = q => `${fmt(q.volume, q.volume < 10 ? 1 : 0)} div`;

const MOVERS = 5;
function movers(items) {
  const solid = items.filter(q => !thin(q)).sort((a, b) => weekOf(b) - weekOf(a));
  return { up: solid.filter(q => weekOf(q) > 0).slice(0, MOVERS), down: solid.filter(q => weekOf(q) < 0).slice(-MOVERS).reverse() };
}
const moverRows = list => list.map(q => `<button type="button" class="mrow" data-open="${esc(q.name)}">${quotePic(q)}<span class="t2">${esc(q.name)}</span>${weekText(q)}<b>${priceHtml(q.divine)}</b></button>`).join('') || `<p class="m">${tr('market.no_movers')}</p>`;

const convert = (n, from, to) => to.divine > 0 ? n * from.divine / to.divine : NaN;
function conversion(text, from, to) {
  const n = readNumber(text), one = convert(1, from, to);
  if (!n) return `<p class="m">${tr('market.above_zero')}</p>`;
  if (Number.isNaN(one)) return `<p class="m">${tr('market.unpriced')}</p>`;
  const weak = [from, to].filter(thin).map(q => q.name);
  return `<p class="big2">${exact(n * one)} <span>${esc(to.name)}</span></p><p class="m">${tr(to.name === 'Divine Orb' ? 'market.each' : 'market.each_divine', { from: esc(from.name), amount: exact(one), to: esc(to.name), divine: exact(from.divine) })}</p><p class="m">${tr('market.prices', { at: readAt() })}</p>${weak.length ? `<p>${thinTag(weak[0] === from.name ? from : to)} <span class="m">${tr('market.thin_in', { items: esc(LIST.format(new Set(weak))) })}</span></p>` : ''}`;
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
  return { unit: dear ? 'divine' : 'exalted', days: days.map(([day, price]) => ({ day: new Date(`${day}T12:00`).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' }), value: dear ? price : price / coin[day] })) };
}
function paintPast(name, league = MARKET.data.league) {
  const box = $('#quote-past'); if (box?.dataset.name !== name) return;
  const leagues = [MARKET.data.league, ...Object.keys(MARKET.log).filter(l => l !== MARKET.data.league && MARKET.log[l][name])], { unit, days } = pastOf(name, league), now = league === MARKET.data.league;
  const text = !days.length ? tracked().includes(name) ? tr('market.past_none') : tr('market.past_how')
    : days.length === 1 ? `${days[0].day}: ${exact(days[0].value)} ${unit}.${now ? ` ${tr('market.past_starts')}` : ''}` : '';
  box.innerHTML = `<h3>${tr('market.past')}<span>${days.length > 1 ? tr('market.in_unit', { unit }) : ''}</span></h3>${leagues.length > 1 ? select('quote-league', leagues.map(l => [l, l]), league, { label: tr('market.past_league'), full: true }) : ''}${text ? `<p class="m">${text}</p>` : '<div class="plot" id="past-plot" style="height:170px;margin-top:10px;flex:none"></div>'}`;
  if (leagues.length > 1) onSelect('quote-league', leagues.map(l => [l, l]), l => { paintPast(name, l); $('#quote-league').focus(); });
  if (!text) lineChart('past-plot', { labels: days.map(d => d.day.slice(0, 5)), values: days.map(d => d.value), format: exact, tip: i => [days[i].day, [`${exact(days[i].value)} ${unit}`]] });
}

let paintQuotes = () => {};
const favoriteButton = name => state.favorites.includes(name) ? button(tr('market.unfavorite'), { icon: 'star', data: 'id="quote-fav"' }) : button(tr('market.favorite'), { icon: 'star', data: 'id="quote-fav"' });
function setFavorite(name, on) {
  state.favorites = state.favorites.filter(n => n !== name).concat(on ? name : []); save();
  if (ROUTE.id === 'market') { paintQuotes(); $(`#quotes [data-i="${CSS.escape(name)}"]`)?.setAttribute('aria-pressed', 'true'); }
  if ($('#quote-past')?.dataset.name === name) { const held = document.activeElement?.id === 'quote-fav'; $('#quote-fav').outerHTML = favoriteButton(name); if (held) $('#quote-fav').focus(); }
  paintTarget(name); keepPrices().then(() => paintPast(name));
  if (!on) say({ icon: glyph('star'), text: tr('market.unfavorited', { name }), value: tr('common.undo'), run: () => setFavorite(name, true) });
}
const marketDown = () => empty(tr('market.down'), esc(MARKET.error || tr('market.only_app')), button(tr('market.again'), { icon: 'refresh', kind: 'pri', data: 'data-market-again' }));
const wireAgain = () => $('[data-market-again]')?.addEventListener('click', () => { MARKET.data = null; route(); });
function putPile(name, count) {
  if (count > 0) state.stash[name] = count; else delete state.stash[name];
  state.stashAt = Date.now(); save();
}

function openQuote(name) {
  const q = MARKET.byName.get(name), { exalted, chaos } = MARKET.data, past = pastPrices(q), big = Math.max(...past) >= 1, unit = big ? 1 : exalted, days = past.map((_, i) => i === past.length - 1 ? tr('market.today') : `−${past.length - 1 - i}d`);
  openSide(KIND_NAMES()[q.kind] || q.kind, `<div class="it"><div class="pic">${quotePic(q)}</div><div><h2>${esc(q.name)}</h2><p>${priceHtml(q.divine)}</p><p>${weekText(q)} ${tr('market.in_week')}</p></div></div>
    <section class="sec"><div class="acts" style="margin:0">${favoriteButton(q.name)}${thinTag(q)}</div>${thin(q) ? `<p class="m" style="margin-top:8px">${tr('market.thin_note', { min: MIN_VOLUME })}</p>` : ''}</section>
    <section class="sec" id="quote-target" data-name="${esc(q.name)}" hidden></section>
    <section class="sec"><h3>${tr('market.week_price')}<span>${tr('market.in_unit', { unit: big ? 'divine' : 'exalted' })}</span></h3><div class="plot" id="quote-plot" style="height:170px;flex:none"></div></section>
    <section class="sec"><h3>${tr('market.worth')}</h3>${[['divine', q.divine], ['exalted', q.divine * exalted], ['chaos', q.divine * chaos]].map(([id, v]) => `<div class="mrow" style="grid-template-columns:20px 1fr auto">${coinPic(id)}<span class="m">${id[0].toUpperCase() + id.slice(1)}</span><b>${fmt(v, v < 1 ? 4 : v < 100 ? 2 : 0)}</b></div>`).join('')}<div class="mrow" style="grid-template-columns:20px 1fr auto">${glyph('k_up')}<span class="m">${tr('market.day_volume')}</span><b>${volumeText(q)}</b></div></section>
    <section class="sec" id="quote-past" data-name="${esc(q.name)}"></section>
    <section class="sec"><h3>${tr('market.in_stash')}</h3><div style="display:grid;grid-template-columns:136px 1fr;gap:14px;align-items:center">${stepper(q.name, pileOf(q.name), tr('common.amount_of', { name: q.name }))}<span id="quote-pile"></span></div></section>`);
  const worth = () => { const n = pileOf(q.name); $('#quote-pile').innerHTML = n ? priceHtml(n * q.divine) : `<span class="m">${tr('market.none')}</span>`; };
  worth(); onSteps($('#side>div'), (_, n) => { putPile(q.name, n); worth(); if (ROUTE.id === 'stash') paintStash(); keepPrices().then(() => paintPast(q.name)); });
  $('#side>div').addEventListener('click', e => { if (e.target.closest('#quote-fav')) setFavorite(q.name, !state.favorites.includes(q.name)); });
  paintTarget(q.name); paintPast(q.name); keepPrices().then(() => paintPast(q.name));
  lineChart('quote-plot', { labels: days, values: past.map(v => v * unit), color: weekOf(q) < 0 ? 'var(--no)' : 'var(--ok)', format: v => fmt(v, v < 10 ? 2 : 0), tip: i => [days[i], [`${fmt(past[i] * unit, past[i] * unit < 10 ? 2 : 0)} ${big ? 'div' : 'ex'}`]] });
}

const FAVORITES = 'favorites';
/* o título do grupo é a dica de que a lista aceita digitação */
const convOptions = () => [...MARKET.data.items].sort((a, b) => b.volume - a.volume).map(q => [q.name, q.name, { icon: quotePic(q), group: tr('market.type') }]);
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
  need: needMarket,
  top: () => MARKET.data ? `<span class="m t2">${esc(MARKET.data.league)}, poe.ninja ${readAt()}</span><span class="sp"></span><div class="srch">${glyph('search')}<input class="inp" id="market-q" placeholder="${tr('market.search')}" aria-label="${tr('market.search')}" autocomplete="off"></div>` : '<span class="sp"></span>',
  html() {
    if (!MARKET.data) return marketDown();
    const { exalted, chaos, items } = MARKET.data, faces = Object.keys(KIND_NAMES()).map(kind => [kind, items.filter(q => q.kind === kind)]).filter(([, l]) => l.length), best = movers(items);
    return `<section class="rates"><span class="eq">${coinPic('divine')}1<span>=</span>${fmt(exalted)}${coinPic('exalted')}<span>=</span>${fmt(chaos, 1)}${coinPic('chaos')}</span><span class="sp"></span>${['Divine Orb', 'Exalted Orb'].map(name => MARKET.byName.get(name)).filter(Boolean).map(q => `<span class="acts">${sparkline([0, ...q.trend])}<span><b class="b">${esc(q.name)}</b><br>${weekText(q)} <span class="m">${tr('market.in_week')}</span></span></span>`).join('')}</section>
      <div class="row deals">${panel(tr('market.convert'), `<div class="conv">${amount('conv-n', { value: state.convert.n, label: tr('market.amount') })}${convSelect('from', tr('market.from'))}${button('', { icon: 'swap', kind: 'gh', name: tr('market.swap'), data: 'id="conv-swap"' })}${convSelect('to', tr('market.to'))}</div><div id="conv-out" role="status"></div>`)}${panel(tr('market.rises'), moverRows(best.up))}${panel(tr('market.drops'), moverRows(best.down))}</div>
      <div class="row mkt"><section class="pan kinds" id="kinds" role="group" aria-label="${tr('market.kind')}"><button type="button" data-kind="" aria-pressed="${!state.marketKind}"><span class="big">${glyph('m_all')}</span>${tr('market.all')}<small>${items.length}</small></button><button type="button" data-kind="${FAVORITES}" aria-pressed="${state.marketKind === FAVORITES}"><span class="big">${glyph('star')}</span>${tr('market.favorites')}<small id="fav-count"></small></button>${faces.map(([kind, list]) => `<button type="button" data-kind="${kind}" aria-pressed="${state.marketKind === kind}">${quotePic(list[0])}<span class="t2">${KIND_NAMES()[kind]}</span><small>${list.length}</small></button>`).join('')}</section>
      <section class="pan"><div class="qt qhead"><span></span><span></span><span></span>${Object.entries(MARKET_SORTS()).map(([k, [l]]) => `<button type="button" data-sort="${k}" aria-pressed="${(state.marketSort || 'volume') === k}">${l}</button>`).join('')}</div><div id="quotes"></div></section></div>`;
  },
  run(part) {
    wireAgain(); if (!MARKET.data) return;
    let shown = MARKET_ROWS;
    const paint = paintQuotes = () => {
      const q = plainText($('#market-q').value.trim()), by = MARKET_SORTS()[state.marketSort || 'volume'][1];
      const list = MARKET.data.items.filter(i => (q || !state.marketKind || (state.marketKind === FAVORITES ? state.favorites.includes(i.name) : i.kind === state.marketKind)) && plainText(i.name).includes(q)).sort((a, b) => by(b) - by(a));
      $('#fav-count').textContent = MARKET.data.items.filter(i => state.favorites.includes(i.name)).length;
      $('#quotes').innerHTML = list.slice(0, shown).map(i => `<button type="button" class="li qt" data-i="${esc(i.name)}" aria-pressed="false">${quotePic(i)}<span class="qn"><span class="t2"><span class="b">${esc(i.name)}</span>${pileOf(i.name) ? ` <span class="m">${tr('market.you_have', { count: pileOf(i.name) })}</span>` : ''}</span>${thinTag(i)}</span>${sparkline([0, ...i.trend])}<span class="r">${priceHtml(i.divine)}</span><span class="r">${weekText(i)}</span><span class="r m vol">${volumeText(i)}</span></button>`).join('')
        + (list.length > shown ? `<div class="li" style="justify-items:center">${button(tr('common.show_more', { count: Math.min(MARKET_ROWS, list.length - shown) }), { kind: 'gh', data: 'data-more' })}</div>` : '') || (q || state.marketKind !== FAVORITES ? empty(tr('market.no_match'), tr('market.no_match_note')) : empty(tr('market.no_favorites'), tr('market.no_favorites_note')));
    };
    const asked = part && decodeURIComponent(part), known = MARKET.byName.has(asked);
    paint(); onPick('quotes', openQuote, known ? null : $('#quotes .li')?.dataset.i);
    if (known) { openQuote(asked); $('#side button').focus(); } else if (asked) say({ icon: glyph('warn'), text: tr('market.no_price', { name: asked }) });
    $('.deals').onclick = e => { const b = e.target.closest('[data-open]'); if (b) openQuote(b.dataset.open); };
    onConvert();
    $('#quotes').addEventListener('click', e => { if (e.target.closest('[data-more]')) { shown += MARKET_ROWS; paint(); } });
    $('#market-q').oninput = () => { shown = MARKET_ROWS; paint(); };
    $('#kinds').onclick = e => { const b = e.target.closest('button'); if (!b) return; state.marketKind = b.dataset.kind; save(); $$('#kinds button').forEach(x => x.setAttribute('aria-pressed', x === b)); $('#market-q').value = ''; shown = MARKET_ROWS; paint(); $('#page').scrollTop = 0; };
    $$('[data-sort]').forEach(b => { b.onclick = () => { state.marketSort = b.dataset.sort; save(); $$('[data-sort]').forEach(x => x.setAttribute('aria-pressed', x === b)); paint(); }; });
  }
};
