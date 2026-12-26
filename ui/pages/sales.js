/* o que está à venda e o que foi vendido, pela leitura da loja (shop.js) ou pelo que a pessoa marca; a venda vira um lançamento do livro-caixa */
const SALE_COINS = [['Exalted Orb', 'exalted'], ['Divine Orb', 'divine'], ['Chaos Orb', 'chaos'], ['Regal Orb', 'regal'], ['Orb of Annulment', 'annul']].map(([name, id]) => [name, name, { icon: coinPic(id) }]);
const MAX_PRICE = 999999, UNTOLD = '?';
const saleById = id => LEDGER.data?.sales.find(s => s.id === id);
const saleWhen = at => `${savedOn(at)}, ${hourOf(at)}`;
/* o app só sabe entre quais leituras o item saiu */
const saleWindow = ({ since, at }) => savedOn(since) === savedOn(at) ? tr('sales.window_day', { day: savedOn(at), from: hourOf(since), to: hourOf(at) }) : tr('sales.window', { from: saleWhen(since), to: saleWhen(at) });
const saleAmount = ({ count, currency }) => `${fmt(count)} ${esc(currency)}`;

/* um item copiado do jogo ou só o nome; nada quando é outra coisa, como a mensagem de quem quer comprar */
function saleItem(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(l => l && !l.startsWith('You cannot use')), marks = lines.filter(l => l.startsWith('Rarity:'));
  if (!marks.length) return lines.length === 1 && !lines[0].startsWith('@') ? { name: lines[0], base: '', rarity: '', text: '' } : null;
  const [name, base = ''] = lines.slice(lines.indexOf(marks[0]) + 1).map(l => l.startsWith('---') ? '' : l);
  return name && marks.length === 1 ? { name, base, rarity: marks[0].slice(7).trim(), text: text.trim() } : null;
}
/* preço da moeda em divine no dia da venda; nada quando o app não tem o desse dia */
function coinRate(currency, at, league) {
  if (currency === 'Divine Orb') return 1;
  const day = new Date(at).toLocaleDateString('sv');
  return (MARKET.data?.league === league && marketDay() === day ? MARKET.byName.get(currency)?.divine : MARKET.log[league]?.[currency]?.[day]) ?? null;
}
/* vendas já lançadas a partir de uma contagem do stash, com espaço para este pagamento */
function paymentsFor(sale, { count, currency }) {
  const taken = id => LEDGER.data.sales.filter(s => s.id !== sale.id && s.end?.sold?.entry === id).reduce((n, s) => n + s.end.sold.price.count, 0);
  return LEDGER.data.entries.filter(e => !isSaleEntry(e) && e.category === 'sale' && e.item === currency && e.league === sale.league && e.count - taken(e.id) >= count);
}
function soldEnd(sale, price, entry) {
  const old = sale.end?.sold, at = old?.at ?? Date.now(), kept = old?.price.currency === price.currency ? old.divine : null;
  // a venda que o app concluiu passa a ser da pessoa, e ele não a desfaz mais
  return { sold: { at, price, divine: kept ?? coinRate(price.currency, at, sale.league), entry: entry || null, since: old?.since, confirmed: old?.since == null ? undefined : true } };
}

/* guarda a venda, ou apaga quando não há `next`; o Desfazer só volta se nada mudou nela desde então */
/* cada leitura da loja muda só o que o app sabe dela, e isso não impede o Desfazer */
const saleTrace = id => JSON.stringify({ ...saleById(id), shop: undefined });
async function changeSale(id, next, text, icon = 'check') {
  const was = saleById(id);
  if (!await editLedger(next ? { kind: 'put_sale', sale: next } : { kind: 'drop_sale', id })) return false;
  const left = saleTrace(id);
  const held = document.activeElement; if (held === document.body || held?.closest('#side')) ($(`#sales [data-i="${CSS.escape(id)}"]`) || $('#page')).focus({ preventScroll: true });
  say({ icon: glyph(icon), text, value: tr('common.undo'), run: () => saleTrace(id) === left ? editLedger(was ? { kind: 'put_sale', sale: was } : { kind: 'drop_sale', id }) : complain(tr('sales.changed_since')) });
  return true;
}

/* o anúncio pode pedir uma moeda fora da lista curta */
const coinsWith = currency => SALE_COINS.some(([name]) => name === currency) ? SALE_COINS : [[currency, currency], ...SALE_COINS];
const salePrice = (key, label, { count = '', currency = 'Exalted Orb' } = {}) => `<div class="field"><span class="m">${label}</span><div class="salp">${amount(`${key}-n`, { value: count && fmt(count), placeholder: '0', label, data: `aria-describedby="${key}-note"` })}${select(`${key}-coin`, coinsWith(currency), currency, { label: tr('sales.coin_of', { label: label.toLowerCase() }), full: true })}</div><span class="no" id="${key}-note" role="alert"></span></div>`;
function readSalePrice(key) {
  const box = $(`#${key}-n`), count = readNumber(box.value), fine = Number.isInteger(count) && count > 0 && count <= MAX_PRICE;
  box.setAttribute('aria-invalid', !fine); $(`#${key}-note`).textContent = fine ? '' : tr('sales.whole_number', { max: MAX_PRICE });
  if (!fine) box.focus();
  return fine ? { count, currency: chosen(`${key}-coin`) } : null;
}
const saleNameField = (value, note) => `<div class="field"><span class="m">${tr('sales.item')}</span>${area('sale-item', { value, placeholder: tr('sales.item_hint'), label: tr('sales.item') })}<span class="no" id="sale-item-note" role="alert"></span>${note ? `<small class="m">${note}</small>` : ''}</div>`;
function readSaleItem() {
  const item = saleItem($('#sale-item').value);
  $('#sale-item').setAttribute('aria-invalid', !item); $('#sale-item-note').textContent = item ? '' : tr('sales.item_wrong');
  if (!item) $('#sale-item').focus();
  return item;
}

function openNewSale(text = '') {
  const id = String(Date.now());
  openSide(tr('sales.list'), `<section class="sec" style="border:0"><div class="stack">${saleNameField(text, tr('sales.no_buyer'))}${salePrice('ask', tr('sales.asking'))}<div class="acts">${button(tr('sales.list'), { icon: 'check', kind: 'pri', data: 'data-save' })}</div></div></section>`);
  onArea('sale-item'); onSelect('ask-coin', SALE_COINS); $(text ? '#ask-n' : '#sale-item').focus();
  $('#side [data-save]').onclick = async e => {
    const item = readSaleItem(), price = item && readSalePrice('ask'), b = e.currentTarget; if (!price) return;
    const same = item.text && LEDGER.data.sales.find(s => !s.end && s.text === item.text && s.id !== id);
    if (same) { say({ icon: glyph('tag'), text: tr('sales.known', { name: same.name }) }); return openSale(same.id); }
    b.disabled = true;
    if (!await changeSale(id, { ...item, id, at: Date.now(), league: D.char.league, price, end: null }, tr('sales.listed', { name: item.name }))) b.disabled = false;
  };
}
function openSale(id) {
  const s = saleById(id), { sold, withdrawn } = s.end || {}, name = esc(s.name);
  const followed = !s.end && s.shop && shopOn() && s.shop.account === shopAccount().toLowerCase(), back = s.shop?.back;
  const status = sold?.since != null ? tr('sales.status_guess', { window: saleWindow(sold) }) : sold ? tr('sales.status_sold', { when: saleWhen(sold.at) }) : withdrawn ? tr('sales.status_withdrawn', { when: saleWhen(withdrawn.at) }) : tr('sales.status_open', { when: saleWhen(s.at) });
  const got = salePrice('got', tr('sales.sold_for'), sold?.price || s.price) + '<div id="sale-told"></div>', fix = button(tr('sales.save_fix'), { data: 'data-fix' });
  openSide(tr('sales.sale'), `<div class="it"><div class="pic">${itemPic(s.name, s.base)}</div><div><h2 class="${esc(s.rarity)}">${name}</h2>${s.base ? `<p>${esc(s.base)}</p>` : ''}<p>${status}</p>${back && !s.end ? `<p class="m">${tr('sales.came_back', { window: saleWindow({ since: back.since, at: back.until }), when: saleWhen(back.at) })}</p>` : ''}</div></div>
    ${s.end ? '' : `<section class="sec"><h3>${tr('sales.sold_yet')}</h3><div class="stack">${got}<div class="acts">${button(tr('sales.mark_sold'), { icon: 'check', kind: 'pri', data: 'data-sold' })}</div></div></section>`}
    ${followed ? '' : `<section class="sec"><h3>${tr('sales.fix')}</h3><div class="stack">${s.text ? '' : saleNameField(s.name)}${salePrice('ask', tr('sales.asking'), s.price)}${sold ? got : ''}<div class="acts">${fix}</div></div></section>`}
    <section class="sec"><div class="acts">${withdrawn || sold && sold.since == null ? button(tr('sales.put_back'), { icon: 'refresh', data: 'data-back' }) : button(tr(s.shop ? 'sales.took_off' : 'sales.withdraw'), { icon: 'x', data: 'data-withdraw' })}${followed ? '' : button(tr('common.erase'), { icon: 'trash', kind: 'gh', data: 'data-remove' })}</div></section>
    ${s.text ? `<section class="sec"><h3>${tr('sales.copied')}</h3><p class="m salt">${esc(s.text)}</p></section>` : ''}`);
  /* uma leitura da loja pode ter mudado a venda com o painel aberto */
  const act = (name_, run) => $(`#side [data-${name_}]`)?.addEventListener('click', () => { if (JSON.stringify(saleById(id)?.end) === JSON.stringify(s.end)) return run(); complain(tr('sales.changed_since')); if (saleById(id)) openSale(id); }), entry = () => $('#sale-entry')?.dataset.value;
  if (!s.text && !followed) onArea('sale-item');
  /* pergunta só quando há um pagamento igual já lançado, para a mesma venda não entrar duas vezes */
  const paintTold = () => {
    const box = $('#sale-told'), was = entry() ?? (sold ? sold.entry || '' : UNTOLD), count = readNumber($('#got-n').value), list = count ? paymentsFor(s, { count, currency: chosen('got-coin') }) : [];
    const options = [...sold && sold.entry !== UNTOLD ? [] : [[UNTOLD, tr('sales.choose')]], ['', tr('sales.post_now')], ...list.map(e => [e.id, tr('sales.already', { amount: sgn(e.count), item: e.item }), { note: saleWhen(e.at) }])];
    box.innerHTML = list.length ? `<div class="field"><span class="m">${tr('sales.payment')}</span>${select('sale-entry', options, was, { label: tr('sales.payment'), full: true })}<span class="no" id="sale-told-note" role="alert"></span></div>` : `<p class="m">${tr('sales.payment_note')}</p>`;
    if (list.length) onSelect('sale-entry', options);
  };
  /* o app não escolhe por ela qual pagamento é este */
  const untold = () => { if (entry() !== UNTOLD) return false; $('#sale-told-note').textContent = tr('sales.payment_ask'); $('#sale-entry').focus(); return true; };
  if (!followed) onSelect('ask-coin', coinsWith(s.price.currency));
  if (!withdrawn) { onSelect('got-coin', coinsWith((sold?.price || s.price).currency), paintTold); $('#got-n').oninput = paintTold; paintTold(); }
  act('sold', () => {
    const price = readSalePrice('got'); if (!price) return;
    if (untold()) return;
    changeSale(id, { ...s, end: soldEnd(s, price, entry()) }, tr('sales.sold', { name: s.name, price: `${fmt(price.count)} ${price.currency}` }));
  });
  act('fix', () => {
    const item = s.text ? {} : readSaleItem(), price = item && readSalePrice('ask'), paid = price && sold && readSalePrice('got');
    if (price && (paid || !sold) && !(sold && untold())) changeSale(id, { ...s, ...item, price, end: sold ? soldEnd(s, paid, entry()) : s.end }, tr('sales.fixed', { name: item.name || s.name }));
  });
  act('withdraw', () => tookOff(id));
  // de volta por decisão da pessoa, o item é dela: o app só o acompanha de novo se o vir na loja
  act('back', () => changeSale(id, { ...s, end: null, shop: undefined }, tr('sales.returned', { name: s.name }), 'refresh'));
  act('remove', () => changeSale(id, null, tr('sales.left', { name: s.name }), 'trash'));
}

/* tirar da loja uma venda que o app concluiu, com um clique */
const tookOff = id => { const s = saleById(id); return changeSale(id, { ...s, end: { withdrawn: { at: Date.now() } } }, tr('sales.withdrawn', { name: s.name }), 'x'); };
function saleRow(s) {
  const { sold, withdrawn } = s.end || {}, paid = sold?.price || s.price, other = sold && (paid.count !== s.price.count || paid.currency !== s.price.currency), guess = sold?.since != null, asks = sold?.entry === UNTOLD;
  const lost = sold?.entry && !asks && !LEDGER.data.entries.some(e => e.id === sold.entry), when = guess ? tr('sales.row_guess', { window: saleWindow(sold) }) : sold ? tr('sales.row_sold', { when: saleWhen(sold.at) }) : withdrawn ? tr('sales.row_withdrawn', { when: saleWhen(withdrawn.at) }) : s.shop ? tr('sales.row_listed', { ago: ago(s.at) }) : tr('sales.row_open', { when: saleWhen(s.at) });
  const row = `<button type="button" class="li salr" data-i="${esc(s.id)}" aria-pressed="false">${itemPic(s.name, s.base)}<span class="tx"><b class="${esc(s.rarity)}">${esc(s.name)}</b><small><span>${when}</span>${s.league === D.char.league ? '' : tag('', esc(s.league))}${guess && !sold.confirmed ? tag('', tr('sales.by_app')) : ''}${asks ? tag('warn', tr('sales.asks'), 'wa') : ''}${lost ? tag('warn', tr('sales.not_posted'), 'wa') : ''}${sold && !lost && !sold.entry && sold.divine == null ? tag('warn', tr('sales.no_divine'), 'wa') : ''}</small></span><span class="r"><b class="b">${saleAmount(paid)}</b>${other ? `<small class="m">${tr('sales.asked', { price: saleAmount(s.price) })}</small>` : ''}</span></button>`;
  return guess && !sold.confirmed ? `<div class="salw">${row}${button(tr('sales.took_off'), { name: tr('sales.took_off_name', { name: esc(s.name) }), kind: 'gh', data: `data-took="${esc(s.id)}"` })}</div>` : row;
}
/* o que voltou à loja continua à venda; aqui fica o porquê de a venda ter saído */
const backRow = s => `<div class="li salr">${itemPic(s.name, s.base)}<span class="tx"><b class="${esc(s.rarity)}">${esc(s.name)}</b><small>${tr('sales.came_back', { window: saleWindow({ since: s.shop.back.since, at: s.shop.back.until }), when: saleWhen(s.shop.back.at) })}</small></span><span class="r"><b class="b">${saleAmount(s.price)}</b></span></div>`;
/* quanto vale agora tudo o que está à venda nesta liga */
function openTotal(open) {
  const rates = open.filter(s => s.league === D.char.league).map(s => { const rate = coinRate(s.price.currency, Date.now(), s.league); return rate == null ? null : rate * s.price.count; }), known = rates.filter(v => v != null);
  return { worth: known.reduce((n, v) => n + v, 0), known: known.length, unpriced: rates.length - known.length };
}
const totalHtml = ({ worth, known, unpriced }) => `${known ? `<span class="m">${tr('sales.total')}</span><b class="b">${exact(worth)} div</b>` : ''}${unpriced ? tag('warn', tr('sales.total_unpriced', { n: unpriced }), 'wa') : ''}`;
PAGES.sales = {
  need: () => Promise.all([needLedger(), needMarket(), needShop()]),
  top: () => `<span class="sp"></span>${LEDGER.data && shopOn() && !SHOP.editing ? `<button type="button" class="btn" id="shop-read"${SHOP.busy ? ' disabled' : ''}>${shopReadFace()}</button>` : ''}`,
  html() {
    if (!TAURI) return empty(tr('common.open_app'), tr('sales.only_app'));
    if (!LEDGER.data) return empty(tr('sales.cannot_open'), `${esc(LEDGER.error)} ${tr('sales.kept_safe')}`);
    const { sales } = LEDGER.data, last = s => (s.end?.sold || s.end?.withdrawn || s).at, open = sales.filter(s => !s.end), setup = !IN_EXAMPLE && (!shopOn() || SHOP.editing);
    const group = (title, list, row = saleRow, action = '') => list.length ? panel(`${title} <span class="m">${fmt(list.length)}</span>`, [...list].sort((a, b) => last(b) - last(a)).map(row).join(''), { flush: true, action }) : '';
    const state = shopOn() && !setup ? `<section class="gnote" id="shop-state" role="status">${shopState()}</section>` : '';
    const lists = sales.length ? `<div class="stack" id="sales">${group(tr('sales.group_open'), open, saleRow, totalHtml(openTotal(open)))}${group(tr('sales.group_sold'), sales.filter(s => s.end?.sold))}${group(tr('sales.group_back'), open.filter(s => s.shop?.back), backRow)}${group(tr('sales.group_withdrawn'), sales.filter(s => s.end?.withdrawn))}</div>` : setup ? '' : empty(tr('sales.empty'), tr(IN_EXAMPLE ? 'sales.empty_note' : 'sales.empty_shop'));
    return `${setup ? shopSetup() : state}${lists}<div class="acts salm"><span class="m">${tr('sales.by_hand')}</span>${button(tr('sales.list'), { icon: 'plus', kind: 'gh', data: 'data-new-sale' })}</div>`;
  },
  run(part = '') {
    if (!LEDGER.data) return;
    $('[data-new-sale]').onclick = () => openNewSale(); wireShop();
    if ($('#sales')) { onPick('sales', openSale); $$('[data-took]').forEach(b => { b.onclick = () => tookOff(b.dataset.took); }); }
    const copied = part.startsWith('item-') && ratedItem(part.slice(5))?.text;
    if (copied) openNewSale(copied); else if (saleById(part)) { const row = $(`#sales [data-i="${CSS.escape(part)}"]`); row.scrollIntoView({ block: 'nearest' }); row.click(); $('#side button').focus(); }
  }
};
