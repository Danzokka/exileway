/* o que está à venda e o que foi vendido, só pelo que a pessoa marca; a venda vira um lançamento do livro-caixa */
const SALE_COINS = [['Exalted Orb', 'exalted'], ['Divine Orb', 'divine'], ['Chaos Orb', 'chaos'], ['Regal Orb', 'regal'], ['Orb of Annulment', 'annul']].map(([name, id]) => [name, name, { icon: coinPic(id) }]);
const MAX_PRICE = 999999, UNTOLD = '?';
const saleById = id => LEDGER.data?.sales.find(s => s.id === id);
const saleWhen = at => `${savedOn(at)}, ${hourOf(at)}`;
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
  return { sold: { at, price, divine: kept ?? coinRate(price.currency, at, sale.league), entry: entry || null } };
}

/* guarda a venda, ou apaga quando não há `next`; o Desfazer só volta se nada mudou nela desde então */
async function changeSale(id, next, text, icon = 'check') {
  const was = saleById(id);
  if (!await editLedger(next ? { kind: 'put_sale', sale: next } : { kind: 'drop_sale', id })) return false;
  const left = JSON.stringify(saleById(id));
  const held = document.activeElement; if (held === document.body || held?.closest('#side')) ($(`#sales [data-i="${CSS.escape(id)}"]`) || $('#page')).focus({ preventScroll: true });
  say({ icon: glyph(icon), text, value: 'Desfazer', run: () => JSON.stringify(saleById(id)) === left ? editLedger(was ? { kind: 'put_sale', sale: was } : { kind: 'drop_sale', id }) : complain('Esta venda mudou depois disso. Corrija direto nela.') });
  return true;
}

const salePrice = (key, label, { count = '', currency = 'Exalted Orb' } = {}) => `<div class="field"><span class="m">${label}</span><div class="salp">${amount(`${key}-n`, { value: count && fmt(count), placeholder: '0', label, data: `aria-describedby="${key}-note"` })}${select(`${key}-coin`, SALE_COINS, currency, { label: `Moeda: ${label.toLowerCase()}`, full: true })}</div><span class="no" id="${key}-note" role="alert"></span></div>`;
function readSalePrice(key) {
  const box = $(`#${key}-n`), count = readNumber(box.value), fine = Number.isInteger(count) && count > 0 && count <= MAX_PRICE;
  box.setAttribute('aria-invalid', !fine); $(`#${key}-note`).textContent = fine ? '' : `Escreva um número inteiro, de 1 a ${fmt(MAX_PRICE)}.`;
  if (!fine) box.focus();
  return fine ? { count, currency: chosen(`${key}-coin`) } : null;
}
const saleNameField = (value, note) => `<div class="field"><span class="m">Item</span>${area('sale-item', { value, placeholder: 'Cole o item copiado no jogo ou escreva o nome', label: 'Item' })}<span class="no" id="sale-item-note" role="alert"></span>${note ? `<small class="m">${note}</small>` : ''}</div>`;
function readSaleItem() {
  const item = saleItem($('#sale-item').value);
  $('#sale-item').setAttribute('aria-invalid', !item); $('#sale-item-note').textContent = item ? '' : 'Cole um só item copiado no jogo ou escreva o nome dele em uma linha.';
  if (!item) $('#sale-item').focus();
  return item;
}

function openNewSale(text = '') {
  const id = String(Date.now());
  openSide('Pôr à venda', `<section class="sec" style="border:0"><div class="stack">${saleNameField(text, 'O app não guarda quem comprou.')}${salePrice('ask', 'Preço pedido')}<div class="acts">${button('Pôr à venda', { icon: 'check', kind: 'pri', data: 'data-save' })}</div></div></section>`);
  onArea('sale-item'); onSelect('ask-coin', SALE_COINS); $(text ? '#ask-n' : '#sale-item').focus();
  $('#side [data-save]').onclick = async e => {
    const item = readSaleItem(), price = item && readSalePrice('ask'), b = e.currentTarget; if (!price) return;
    const same = item.text && LEDGER.data.sales.find(s => !s.end && s.text === item.text && s.id !== id);
    if (same) { say({ icon: glyph('tag'), text: `${same.name} já está à venda` }); return openSale(same.id); }
    b.disabled = true;
    if (!await changeSale(id, { ...item, id, at: Date.now(), league: D.char.league, price, end: null }, `${item.name} à venda`)) b.disabled = false;
  };
}
function openSale(id) {
  const s = saleById(id), { sold, withdrawn } = s.end || {}, name = esc(s.name);
  const status = sold ? `Marcado como vendido em ${saleWhen(sold.at)}.` : withdrawn ? `Retirado em ${saleWhen(withdrawn.at)}.` : `À venda desde ${saleWhen(s.at)}.`;
  const got = salePrice('got', 'Vendido por', sold?.price || s.price) + '<div id="sale-told"></div>', fix = button('Salvar correção', { data: 'data-fix' });
  openSide('Venda', `<div class="it"><div class="pic">${itemPic(s.name, s.base)}</div><div><h2 class="${esc(s.rarity)}">${name}</h2>${s.base ? `<p>${esc(s.base)}</p>` : ''}<p>${status}</p></div></div>
    ${s.end ? '' : `<section class="sec"><h3>Vendeu?</h3><div class="stack">${got}<div class="acts">${button('Marcar como vendido', { icon: 'check', kind: 'pri', data: 'data-sold' })}</div></div></section>`}
    <section class="sec"><h3>Corrigir</h3><div class="stack">${s.text ? '' : saleNameField(s.name)}${salePrice('ask', 'Preço pedido', s.price)}${sold ? got : ''}<div class="acts">${fix}</div></div></section>
    <section class="sec"><div class="acts">${s.end ? button('Voltar para a venda', { icon: 'refresh', data: 'data-back' }) : button('Retirar da venda', { icon: 'x', data: 'data-withdraw' })}${button('Apagar', { icon: 'trash', kind: 'gh', data: 'data-remove' })}</div></section>
    ${s.text ? `<section class="sec"><h3>Item copiado</h3><p class="m salt">${esc(s.text)}</p></section>` : ''}`);
  const act = (name_, run) => $(`#side [data-${name_}]`)?.addEventListener('click', run), entry = () => $('#sale-entry')?.dataset.value;
  if (!s.text) onArea('sale-item');
  /* pergunta só quando há um pagamento igual já lançado, para a mesma venda não entrar duas vezes */
  const paintTold = () => {
    const box = $('#sale-told'), was = entry() ?? (sold ? sold.entry || '' : UNTOLD), count = readNumber($('#got-n').value), list = count ? paymentsFor(s, { count, currency: chosen('got-coin') }) : [];
    const options = [...sold ? [] : [[UNTOLD, 'Escolha']], ['', 'Lançar agora'], ...list.map(e => [e.id, `Já está: ${sgn(e.count)} ${e.item}`, { note: saleWhen(e.at) }])];
    box.innerHTML = list.length ? `<div class="field"><span class="m">Este pagamento no Livro-caixa</span>${select('sale-entry', options, was, { label: 'Este pagamento no Livro-caixa', full: true })}<span class="no" id="sale-told-note" role="alert"></span></div>` : '<p class="m">O pagamento entra no Livro-caixa como venda.</p>';
    if (list.length) onSelect('sale-entry', options);
  };
  onSelect('ask-coin', SALE_COINS);
  if (!withdrawn) { onSelect('got-coin', SALE_COINS, paintTold); $('#got-n').oninput = paintTold; paintTold(); }
  act('sold', () => {
    const price = readSalePrice('got'); if (!price) return;
    if (entry() === UNTOLD) { $('#sale-told-note').textContent = 'Já existe uma venda com esta moeda no Livro-caixa. Diga se é este pagamento.'; return $('#sale-entry').focus(); }
    changeSale(id, { ...s, end: soldEnd(s, price, entry()) }, `${s.name} vendido por ${fmt(price.count)} ${price.currency}`);
  });
  act('fix', () => {
    const item = s.text ? {} : readSaleItem(), price = item && readSalePrice('ask'), paid = price && sold && readSalePrice('got');
    if (price && (paid || !sold)) changeSale(id, { ...s, ...item, price, end: sold ? soldEnd(s, paid, entry()) : s.end }, `${item.name || s.name} corrigido`);
  });
  act('withdraw', () => changeSale(id, { ...s, end: { withdrawn: { at: Date.now() } } }, `${s.name} retirado da venda`, 'x'));
  act('back', () => changeSale(id, { ...s, end: null }, `${s.name} de volta à venda`, 'refresh'));
  act('remove', () => changeSale(id, null, `${s.name} saiu das vendas`, 'trash'));
}

function saleRow(s) {
  const { sold, withdrawn } = s.end || {}, paid = sold?.price || s.price, other = sold && (paid.count !== s.price.count || paid.currency !== s.price.currency);
  const lost = sold?.entry && !LEDGER.data.entries.some(e => e.id === sold.entry), when = sold ? `vendido em ${saleWhen(sold.at)}` : withdrawn ? `retirado em ${saleWhen(withdrawn.at)}` : `desde ${saleWhen(s.at)}`;
  return `<button type="button" class="li salr" data-i="${esc(s.id)}" aria-pressed="false">${itemPic(s.name, s.base)}<span class="tx"><b class="${esc(s.rarity)}">${esc(s.name)}</b><small><span>${when}</span>${s.league === D.char.league ? '' : tag('', esc(s.league))}${lost ? tag('warn', 'fora do livro-caixa', 'wa') : ''}${sold && !lost && !sold.entry && sold.divine == null ? tag('warn', 'sem preço em divine', 'wa') : ''}</small></span><span class="r"><b class="b">${saleAmount(paid)}</b>${other ? `<small class="m">pediu ${saleAmount(s.price)}</small>` : ''}</span></button>`;
}
const SALES_LIMIT = `<section class="gnote">${navIcon('sales')}<span><b>Aqui está só o que você marcou</b><small>O app não sabe o que foi vendido com o jogo fechado, porque ainda não há uma fonte autorizada, e nunca consulta os anúncios do trade.</small></span></section>`;
PAGES.sales = {
  title: 'Vendas', need: () => Promise.all([needLedger(), needMarket()]),
  top: () => `<span class="m t2">${LEDGER.data?.sales_at ? `Última mudança: ${saleWhen(LEDGER.data.sales_at)}` : ''}</span><span class="sp"></span>${LEDGER.data?.sales.length ? button('Pôr à venda', { icon: 'plus', data: 'data-new-sale' }) : ''}`,
  html() {
    if (!TAURI) return empty('Abra pelo aplicativo', 'As vendas só existem no app instalado.');
    if (!LEDGER.data) return empty('Não deu para abrir as vendas', `${esc(LEDGER.error)} O app não troca o que está guardado.`);
    const { sales } = LEDGER.data, last = s => (s.end?.sold || s.end?.withdrawn || s).at, group = (title, fits) => { const list = sales.filter(fits).sort((a, b) => last(b) - last(a)); return list.length ? panel(`${title} <span class="m">${fmt(list.length)}</span>`, list.map(saleRow).join(''), { flush: true }) : ''; };
    if (!sales.length) return SALES_LIMIT + empty('Nada à venda ainda', 'Ponha aqui o item que você anunciou no jogo e, quando vender, marque por quanto. O pagamento entra no Livro-caixa.', button('Pôr à venda', { icon: 'plus', kind: 'pri', data: 'data-new-sale' }));
    return `${SALES_LIMIT}<div class="stack" id="sales">${group('À venda', s => !s.end)}${group('Vendidos', s => s.end?.sold)}${group('Retirados', s => s.end?.withdrawn)}</div>`;
  },
  run(part = '') {
    if (!LEDGER.data) return;
    $('[data-new-sale]').onclick = () => openNewSale();
    if ($('#sales')) onPick('sales', openSale);
    const copied = part.startsWith('item-') && state.items[part.slice(5)]?.text;
    if (copied) openNewSale(copied); else if (saleById(part)) { const row = $(`#sales [data-i="${CSS.escape(part)}"]`); row.scrollIntoView({ block: 'nearest' }); row.click(); $('#side button').focus(); }
  }
};
