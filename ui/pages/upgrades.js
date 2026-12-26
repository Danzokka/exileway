const SEARCH_SLOTS = ['Weapon 1', 'Weapon 2', 'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Amulet', 'Ring 1', 'Ring 2', 'Belt', 'Jewel'];
const GOALS = () => ['balanced', 'damage', 'defence'].map(id => [id, tr(`upgrades.${id}`)]);
const COINS = [['exalted', 'Exalted'], ['divine', 'Divine'], ['chaos', 'Chaos'], ['regal', 'Regal'], ['annul', 'Annulment']].map(([id, name]) => [id, name, { icon: coinPic(id) }]);
const FOUND = { answer: null, error: '', busy: false, old: false, turn: 0 };
const findLabel = () => FOUND.busy ? `${busyMark}<span>${tr('upgrades.measuring')}</span>` : `${glyph(FOUND.answer ? 'refresh' : 'search')}<span>${tr(FOUND.answer ? 'upgrades.find_again' : 'upgrades.find')}</span>`;
const QUEUE_VIEWS = () => [['all', tr('upgrades.all')], ['dps', tr('upgrades.damage')], ['ehp', tr('upgrades.defence')], ['worth', tr('upgrades.per_divine')]];
/* conjunto medido por último; `turn` descarta a resposta de um pedido antigo, e `error` é a chave de um texto ou o erro do Rust */
const PIECE_SET = { answer: null, error: '', busy: false, turn: 0 };
const BUDGET_COINS = COINS.slice(0, 2);
const forgetSet = () => Object.assign(PIECE_SET, { answer: null, error: '', busy: false, turn: PIECE_SET.turn + 1 });
FORGET.push(forgetSet, () => Object.assign(FOUND, { answer: null, error: '', busy: false, old: false, turn: FOUND.turn + 1 }));
const setProblem = () => { const { error } = PIECE_SET; return !error ? '' : typeof error === 'string' ? tr(error) ?? error : errorText(error); };
/* o espaço em que o item entra e a peça que sai dele */
const placeText = item => { const slot = slotName(item.slot); return item.worn?.title ? tr('upgrades.replaces', { slot, item: item.worn.title }) : tr('upgrades.replaces_nothing', { slot }); };

/* actions and copied items as one kind of row; gains are in percent of the character */
function queueRows() {
  const part = (by, stat) => D.base[stat] ? by / D.base[stat] * 100 : 0;
  const actions = D.actions.map((a, i) => {
    const text = actionText(a), step = pathStep(i), by = k => step ? step.now[k] - step.before[k] : 0;
    return { icon: actionIcon(a), name: text.title, note: text.why, cost: text.cost, free: a.cost.kind === 'free', check: isCheck(a), tags: a.missing ? reqTags(step?.now) || lackTags(a.missing) : '', dps: part(by('CombinedDPS'), 'CombinedDPS'), ehp: part(by('TotalEHP'), 'TotalEHP'), spirit: Math.round(by('SpiritUnreserved')), effects: text.effects, action: i };
  });
  const items = RATED.items.filter(i => !i.error && (i.delta.CombinedDPS > 1 || i.delta.TotalEHP > 1)).map(i => {
    const dps = part(i.delta.CombinedDPS, 'CombinedDPS'), ehp = part(i.delta.TotalEHP, 'TotalEHP'), trade = dps > .5 && ehp < -.5 ? tag('swap', tr('upgrades.for_damage')) : ehp > .5 && dps < -.5 ? tag('swap', tr('upgrades.for_defence')) : '';
    return { icon: itemPic(i.title, i.base), name: i.title, note: placeText(i), cost: priceOf(i) ? `${fmt(priceOf(i), priceOf(i) % 1 ? 1 : 0)} ex` : tr('common.no_price'), tags: lackTags(i.missing) + trade, dps, ehp, spirit: 0, item: i, worth: worthOf(i) };
  });
  const worth = r => r.dps + r.ehp + (r.spirit ? .1 : 0);
  return [...actions, ...items].sort((a, b) => !!b.check - !!a.check || worth(b) - worth(a));
}
/* ganho em dano e defesa por divine; por exalted enquanto o câmbio não chega, o que dá a mesma ordem */
function worthOf(i) {
  const part = k => i.now[k] ? i.delta[k] / i.now[k] * 100 : 0, price = priceOf(i);
  return price ? (part('CombinedDPS') + part('TotalEHP')) / price * (MARKET.data?.exalted || 1) : 0;
}
const setItems = () => RATED.items.filter(i => !i.error);
const pickedItems = () => setItems().filter(i => state.pieceSet.picked.includes(i.text));
/* os preços da lista estão em exalted */
const COIN_PILES = ['Divine Orb', 'Exalted Orb', 'Chaos Orb'];
/* até a pessoa digitar, o orçamento é o que ela tem em moeda no stash, para baixo */
function budgetFromStash() {
  const s = state.pieceSet, rate = MARKET.data?.exalted; if (s.typed || s.budget && !s.held || !rate) return;
  const divine = COIN_PILES.reduce((n, name) => n + (state.stash[name] || 0) * (MARKET.byName.get(name)?.divine || 0), 0);
  const most = s.coin === 'divine' ? Math.floor(divine * 10 + 1e-6) / 10 : Math.floor(divine * rate + 1e-6);
  s.budget = most > 0 ? plainNumber(most) : ''; s.held = most > 0;
}
const budgetInExalted = () => readNumber(state.pieceSet.budget) * (state.pieceSet.coin === 'divine' ? MARKET.data?.exalted || NaN : 1);
function setHtml() {
  budgetFromStash();
  const s = state.pieceSet, items = setItems(), a = PIECE_SET.answer, picked = pickedItems();
  if (!items.length) return `<p class="m">${tr('upgrades.set_none')}</p>`;
  const rows = items.map(i => { const on = picked.includes(i), place = on && a?.pieces.find(p => a.sent[p.index] === i.text); return `<button type="button" class="li" data-piece="${i.id}" aria-pressed="${on}">${itemPic(i.title, i.base)}<span class="t2"><b>${esc(i.title)}</b> <span class="m">${esc(slotName(place ? place.slot : i.slot))}</span></span><span class="m">${priceOf(i) ? `${fmt(priceOf(i), priceOf(i) % 1 ? 1 : 0)} ex` : tr('common.no_price')}</span>${on ? `<span class="ok">${glyph('check')}</span>` : ''}</button>`; }).join('');
  return `<div class="budget-set"><div class="acts">${amount('set-budget', { value: s.budget, placeholder: tr('upgrades.budget_hint'), label: tr('upgrades.budget'), data: 'aria-describedby="set-note"' })}${select('set-coin', BUDGET_COINS, s.coin, { label: tr('upgrades.budget_coin') })}${button(tr('upgrades.set_find'), { icon: 'search', data: 'id="set-find"' })}</div>
    ${s.held ? `<p class="m">${tr('upgrades.budget_held')}</p>` : ''}<span class="no" id="set-note" role="alert">${esc(setProblem())}</span><div id="set-items" role="group" aria-label="${tr('upgrades.set_items')}">${rows}</div><div id="set-result" role="status">${setResult()}</div></div>`;
}
function setResult() {
  const a = PIECE_SET.answer; if (PIECE_SET.busy) return `<p class="m">${busyMark} ${tr('upgrades.set_measuring')}</p>`;
  if (!a) return `<p class="m">${tr('upgrades.set_start')}</p>`;
  const by = k => a.changes[k]?.percent ?? 0, rate = MARKET.data?.exalted, total = by('CombinedDPS') + by('TotalEHP'), skipped = a.without_price.length ? ` ${tr('upgrades.set_skipped', { n: a.without_price.length })}` : '';
  if (!a.pieces.length) return `<p class="m">${tr('upgrades.set_no_gain')}${skipped}</p>`;
  return `<div class="vals"><span style="--k:var(--ac)">${glyph('k_dps')}DPS <b>${gainText(by('CombinedDPS'))}</b></span><span style="--k:var(--plain)">${glyph('k_ehp')}${tr('common.ehp')} <b>${gainText(by('TotalEHP'))}</b></span>${a.price ? `<span>${tr('upgrades.cost')} <b>${fmt(a.price, a.price % 1 ? 1 : 0)} ex</b></span>${rate ? `<span>${tr('upgrades.per_divine')} <b>${gainText(total / a.price * rate)}</b></span>` : ''}` : ''}</div>${lackTags(a.missing)}<p class="m">${tr(a.pieces.length > 1 ? 'upgrades.set_measured' : 'upgrades.set_measured_one')}${a.budget ? ` ${tr('upgrades.set_best')}` : ''}${skipped}</p>`;
}
async function measureSet(budget) {
  const items = budget ? setItems() : pickedItems(), turn = ++PIECE_SET.turn, got = { answer: null, error: '', busy: false };
  if (!items.length) { Object.assign(PIECE_SET, got); return paintSet(); }
  Object.assign(PIECE_SET, got, { busy: true }); paintSet();
  try {
    const goal = { dps: 'damage', ehp: 'defence' }[state.queueView] || 'balanced', sent = items.map(i => i.text);
    got.answer = { ...await api.tool('measure_set', { goal, ...budget ? { budget } : {}, items: items.map(i => ({ text: i.text, ...priceOf(i) ? { price: priceOf(i) } : {} })) }), sent, budget };
    if (budget && turn === PIECE_SET.turn) { state.pieceSet.picked = got.answer.pieces.map(p => sent[p.index]); save(); }
  } catch (e) { got.error = e; }
  if (turn === PIECE_SET.turn) { Object.assign(PIECE_SET, got); paintSet(); }
}
function paintSet() {
  const box = $('#piece-set'); if (!box) return;
  const held = document.activeElement?.closest('#piece-set') && (document.activeElement.dataset.piece ? `[data-piece="${document.activeElement.dataset.piece}"]` : document.activeElement.id && `#${document.activeElement.id}`);
  box.innerHTML = setHtml(); if (held) $(held, box)?.focus();
  if (!$('#set-budget')) return;
  const forget = () => { forgetSet(); save(); };
  $('#set-budget').oninput = e => { Object.assign(state.pieceSet, { budget: e.target.value, typed: true, held: false }); markNumber(e.target); save(); };
  $('#set-budget').onkeydown = e => { if (e.key === 'Enter') $('#set-find').click(); };
  onSelect('set-coin', BUDGET_COINS, coin => { state.pieceSet.coin = coin; forget(); paintSet(); });
  $('#set-find').onclick = () => {
    const budget = budgetInExalted();
    if (budget > 0) return measureSet(budget);
    PIECE_SET.error = Number.isNaN(readNumber(state.pieceSet.budget)) ? 'common.only_number' : Number.isNaN(budget) ? 'upgrades.set_no_rate' : 'upgrades.set_no_budget';
    paintSet(); $('#set-budget').focus();
  };
  $('#set-items').onclick = e => {
    const b = e.target.closest('[data-piece]'); if (!b) return;
    const { text } = ratedItem(b.dataset.piece), s = state.pieceSet;
    s.picked = s.picked.includes(text) ? s.picked.filter(t => t !== text) : [...s.picked, text]; forget(); measureSet();
  };
}
/* o mod obrigatório vai pelo identificador, que não depende do texto */
const mustHave = id => state.search.must.includes(id);
function openUpgrade(row) {
  if (row.item) return openItem(row.item);
  openSide(tr(row.check ? 'upgrades.check' : 'upgrades.upgrade'), `<div class="it"><div class="pic">${row.icon}</div><div><h2>${esc(row.name)}</h2><p>${row.check ? tr('upgrades.check_where') : esc(row.cost)}</p></div></div><section class="sec"><p>${esc(row.note)}</p>${row.tags ? `<div class="acts" style="gap:4px">${row.tags}</div>` : ''}</section>
    <section class="sec"><h3>${tr(row.check ? 'upgrades.check_changes' : 'upgrades.changes')}</h3><dl>${row.effects.map(([l, v]) => `<div class="prop"><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${D.actions[row.action].apply ? `<div class="acts">${button(tr('upgrades.try_lab'), { icon: 'swap', data: 'data-try' })}${row.check ? '' : wishButton()}</div>` : ''}</section>${notesOf(D.actions[row.action])}`);
  const attempt = $('#side [data-try]');
  $('#side [data-wish]')?.addEventListener('click', () => { const action = D.actions[row.action]; saveWish(actionWish(action, actionText({ ...action, missing: {} }))); });
  if (attempt) attempt.onclick = () => { startLab({}, () => switchAction(row.action, true)); };
}

/* o que a busca vai trocar: a peça de hoje e os mods dela */
function wornHere() {
  const { slot } = state.search, item = D.gear[slot], title = `<h3>${tr('upgrades.worn_now', { slot: esc(slotName(slot)) })}</h3>`; if (!item) return `${title}<p class="m">${tr('upgrades.worn_nothing')}</p>`;
  const lost = ['CombinedDPS', 'TotalEHP'].map(k => [STAT_LOOKS()[k][2], pct(D.base[k] + (item.drop?.[k] || 0), D.base[k])]).filter(([, by]) => Math.abs(by) >= .05).map(([name, by]) => `${name} ${gainText(by)}`).join(', ');
  return `${title}<p><b class="${esc(item.rarity)}">${esc(item.name)}</b> <span class="m">${lost ? tr('upgrades.worn_lost', { changes: lost }) : tr('upgrades.worn_same')}</span></p>${detailOf(item).mods.map(m => modRow(m)).join('')}`;
}
/* os que mais rendem e, nas botas, sempre a velocidade, que não muda o dano */
const MOVEMENT_SPEED = { id: 'explicit.stat_2250533757', text: '#% increased Movement Speed', typical_value: 0, gain_percent: 0 };
const foundMods = f => { const top = f.best_mods.slice(0, 8); return f.slot === 'Boots' && !top.some(m => m.id === MOVEMENT_SPEED.id) ? [...top, MOVEMENT_SPEED] : top; };

function paintFound() {
  const box = $('#found'), go_ = $('#find-go'), f = FOUND.answer; if (!box) return;
  go_.disabled = FOUND.busy; go_.innerHTML = findLabel(); go_.classList.toggle('pri', !f || FOUND.old); box.classList.toggle('stale', !!FOUND.old && !FOUND.busy);
  const columns_ = 'grid-template-columns:18px minmax(0,1fr) 120px 56px';
  box.innerHTML = FOUND.error ? `<p class="no" role="alert">${esc(errorText(FOUND.error))}</p>` : FOUND.busy ? `<div role="status" aria-label="${tr('upgrades.measuring_mods')}">${Array.from({ length: 8 }, (_, i) => `<div class="mrow skel" style="${columns_}"><i></i><i style="width:${88 - i * 7 % 40}%"></i><i></i><i></i></div>`).join('')}</div>`
    : !f ? `<p class="m">${tr('upgrades.find_start')}</p>`
    : `<p class="m" style="margin-bottom:6px">${tr(`upgrades.found_${state.search.goal}`)}</p>${ranks(f.best_mods.slice(0, 8).map(m => { const line = modLine(m); return { icon: modGlyph(line), label: `<span class="Mexplicit">${esc(line)}</span>`, value: m.gain_percent, text: `${sgn(m.gain_percent, 1)}%`, tone: 'ok' }; }))}<div class="field" style="margin-top:12px"><span class="m">${tr('upgrades.must_have')}</span><div class="acts" id="find-must" role="group" aria-label="${tr('upgrades.must_mods')}">${foundMods(f).map(m => `<button type="button" class="btn" data-must="${esc(m.id)}" aria-pressed="${mustHave(m.id)}">${mustHave(m.id) ? glyph('check') : glyph('plus')}<span>${esc(m.text.replace(/#%? ?/g, '').replace(/^to /, ''))}</span></button>`).join('')}</div></div><div class="acts" style="margin-top:12px">${outLink(f.link, tr('upgrades.open_search'), 'pri')}<span class="m">${tr('upgrades.sort_sum')}</span></div>`;
}

PAGES.upgrades = {
  need: rateItems,
  top: () => `<span class="sp"></span>${button(tr('common.measure_item'), { icon: 'paste', data: 'data-paste' })}`,
  html() {
    const s = state.search;
    return '<div class="row upg"><div class="stack">' + panel('<span id="queue-title"></span>', '<div id="queue"></div>', { flush: true, icon: 'k_up', color: 'ok', action: seg('queue-view', QUEUE_VIEWS(), state.queueView || 'all') })
      + panel(tr('upgrades.best_mods'), ranks([...D.mods].sort((a, b) => b.dps - a.dps).map(m => ({ icon: modGlyph(m.mod), label: `<span class="Mexplicit">${esc(m.mod)}</span>`, value: Math.max(0, pct(m.dps, D.base.CombinedDPS)), text: `${sgn(pct(m.dps, D.base.CombinedDPS), 1)}%` }))), { id: 'best-mods' }) + notesPanel() + panel(tr('upgrades.build_set'), '<div id="piece-set"></div>', { icon: 'k_up' }) + '</div>'
      + panel(tr('upgrades.what_search'), `<div class="row find" style="grid-template-columns:360px minmax(0,1fr);gap:20px 28px"><div class="stack" style="gap:16px"><div class="slots" id="find-slot" role="group" aria-label="${tr('upgrades.slot')}">${SEARCH_SLOTS.map(k => `<button type="button" data-slot="${k}" aria-pressed="${k === s.slot}">${itemPic(D.gear[k]?.name, D.gear[k]?.base)}<span>${k === 'Weapon 1' ? tr('upgrades.weapon') : slotName(k)}</span></button>`).join('')}</div><div class="field"><span class="m">${tr('upgrades.goal')}</span>${seg('find-goal', GOALS(), s.goal)}</div>
        <div class="field"><span class="m">${tr('upgrades.max_price')}</span>${amount('find-max', { value: s.max, placeholder: tr('upgrades.no_limit'), label: tr('upgrades.max_price'), data: 'aria-describedby="find-max-note"', end: select('find-coin', COINS, s.coin, { label: tr('common.coin') }) })}<span class="no" id="find-max-note" role="status"></span></div><button type="button" class="btn pri" id="find-go" style="justify-content:center;height:36px"></button></div><div class="stack" style="gap:16px"><div id="found"></div><div id="find-worn"></div></div></div>`, { id: 'search' }) + '</div>';
  },
  run(part) {
    const all = queueRows(), s = state.search, keep = change => { Object.assign(s, change); save(); };
    let rows = all;
    const row = (r, i, top) => `<button type="button" class="li two queued" data-i="${i}" aria-pressed="false">${r.icon}<span class="tx"><b>${esc(r.name)}</b><small>${r.check ? '' : `<span class="t2">${esc(r.note)}</span>`}${r.check ? tag('computer', tr('upgrades.check_pob')) : ''}${r.tags}</small></span>${gainCell('CombinedDPS', Math.abs(r.dps) >= .05 ? r.dps : 0, { top, text: `${sgn(r.dps, 1)}%` })}${gainCell('TotalEHP', Math.abs(r.ehp) >= .05 ? r.ehp : 0, { top, text: `${sgn(r.ehp, 1)}%` })}${gainCell('SpiritUnreserved', r.spirit)}<span class="r cost">${r.check ? '' : `<span class="m">${esc(r.cost)}</span>`}</span></button>`;
    const show = view => {
      state.queueView = view; save(); rows = view === 'all' ? all : all.filter(r => r[view] > (view === 'worth' ? 0 : .05)).sort((a, b) => b[view] - a[view]);
      $('#queue-title').textContent = tr(`upgrades.title_${view}`);
      const top = Math.max(1, ...rows.flatMap(r => [Math.abs(r.dps), Math.abs(r.ehp)]));
      $('#queue').innerHTML = rows.length ? `<div class="queued qh"><span></span><span></span><span>DPS</span><span>${tr('common.ehp')}</span><span>Spirit</span><span>${tr('upgrades.cost')}</span></div>${rows.map((r, i) => row(r, i, top)).join('')}` : empty(tr(view === 'all' ? 'upgrades.queue_empty' : 'upgrades.nothing_here'), tr(view === 'worth' ? 'upgrades.need_prices' : 'upgrades.need_items'), button(tr('common.measure_item'), { icon: 'paste', data: 'data-paste' }));
    };
    const first = () => part || !rows.length ? null : Math.max(0, rows.findIndex(r => !r.check)), list = () => onPick('queue', i => openUpgrade(rows[i]), first());
    show(state.queueView || 'all'); list(); onSeg('queue-view', view => { show(view); list(); });
    const forget = () => { FOUND.turn++; Object.assign(FOUND, { error: '', busy: false, old: !!FOUND.answer }); paintFound(); };
    const checkMax = () => { const fine = markNumber($('#find-max')); $('#find-max-note').textContent = fine ? '' : tr('common.only_number'); return fine; };
    $('#find-slot').onclick = e => { const b = e.target.closest('[data-slot]'); if (!b) return; $$('#find-slot button').forEach(x => x.setAttribute('aria-pressed', x === b)); keep({ slot: b.dataset.slot, must: [] }); $('#find-worn').innerHTML = wornHere(); forget(); };
    onSelect('find-coin', COINS, k => { keep({ coin: k }); forget(); });
    onSeg('find-goal', k => { keep({ goal: k }); forget(); });
    $('#find-max').oninput = e => { keep({ max: e.target.value }); checkMax(); forget(); };
    $('#find-worn').innerHTML = wornHere(); checkMax(); paintSet(); if (setItems().length) needMarket().then(paintSet);
    $('#found').onclick = e => { const id = e.target.closest('[data-must]')?.dataset.must; if (!id) return; keep({ must: mustHave(id) ? s.must.filter(x => x !== id) : [...s.must, id] }); FOUND.focus = id; $('#find-go').click(); };
    $('#find-go').onclick = async () => {
      if (!checkMax()) return $('#find-max').focus();
      const max = readNumber(s.max), price = max ? { max_price: max, currency: s.coin } : {}, turn = ++FOUND.turn, got = { answer: null, error: '', busy: false, old: false };
      Object.assign(FOUND, got, { busy: true }); paintFound();
      try { got.answer = await api.tool('find_upgrades', { slot: s.slot, goal: s.goal, max_level: D.char.level, ...price, ...s.must.length ? { stats: s.must.map(text => ({ text })) } : {} }); } catch (err) { got.error = err; }
      if (turn === FOUND.turn) { Object.assign(FOUND, got); paintFound(); if (document.activeElement === document.body) ($(`[data-must="${CSS.escape(FOUND.focus || '')}"]`) || $('#find-go'))?.focus(); FOUND.focus = null; }
    };
    if (part === 'search') { forget(); $('#search').scrollIntoView({ block: 'end' }); $('#find-go').click(); } else paintFound();
  }
};
