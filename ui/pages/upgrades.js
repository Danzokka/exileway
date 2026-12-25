const SEARCH_SLOTS = ['Weapon 1', 'Weapon 2', 'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Amulet', 'Ring 1', 'Ring 2', 'Belt'];
const GOALS = [['balanced', 'Equilíbrio'], ['damage', 'Dano'], ['defence', 'Defesa']];
const COINS = [['exalted', 'Exalted'], ['divine', 'Divine'], ['chaos', 'Chaos'], ['regal', 'Regal'], ['annul', 'Annulment']].map(([id, name]) => [id, name, { icon: coinPic(id) }]);
const QUEUE_TITLES = { all: 'Dano e defesa somados', dps: 'O que mais dá dano', ehp: 'O que mais dá defesa' };
const GOAL_NOTES = { balanced: 'dano e vida efetiva, com o mesmo peso', damage: 'só o dano', defence: 'só a vida efetiva' };
const FOUND = { answer: null, error: '', busy: false, old: false, turn: 0 };
const findLabel = () => FOUND.busy ? `${busyMark}<span>Medindo</span>` : `${glyph(FOUND.answer ? 'refresh' : 'search')}<span>${FOUND.answer ? 'Medir de novo' : 'Medir os mods'}</span>`;
const QUEUE_VIEWS = [['all', 'Tudo'], ['dps', 'Dano'], ['ehp', 'Defesa']];

/* actions and copied items as one kind of row; gains are in percent of the character */
function queueRows() {
  const part = (by, stat) => D.base[stat] ? by / D.base[stat] * 100 : 0;
  const actions = D.actions.map((a, i) => {
    const text = actionText(a), step = pathStep(i), by = k => step ? step.now[k] - step.before[k] : 0;
    return { icon: actionIcon(a), name: text.title, note: text.why, cost: text.cost, free: a.cost.kind === 'free', check: isCheck(a), tags: a.missing ? reqTags(step?.now) || lackTags(a.missing) : '', dps: part(by('CombinedDPS'), 'CombinedDPS'), ehp: part(by('TotalEHP'), 'TotalEHP'), spirit: Math.round(by('SpiritUnreserved')), effects: text.effects, action: i };
  });
  const items = RATED.items.filter(i => !i.error && (i.delta.CombinedDPS > 1 || i.delta.TotalEHP > 1)).map(i => {
    const dps = part(i.delta.CombinedDPS, 'CombinedDPS'), ehp = part(i.delta.TotalEHP, 'TotalEHP'), trade = dps > .5 && ehp < -.5 ? tag('swap', 'troca defesa por dano') : ehp > .5 && dps < -.5 ? tag('swap', 'troca dano por defesa') : '';
    return { icon: itemPic(i.title, i.base), name: i.title, note: `${slotName(i.slot)}, no lugar de ${i.worn?.title || 'nada'}`, cost: priceOf(i) ? `${fmt(priceOf(i), priceOf(i) % 1 ? 1 : 0)} ex` : 'sem preço', tags: lackTags(i.missing) + trade, dps, ehp, spirit: 0, item: i };
  });
  const worth = r => r.dps + r.ehp + (r.spirit ? .1 : 0);
  return [...actions, ...items].sort((a, b) => !!b.check - !!a.check || worth(b) - worth(a));
}
function openUpgrade(row) {
  if (row.item) return openItem(row.item);
  openSide(row.check ? 'Conferir' : 'Melhoria', `<div class="it"><div class="pic">${row.icon}</div><div><h2>${esc(row.name)}</h2><p>${row.check ? 'no Path of Building' : esc(row.cost)}</p></div></div><section class="sec"><p>${esc(row.note)}</p>${row.tags ? `<div class="acts" style="gap:4px">${row.tags}</div>` : ''}</section>
    <section class="sec"><h3>${row.check ? 'O que muda na conta' : 'O que muda'}</h3><dl>${row.effects.map(([l, v]) => `<div class="prop"><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${D.actions[row.action].apply ? `<div class="acts">${button('Testar no E se', { icon: 'swap', data: 'data-try' })}</div>` : ''}</section>`);
  const attempt = $('#side [data-try]');
  if (attempt) attempt.onclick = () => { startLab({}, () => switchAction(row.action, true)); };
}

function paintFound() {
  const box = $('#found'), go_ = $('#find-go'), f = FOUND.answer; if (!box) return;
  go_.disabled = FOUND.busy; go_.innerHTML = findLabel(); go_.classList.toggle('pri', !f || FOUND.old); box.classList.toggle('stale', !!FOUND.old && !FOUND.busy);
  const columns_ = 'grid-template-columns:18px minmax(0,1fr) 120px 56px';
  box.innerHTML = FOUND.error ? `<p class="no" role="alert">${esc(FOUND.error)}</p>` : FOUND.busy ? `<div role="status" aria-label="Medindo cada mod no seu personagem">${Array.from({ length: 8 }, (_, i) => `<div class="mrow skel" style="${columns_}"><i></i><i style="width:${88 - i * 7 % 40}%"></i><i></i><i></i></div>`).join('')}</div>`
    : !f ? '<p class="m">Escolha um espaço. O app mede quanto cada mod rende no seu personagem e monta uma busca só.</p>'
    : `<p class="m" style="margin-bottom:6px">Ganho sobre uma peça lisa, sem os mods da atual, contando ${GOAL_NOTES[state.search.goal]}.</p>${ranks(f.best_mods.slice(0, 8).map(m => { const line = modLine(m); return { icon: modGlyph(line), label: `<span class="Mexplicit">${esc(line)}</span>`, value: m.gain_percent, text: `${sgn(m.gain_percent, 1)}%`, tone: 'ok' }; }))}<div class="acts" style="margin-top:12px">${outLink(f.link, 'Abrir a busca no trade', 'pri')}<span class="m">No site, ordene pela coluna Sum: o que mais rende em você fica no topo.</span></div>`;
}

PAGES.upgrades = {
  title: 'Fila de upgrades', need: rateItems,
  top: () => `<span class="sp"></span>${button('Medir um item', { icon: 'paste', data: 'data-paste' })}`,
  html() {
    const s = state.search;
    return '<div class="row upg"><div class="stack">' + panel('<span id="queue-title"></span>', '<div id="queue"></div>', { flush: true, icon: 'k_up', color: 'ok', action: seg('queue-view', QUEUE_VIEWS, state.queueView || 'all') })
      + panel('Mods que mais rendem em você', ranks([...D.mods].sort((a, b) => b.dps - a.dps).map(m => ({ icon: modGlyph(m.mod), label: `<span class="Mexplicit">${esc(m.mod)}</span>`, value: Math.max(0, pct(m.dps, D.base.CombinedDPS)), text: `${sgn(pct(m.dps, D.base.CombinedDPS), 1)}%` }))), { id: 'best-mods' }) + '</div>'
      + panel('O que procurar no trade', `<div class="row find" style="grid-template-columns:360px minmax(0,1fr);gap:20px 28px"><div class="stack" style="gap:16px"><div class="slots" id="find-slot" role="group" aria-label="Espaço">${SEARCH_SLOTS.map(k => `<button type="button" data-slot="${k}" aria-pressed="${k === s.slot}">${itemPic(D.gear[k]?.name, D.gear[k]?.base)}<span>${slotName(k).replace(' principal', '')}</span></button>`).join('')}</div><div class="field"><span class="m">O que pesa mais</span>${seg('find-goal', GOALS, s.goal)}</div>
        <div class="field"><span class="m">Preço máximo</span>${amount('find-max', { value: s.max, placeholder: 'sem limite', label: 'Preço máximo', data: 'aria-describedby="find-max-note"', end: select('find-coin', COINS, s.coin, { label: 'Moeda' }) })}<span class="no" id="find-max-note" role="status"></span></div><button type="button" class="btn pri" id="find-go" style="justify-content:center;height:36px"></button></div><div id="found"></div></div>`, { id: 'search' }) + '</div>';
  },
  run(part) {
    const all = queueRows(), s = state.search, keep = change => { Object.assign(s, change); save(); };
    let rows = all;
    const row = (r, i, top) => `<button type="button" class="li two queued" data-i="${i}" aria-pressed="false">${r.icon}<span class="tx"><b>${esc(r.name)}</b><small>${r.check ? '' : `<span class="t2">${esc(r.note)}</span>`}${r.check ? tag('computer', 'conferir no Path of Building') : ''}${r.tags}</small></span>${gainCell('CombinedDPS', Math.abs(r.dps) >= .05 ? r.dps : 0, { top, text: `${sgn(r.dps, 1)}%` })}${gainCell('TotalEHP', Math.abs(r.ehp) >= .05 ? r.ehp : 0, { top, text: `${sgn(r.ehp, 1)}%` })}${gainCell('SpiritUnreserved', r.spirit)}<span class="r cost">${r.check ? '' : `<span class="m">${esc(r.cost)}</span>`}</span></button>`;
    const show = view => {
      state.queueView = view; save(); rows = view === 'all' ? all : all.filter(r => r[view] > .05).sort((a, b) => b[view] - a[view]);
      $('#queue-title').textContent = QUEUE_TITLES[view];
      const top = Math.max(1, ...rows.flatMap(r => [Math.abs(r.dps), Math.abs(r.ehp)]));
      $('#queue').innerHTML = rows.length ? `<div class="queued qh"><span></span><span></span><span>DPS</span><span>Vida efetiva</span><span>Spirit</span><span>Custo</span></div>${rows.map((r, i) => row(r, i, top)).join('')}` : empty(view === 'all' ? 'Fila vazia' : 'Nada aqui', 'Copie um item no jogo ou cole aqui para medir.', button('Medir um item', { icon: 'paste', data: 'data-paste' }));
    };
    const first = () => part || !rows.length ? null : Math.max(0, rows.findIndex(r => !r.check)), list = () => onPick('queue', i => openUpgrade(rows[i]), first());
    show(state.queueView || 'all'); list(); onSeg('queue-view', view => { show(view); list(); });
    const forget = () => { FOUND.turn++; Object.assign(FOUND, { error: '', busy: false, old: !!FOUND.answer }); paintFound(); };
    const checkMax = () => { const fine = markNumber($('#find-max')); $('#find-max-note').textContent = fine ? '' : 'Escreva só o número, como 35 ou 1.000.'; return fine; };
    $('#find-slot').onclick = e => { const b = e.target.closest('[data-slot]'); if (!b) return; $$('#find-slot button').forEach(x => x.setAttribute('aria-pressed', x === b)); keep({ slot: b.dataset.slot }); forget(); };
    onSelect('find-coin', COINS, k => { keep({ coin: k }); forget(); });
    onSeg('find-goal', k => { keep({ goal: k }); forget(); });
    $('#find-max').oninput = e => { keep({ max: e.target.value }); checkMax(); forget(); };
    checkMax();
    $('#find-go').onclick = async () => {
      if (!checkMax()) return $('#find-max').focus();
      const max = readNumber(s.max), price = max ? { max_price: max, currency: s.coin } : {}, turn = ++FOUND.turn, got = { answer: null, error: '', busy: false, old: false };
      Object.assign(FOUND, got, { busy: true }); paintFound();
      try { got.answer = await api.tool('find_upgrades', { slot: s.slot, goal: s.goal, max_level: D.char.level, ...price }); } catch (err) { got.error = errorText(err); }
      if (turn === FOUND.turn) { Object.assign(FOUND, got); paintFound(); if (document.activeElement === document.body) $('#find-go')?.focus(); }
    };
    if (part === 'search') { forget(); $('#search').scrollIntoView({ block: 'end' }); $('#find-go').click(); } else paintFound();
  }
};
