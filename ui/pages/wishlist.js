/* lista de desejos: o que a pessoa quer comprar ou fazer, medido de novo no personagem em uso */
const WISHES = { list: [], error: '', turn: Promise.resolve(), now: new Map(), key: '', measuring: 0, failed: '', open: '', saving: new Set() };
const WISH_JOBS = 20, DAY_MS = 864e5;
const WISH_ORIGINS = () => ({ compare: tr('nav.compare'), queue: tr('wishlist.from_queue'), assistant: tr('wishlist.from_assistant'), guide: tr('wishlist.from_guide') });
const wishById = id => WISHES.list.find(w => w.id === id);

/* lê, ou muda e lê, um pedido de cada vez: `change` parte sempre do que o pedido anterior deixou */
function askWishes(change = () => null) {
  const run = async () => { const { wishes, kept } = await api.wishlist(change()); Object.assign(WISHES, { list: wishes, error: '' }); return kept; };
  const done = WISHES.turn.then(run); WISHES.turn = done.catch(() => {}); return done;
}
async function needWishes() {
  if (!TAURI) return;
  try { await askWishes(); } catch (e) { WISHES.error = errorText(e); }
}
async function editWish(id, edit) {
  try { await askWishes(() => { const wish = wishById(id); return wish ? { kind: 'put', wish: { ...wish, ...edit } } : null; }); return true; } catch (e) { complain(e); return false; }
}

/* por que a mudança não serve no personagem em uso; vazio quando serve. É o código, porque fica guardado até a próxima medição */
function changeProblem(change, build, gems) {
  const { swap, gem, gemLevel, disable, nodes, level } = change;
  if (swap) { const [from, to] = swap; if (gems.includes(to)) return { cannot: 'repeat', name: to }; if (!gems.includes(from)) return { cannot: 'swap', name: from }; }
  if (gemLevel) { if (gems[0] !== gem) return { cannot: 'raise', name: gem }; if (mainGem().level >= gemLevel) return { cannot: 'gem_level', name: gem, level: mainGem().level }; }
  if (level && D.char.level >= level) return { cannot: 'level', level: D.char.level };
  if ((disable || nodes) && build !== D.build) return { cannot: 'build', name: build };
  if (disable && !D.groups.some(g => g.gems[0]?.name === gem)) return { cannot: 'find', name: gem };
  return nodes?.every(id => D.tree.mine.includes(id)) ? { cannot: 'tree' } : null;
}
const wishProblem = error => error.cannot ? tr(`wishlist.cannot_${error.cannot}`, error) : errorText(error);
/* o número do grupo muda quando a pessoa mexe nas gemas; o nome, não */
const currentChange = change => change.disable ? { ...change, disable: [D.groups.findIndex(g => g.gems[0]?.name === change.gem) + 1] } : change;
const lacking = (now, before) => Object.fromEntries(ATTR().map(([k]) => { const by = x => Math.max(0, (x[`Req${k}`] || 0) - (x[k] || 0)); return [k, by(now) > by(before) ? by(now) : 0]; }));
const gainOver = (now, before) => ({ dps: pct(now.CombinedDPS, before.CombinedDPS), ehp: pct(now.TotalEHP, before.TotalEHP), spirit: Math.round((now.SpiritUnreserved || 0) - (before.SpiritUnreserved || 0)) });

/* o ganho de cada desejo sozinho, por cima do que já foi comprado (`bought`) e ainda não está no save */
async function measureWishes(list, bought = []) {
  const found = new Map(), taken = new Set(), pieces = [...bought, ...list].filter(w => w.thing.item), rated = new Map(), have = [], jobs = [];
  if (pieces.length) (await api.tool('rate_items', { items: pieces.map(w => w.thing.item.text), goal: 'balanced', detail: true })).items.forEach(i => rated.set(pieces[i.index], i));
  const fits = w => { const item = rated.get(w); return item.error ? [] : [item, ...item.others || []]; };
  const gems = () => have.reduce((names, { swap }) => swap ? names.map((name, i) => i && name === swap[0] ? swap[1] : name) : names, mainGroup().gems.map(g => g.name));
  for (const { thing, build } of bought.filter(w => w.thing.change)) if (!changeProblem(thing.change, build, gems())) have.push(currentChange(thing.change));
  for (const w of bought.filter(w => w.thing.item)) { const fit = fits(w).find(f => !taken.has(f.slot)); if (fit) { taken.add(fit.slot); have.push({ items: { [fit.slot]: w.thing.item.text } }); } }
  for (const w of list) {
    const { item, change } = w.thing;
    if (item) {
      const piece = rated.get(w);
      if (piece.error) found.set(w.id, { error: piece.error });
      else if (have.length) jobs.push(...fits(w).map(f => ({ w, piece, slot: f.slot, change: { items: { [f.slot]: item.text } } })));
      else { const now = Object.fromEntries(Object.entries(piece.delta).map(([k, by]) => [k, piece.now[k] + by])); found.set(w.id, { ...gainOver(now, piece.now), lack: piece.missing, slot: piece.slot, piece }); }
    } else if (change) {
      const error = changeProblem(change, w.build, gems());
      if (error) found.set(w.id, { error }); else jobs.push({ w, change: currentChange(change) });
    } else found.set(w.id, { unmeasured: true });
  }
  if (!jobs.length) return found;
  const [before] = await api.calc([scenarioJob(have, 'base')]); if (before.error) throw before.error;
  for (let i = 0; i < jobs.length; i += WISH_JOBS) {
    const batch = jobs.slice(i, i + WISH_JOBS), answers = await api.calc(batch.map(({ w, change }) => scenarioJob([...have, change], w.id)));
    batch.forEach(({ w, piece, slot }, n) => {
      const now = answers[n], old = found.get(w.id), error = now.error || now.misfits && { cannot: 'fit' };
      const got = error ? { error, piece } : { ...gainOver(now, before), lack: lacking(now, before), unread: [...now.unread || [], ...now.skipped || []], slot, piece };
      if (!old || old.error || !error && got.dps + got.ehp > old.dps + old.ehp) found.set(w.id, got);
    });
  }
  return found;
}
/* comprado com este personagem e ainda fora do save que o app mede */
const pendingWishes = () => WISHES.list.filter(w => w.bought?.build === D.build && w.bought.at > D.modified);
async function needWishGains() {
  if (!TAURI || WISHES.error) return;
  const bought = pendingWishes(), key = JSON.stringify([D.build, D.modified, D.main, bought.map(w => w.id)]), turn = ++WISHES.measuring;
  if (key !== WISHES.key) Object.assign(WISHES, { key, now: new Map() });
  const fresh = WISHES.list.filter(w => !w.bought && !WISHES.now.has(w.id)); WISHES.failed = '';
  if (!fresh.length) return;
  try {
    const got = await measureWishes(fresh, bought); if (turn !== WISHES.measuring) return;
    got.forEach((gain, id) => WISHES.now.set(id, gain)); findArt([...got.values()].map(g => g.piece).filter(Boolean));
  } catch (e) { if (turn === WISHES.measuring) WISHES.failed = errorText(e); }
}

/* guarda, com o ganho medido agora; o que já está na lista é aberto no lugar */
async function saveWish(draft) {
  // só o clique repetido no mesmo desejo é ignorado
  const thing = JSON.stringify(draft.thing); if (WISHES.saving.has(thing)) return;
  WISHES.saving.add(thing);
  try {
    const wish = { id: String(Date.now()), at: Date.now(), rarity: '', reason: '', price: null, gain: null, bought: null, build: D.build, skill: mainGem().name, ...draft };
    const got = (await measureWishes([wish])).get(wish.id);
    if (got.piece) { const { title, base, rarity } = got.piece; Object.assign(wish, { name: wish.name || title, rarity, thing: { item: { ...wish.thing.item, base } } }); }
    else if (wish.thing.item && draft.named) wish.thing = { named: draft.named };
    else if (wish.thing.item) throw got.error;
    delete wish.named;
    if (got.dps != null) wish.gain = { dps: got.dps, ehp: got.ehp };
    const kept = await askWishes(() => ({ kind: 'put', wish })), open = () => { if (CHAT_COVERS.matches && chatOpen()) closeChat(); go('wishlist', kept); };
    if (kept === wish.id) { say({ icon: glyph('wish'), text: tr('wishlist.saved', { name: wish.name }), value: tr('common.open'), run: open }); if (ROUTE.id === 'wishlist') route(); }
    else { say({ icon: glyph('wish'), text: tr('wishlist.known', { name: wishById(kept).name }) }); open(); }
  } catch (e) { complain(e); } finally { WISHES.saving.delete(thing); }
}
const wishButton = (data = 'data-wish') => button(tr('wishlist.add'), { icon: 'wish', kind: 'gh', data });
const itemWish = (item, origin) => ({ origin, name: item.title, thing: { item: { text: item.text, base: item.base || '' } }, price: priceOf(item) || null, reason: placeText(item) });
const actionWish = (action, { title, why }) => ({ origin: 'queue', name: title, reason: why, thing: { change: { ...action.apply, ...action.gem && { gem: action.gem } } } });
/* sem base ou sem mods não há o que medir, e fica só o nome */
const guideWish = (it, stage) => ({ origin: 'guide', name: it.name, reason: `${D.plan.title}, ${stageName(stage.name)}`, named: { slot: it.slot, name: it.name }, thing: it.base && it.mods.length ? { item: { text: [`Rarity: ${it.rarity.toUpperCase()}`, it.name, it.base, 'Implicits: 0', ...it.mods].join('\n'), base: it.base } } : { named: { slot: it.slot, name: it.name } } });
function suggestedWish({ title, input: i }) {
  const change = { ...i.swap_support && { swap: [i.swap_support.from, i.swap_support.to] }, ...i.gem_level && { gemLevel: i.gem_level, gem: mainGem().name }, ...i.level && { level: i.level }, ...i.mods?.length && { mods: i.mods.join('\n') }, ...i.low_life && { config: { conditionLowLife: true } } };
  if (i.items?.length === 1 && !Object.keys(change).length) return { origin: 'assistant', reason: title, thing: { item: { text: i.items[0].text, base: '' } } };
  if (i.items?.length) change.items = Object.fromEntries(i.items.map(x => [x.slot, x.text]));
  return { origin: 'assistant', name: title, reason: tr('wishlist.suggested'), thing: { change } };
}

/* só o que é vendido na bolsa tem preço sem a pessoa informar */
function wishQuote({ thing: { named, change } }) {
  const name = named?.name || change && Object.keys(change).length === 1 && change.swap?.[1];
  return name ? MARKET.data && MARKET.byName.get(name) : null;
}
/* em divine; nada quando não há preço ou câmbio */
const wishPrice = w => w.price ? w.price / (MARKET.data?.exalted || NaN) || null : wishQuote(w)?.divine || null;
const paidWishes = () => { const total = STASH_FILE.error || !MARKET.data ? 0 : stashWorth(); return WISHES.list.filter(w => !w.bought && total > 0 && wishPrice(w) && wishPrice(w) <= total); };
const countAge = () => !state.stashAt ? tr('wishlist.no_date') : Date.now() - state.stashAt > DAY_MS ? tr('wishlist.counted_on', { date: savedOn(state.stashAt) }) : '';
const paidText = () => { const age = countAge(); return age ? tr('wishlist.paid_age', { age }) : tr('wishlist.paid'); };
function paintPaidWishes() {
  const box = $('#stash-wishes'), paid = paidWishes(); if (!box) return;
  box.hidden = !paid.length; if (!paid.length) return;
  const names = paid.slice(0, 3).map(w => `<b class="b" style="display:inline">${esc(w.name)}</b>`), rest = paid.length - 3, age = countAge();
  box.innerHTML = `${glyph('wish')}<span>${tr(paid.length > 1 ? 'wishlist.covers_each' : 'wishlist.covers', { wishes: LIST.format(rest > 0 ? [...names, tr('wishlist.others', { n: rest })] : names) })}${age ? ` <span class="wa">${esc(capital(age))}.</span>` : ''}</span><div class="acts">${button(tr('wishlist.see_wishes'), { data: 'data-go="wishlist"' })}</div>`;
}

const wishPic = ({ thing: { item, change, named }, name }) => change ? change.swap ? swapPic(...change.swap) : change.gem ? gemPic(change.gem) : `<span class="big">${glyph('k_up')}</span>` : itemPic(name, item?.base ?? named.name);
const wishCost = w => { const quote = wishQuote(w); return w.price ? `${fmt(w.price, w.price % 1 ? 1 : 0)} ex` : quote ? priceHtml(quote.divine) : tr('common.no_price'); };
const savedGain = w => w.gain ? tr('wishlist.saved_gain', { build: esc(w.build), skill: esc(w.skill), date: savedOn(w.at), dps: gainText(w.gain.dps), ehp: gainText(w.gain.ehp) }) : '';
function wishRow(w, paid, top) {
  const live = WISHES.now.get(w.id), measured = live?.dps != null, by = k => measured && Math.abs(live[k]) >= .05 ? live[k] : 0;
  const tags = w.bought ? tag('check', tr(w.thing.change ? 'wishlist.done_on' : 'wishlist.bought_on', { date: savedOn(w.bought.at) }), 'ok') : [paid.includes(w) && tag('k_check', paidText(), 'ok'), live?.error && tag('warn', esc(wishProblem(live.error)), 'wa'), live?.unmeasured && tag('', tr('wishlist.unmeasured')), live?.unread?.length && tag('warn', tr('wishlist.unread'), 'wa'), lackTags(live?.lack)].filter(Boolean).join('');
  const gains = w.bought ? '<span></span><span></span><span></span>' : gainCell('CombinedDPS', by('dps'), { top, text: `${sgn(by('dps'), 1)}%` }) + gainCell('TotalEHP', by('ehp'), { top, text: `${sgn(by('ehp'), 1)}%` }) + gainCell('SpiritUnreserved', live?.spirit || 0);
  return `<button type="button" class="li two queued" data-i="${esc(w.id)}" aria-pressed="${w.id === WISHES.open && !$('#side').classList.contains('shut')}">${wishPic(w)}<span class="tx"><b>${esc(w.name)}</b><small>${w.reason ? `<span class="t2">${esc(w.reason)}</span>` : ''}${tags}${w.build !== D.build ? tag('', tr('wishlist.kept_with', { build: esc(w.build) })) : ''}${!w.bought && !measured && w.gain ? `<span>${savedGain(w)}</span>` : ''}</small></span>${gains}<span class="r cost"><span class="m">${wishCost(w)}</span></span></button>`;
}
/* os que mais rendem primeiro; o que não foi medido vai para o fim */
const wishOrder = () => { const worth = w => { const live = WISHES.now.get(w.id); return live?.dps == null ? -Infinity : live.dps + live.ehp; }; return WISHES.list.filter(w => !w.bought).sort((a, b) => worth(b) - worth(a) || b.at - a.at); };
function paintWishes() {
  const box = $('#wishes'); if (!box) return;
  const open = wishOrder(), done = WISHES.list.filter(w => w.bought).sort((a, b) => b.bought.at - a.bought.at), paid = paidWishes(), top = Math.max(1, ...open.flatMap(w => { const live = WISHES.now.get(w.id); return [Math.abs(live?.dps || 0), Math.abs(live?.ehp || 0)]; }));
  box.innerHTML = panel(tr('wishlist.wanted'), open.length ? `<div class="queued qh"><span></span><span></span><span>DPS</span><span>${tr('common.ehp')}</span><span>Spirit</span><span>${tr('common.price')}</span></div>${open.map(w => wishRow(w, paid, top)).join('')}` : `<p class="m" style="padding:14px">${tr('wishlist.all_done')}</p>`, { flush: true })
    + (done.length ? panel(tr('wishlist.done'), done.map(w => wishRow(w, paid, top)).join(''), { flush: true }) : '');
}

async function refreshWishes() {
  if (ROUTE.id !== 'wishlist') return;
  closeSide(); $('#wish-busy').innerHTML = `${busyMark} ${tr('wishlist.measuring')}`; await route();
  if (document.activeElement === document.body) ($('#wishes .li') || $('#page')).focus({ preventScroll: true });
}
const setBought = async (id, bought) => { if (!await editWish(id, { bought })) return false; await refreshWishes(); return true; };
async function buyWish(w) {
  if (await setBought(w.id, { at: Date.now(), build: D.build })) say({ icon: glyph('check'), text: tr(w.thing.change ? 'wishlist.marked_done' : 'wishlist.marked_bought', { name: w.name }), value: tr('common.undo'), run: () => setBought(w.id, null) });
}
async function dropWish(id) {
  let gone;
  try { await askWishes(() => { gone = wishById(id); return { kind: 'drop', id }; }); } catch (e) { return complain(e); }
  if (gone) say({ icon: glyph('trash'), text: tr('wishlist.left', { name: gone.name }), value: tr('common.undo'), run: async () => { try { await askWishes(() => ({ kind: 'put', wish: gone })); } catch (e) { return complain(e); } await refreshWishes(); } });
  await refreshWishes();
}
function openWish(id) {
  const w = wishById(id), live = WISHES.now.get(id), piece = live?.piece, quote = wishQuote(w); WISHES.open = id;
  const gain = live?.dps != null ? `<p class="m">${tr(live.slot ? 'wishlist.now_in' : 'wishlist.now_with', { build: esc(D.build), slot: esc(slotName(live.slot)) })}</p><div class="vals" style="border:0;padding:6px 0"><span style="--k:var(--ac)">${glyph('k_dps')}DPS <b>${gainText(live.dps)}</b></span><span style="--k:var(--plain)">${glyph('k_ehp')}${tr('common.ehp')} <b>${gainText(live.ehp)}</b></span></div>${lackTags(live.lack)}`
    : live?.error ? tag('warn', esc(wishProblem(live.error)), 'wa') : live?.unmeasured ? `<p class="m">${tr('wishlist.only_name')}</p>` : '';
  const body = `<section class="sec">${gain}${w.gain ? `<p class="m" style="margin-top:8px">${savedGain(w)}.</p>` : ''}${w.thing.change?.mods ? `<p class="Mexplicit" style="margin-top:8px;white-space:pre-line">${esc(w.thing.change.mods)}</p>` : ''}<p class="m" style="margin-top:8px">${tr('wishlist.came_from', { origin: WISH_ORIGINS()[w.origin], date: savedOn(w.at) })}</p></section>
    <section class="sec"><div class="field"><span class="m">${tr('wishlist.seen_price')}</span>${amount('wish-price', { value: w.price ? plainNumber(w.price) : '', placeholder: tr(quote ? 'wishlist.use_exchange' : 'common.no_price'), label: tr('common.price'), end: coinPic('exalted'), data: 'aria-describedby="wish-price-note"' })}<span class="no" id="wish-price-note" role="status"></span></div>${quote ? `<p class="acts m">${tr('wishlist.on_exchange', { price: priceHtml(quote.divine) })}</p>` : ''}
    <div class="field" style="margin-top:12px"><span class="m">${tr('wishlist.reason')}</span>${area('wish-reason', { value: w.reason, placeholder: tr('wishlist.reason_hint'), label: tr('wishlist.reason') })}</div>
    <div class="acts">${w.bought ? button(tr('wishlist.back'), { icon: 'refresh', data: 'data-back' }) : button(tr(w.thing.change ? 'common.done_already' : 'wishlist.bought'), { icon: 'check', kind: 'pri', data: 'data-buy' })}${button(tr('common.remove'), { icon: 'trash', kind: 'gh', data: 'data-remove' })}</div></section>`;
  openSide(tr('wishlist.wish'), piece ? itemSheet({ name: w.name, base: piece.base, rarity: RARITIES[piece.rarity] || 'Rare', detail: piece.detail, quality: piece.detail?.quality, ilvl: piece.detail?.level }, { extra: body }) : `<div class="it"><div class="pic">${wishPic(w)}</div><div><h2 class="${RARITIES[w.rarity] || ''}">${esc(w.name)}</h2></div></div>${body}`);
  const edit = async change => { if (await editWish(id, change)) paintWishes(); };
  $('#wish-price').oninput = e => { const fine = markNumber(e.target); $('#wish-price-note').textContent = fine ? '' : tr('common.only_number'); if (fine) edit({ price: readNumber(e.target.value) || null }); };
  onArea('wish-reason', reason => edit({ reason }));
  $('#side [data-buy]')?.addEventListener('click', () => buyWish(w)); $('#side [data-back]')?.addEventListener('click', () => setBought(id, null));
  $('#side [data-remove]').onclick = () => dropWish(id);
}

PAGES.wishlist = {
  need: () => Promise.all([loadStash(), needMarket(), needWishes().then(needWishGains)]),
  top: () => `<span class="m t2">${WISHES.list.length ? tr('wishlist.measured_on', { build: esc(D.build), skill: esc(mainGem().name) }) : ''}</span><span class="sp"></span><span class="m" id="wish-busy" role="status"></span>`,
  html() {
    if (WISHES.error) return empty(tr('wishlist.cannot_open'), `${esc(WISHES.error)} ${tr('wishlist.kept_safe')}`);
    if (!WISHES.list.length) return empty(tr('wishlist.empty'), tr('wishlist.empty_note'), `<div class="acts" style="justify-content:center">${button(tr('wishlist.open_queue'), { icon: 'k_up', kind: 'pri', data: 'data-go="upgrades"' })}${button(tr('wishlist.compare'), { data: 'data-go="compare"' })}</div>`);
    const counted = pendingWishes();
    return `${WISHES.failed ? `<p class="wa" role="alert">${esc(WISHES.failed)} ${tr('wishlist.old_gains')}</p>` : ''}${counted.length ? `<p class="m">${tr('wishlist.counted', { n: counted.length, names: esc(LIST.format(counted.map(w => w.name))) })}</p>` : ''}
      <div id="wishes" class="stack"></div><p class="m">${tr('wishlist.note')}${paidWishes().length > 1 ? ` ${tr('wishlist.note_paid')}` : ''}</p>`;
  },
  run(part) {
    if (!$('#wishes')) return;
    paintWishes();
    const known = wishById(part);
    onPick('wishes', openWish, known ? null : wishOrder()[0]?.id);
    if (known) { openWish(part); paintWishes(); $(`#wishes [data-i="${CSS.escape(part)}"]`).scrollIntoView({ block: 'nearest' }); $('#side button').focus(); }
  }
};
document.addEventListener('click', e => {
  const id = e.target.closest('[data-wish-item]')?.dataset.wishItem, item = id && ratedItem(id);
  if (item) saveWish(itemWish(item, 'compare'));
});
