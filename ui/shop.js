/* a loja da pessoa, que o Rust lê no site do trade só depois que ela liga aqui */
const SHOP = { busy: false, editing: false, suggested: null };
const SOLD_SCREENS = ['sales', 'ledger', 'session'];
const shopOn = () => !!CHOICES?.settings.shopWatch && !IN_EXAMPLE;
const shopAccount = () => CHOICES?.settings.shopAccount || '';
/* a última leitura, se foi da conta e da liga de agora */
const lastShop = () => { const shop = LEDGER.data?.shop; return shop && shop.account === shopAccount().toLowerCase() && (!D.char.league || shop.league === D.char.league) ? shop : null; };
/* qualquer outro nome acharia zero anúncios, sem erro */
const isAccount = name => /^[^#]*[^#\s][^#]*#\d{4,}$/.test(name);

async function needShop() {
  if (!TAURI) return;
  if (!CHOICES) await needChoices();
  if (!shopAccount() && SHOP.suggested == null) SHOP.suggested = await api.shopAccount().catch(() => '') || '';
}
async function setShop(change) {
  try { await api.choose(change); Object.assign(CHOICES.settings, change); } catch (e) { complain(e); return false; }
  return true;
}
async function readShop() {
  if (SHOP.busy) return;
  SHOP.busy = true; paintShop(); let read = false;
  try { read = await api.shopRead(); if (!read) { const until = lastShop()?.state === 'limited' && lastShop().until; say({ icon: glyph('k_clock'), text: until > Date.now() ? tr('shop.wait', { time: hourOf(until) }) : tr('shop.just_read') }); } } catch (e) { complain(e); }
  SHOP.busy = false; paintShop();
}
/* só a faixa do estado e o botão, para não fechar o que a pessoa está digitando */
function paintShop() {
  if (ROUTE.id !== 'sales' || !LEDGER.data) return;
  if ($('#shop-state')) $('#shop-state').innerHTML = shopState();
  const b = $('#shop-read'); if (b) { b.disabled = SHOP.busy; b.innerHTML = shopReadFace(); }
}
const shopReadFace = () => `${SHOP.busy ? busyMark : glyph('refresh')}<span>${tr(SHOP.busy ? 'shop.reading' : 'common.update')}</span>`;

/* o que a última leitura diz, e o que ela não diz */
function shopState() {
  const shop = lastShop(), at = shop?.read ? tr('shop.last_full', { when: saleWhen(shop.read) }) : tr('shop.never_full');
  const vanished = shop?.state === 'complete' && LEDGER.data.sales.some(s => !s.end && s.shop?.missed && s.shop.account === shop.account && s.league === shop.league);
  const [tone, title, note] = !shop ? ['', tr('shop.first'), tr('shop.first_note')]
    : vanished ? ['wa', tr('shop.vanished'), tr('shop.vanished_note')]
      : shop.state === 'complete' ? ['ok', tr('shop.complete', { when: saleWhen(shop.read) }), shop.total ? tr('shop.complete_note', { n: shop.total }) : tr('shop.none_note', { account: esc(shopAccount()) })]
        : shop.state === 'partial' ? ['wa', tr('shop.partial', { seen: fmt(shop.seen), total: fmt(shop.total) }), `${tr('shop.partial_note')} ${at}`]
          : ['wa', tr(`shop.${shop.state}`), `${shop.until > Date.now() ? `${tr('shop.next_try', { when: saleWhen(shop.until) })} ` : ''}${at}`];
  const left = shop?.unpriced ? `<small class="wa">${tr('shop.unpriced', { n: shop.unpriced })}</small>` : '';
  return `${tone === 'wa' ? glyph('warn') : navIcon('sales')}<span><b class="${tone === 'wa' ? 'wa' : ''}">${title}</b><small>${note}</small>${left}</span>`;
}

/* o passo único: a conta, o que é contatado e o risco */
const shopSetup = () => `<section class="pan" id="shop-setup"><header><h2>${tr('shop.setup')}</h2></header><div class="in stack"><p>${tr('shop.setup_note')}</p>
  <ul class="facts3">${[['globe', 'shop.contacts'], ['lock', 'shop.keeps'], ['warn', 'shop.risk']].map(([icon, key]) => `<li>${glyph(icon)}<span>${tr(key)}</span></li>`).join('')}</ul>
  <div class="field"><span class="m">${tr('shop.account')}</span><input class="inp" id="shop-name" autocomplete="off" spellcheck="false" maxlength="64" placeholder="${tr('shop.account_hint')}" aria-label="${tr('shop.account')}" aria-describedby="shop-name-note" value="${esc(shopAccount() || SHOP.suggested || '')}"><span class="no" id="shop-name-note" role="alert"></span>${!shopAccount() && SHOP.suggested ? `<small class="m">${tr('shop.from_pob')}</small>` : ''}</div>
  <div class="acts">${button(tr(shopOn() ? 'shop.save_account' : 'shop.turn_on'), { icon: 'check', kind: 'pri', id: 'shop-start' })}${shopOn() ? button(tr('common.cancel'), { kind: 'gh', id: 'shop-cancel' }) : ''}</div></div></section>`;
function wireShop() {
  $('#shop-read')?.addEventListener('click', readShop);
  $('#shop-cancel')?.addEventListener('click', () => { SHOP.editing = false; route(); });
  const field = $('#shop-name'); if (!field) return;
  const start = async () => {
    const shopAccount = field.value.trim(), good = isAccount(shopAccount);
    field.setAttribute('aria-invalid', !good); $('#shop-name-note').textContent = good ? '' : tr('shop.account_wrong');
    if (!good) return field.focus();
    if (!await setShop({ shopAccount, shopWatch: true })) return;
    SHOP.editing = false; await route(); $('#shop-read')?.focus(); readShop();
  };
  $('#shop-start').onclick = start; field.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); start(); } };
}

/* em Configurações */
const shopSection = () => IN_EXAMPLE ? '' : section_('sales', tr('shop.title'), tr('shop.settings_note'), '<div id="shop-box"></div>');
function paintShopBox() {
  const box = $('#shop-box'); if (!box) return;
  const on = shopOn(), account = shopAccount();
  box.innerHTML = `<div class="krow gamerow">${navIcon('sales').replace('class="nv"', 'class="g"')}<span><b>${tr('shop.follow')}</b><small class="m">${account ? esc(account) : tr('shop.no_account')}</small></span><button type="button" role="switch" aria-checked="${on}" aria-label="${tr('shop.follow')}" id="shop-switch"><span class="swt" style="display:block"><i></i></span></button></div>${account ? `<div class="acts">${button(tr('shop.change_account'), { kind: 'gh', id: 'shop-change' })}</div>` : ''}`;
  $('#shop-switch').onclick = async () => { if (!account) return go('sales'); if (await setShop({ shopWatch: !on })) { paintShopBox(); $('#shop-switch').focus({ preventScroll: true }); if (!on) api.shopRead().catch(complain); } };
  $('#shop-change')?.addEventListener('click', () => { SHOP.editing = true; go('sales'); });
}

/* o Rust leu, sozinho ou pelo botão */
listen('shop-read', async ({ payload: sold }) => {
  await needLedger();
  sold.forEach(({ name, price }) => notify('sold', 1, tr('shop.sold', { name, price: `${fmt(price.count)} ${price.currency}` })));
  // com algo aberto ao lado, a tela só muda quando a pessoa terminar
  if (D && SOLD_SCREENS.includes(ROUTE.id) && !SHOP.editing && $('#side').classList.contains('shut') && !$('.menu')) await route(); else paintShop();
});
