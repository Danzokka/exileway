const SEARCH_SLOTS = ['Weapon 1', 'Weapon 2', 'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Amulet', 'Ring 1', 'Ring 2', 'Belt'];
const GOALS = [['balanced', 'Equilíbrio'], ['damage', 'Dano'], ['defence', 'Defesa']];
const COINS = [['chaos', 'Chaos'], ['exalted', 'Exalted'], ['divine', 'Divine'], ['regal', 'Regal'], ['annul', 'Annulment']];
const FOUND = { answer: null, error: '', busy: false, turn: 0 };
const findLabel = () => FOUND.busy ? `${busyMark}<span>Medindo</span>` : `${glyph('search')}<span>Medir os mods</span>`;
const COST_GROUPS = [['Grátis', a => a.cost.kind === 'free'], ['Gemas e pontos', a => a.cost.kind === 'gems' || a.cost.kind === 'points'], ['Comprar', a => a.cost.kind === 'trade' || a.cost.kind === 'currency']];

/* actions and copied items as one kind of row */
function queueRows() {
  const actions = D.actions.map((a, i) => {
    const text = actionText(a), step = pathStep(i), by = k => step ? Math.round(step.now[k] - step.before[k]) : 0;
    return { group: COST_GROUPS.findIndex(([, is]) => is(a)), icon: actionIcon(a), name: text.title, note: text.why, cost: text.cost, dps: by('CombinedDPS'), ehp: by('TotalEHP'), spirit: by('SpiritUnreserved'), effects: text.effects, action: i };
  });
  const items = RATED.items.filter(i => !i.error && (i.delta.CombinedDPS > 1 || i.delta.TotalEHP > 1)).map(i => ({ group: 2, icon: itemPic(i.title, i.base), name: i.title, note: `${slotName(i.slot)}, no lugar de ${i.worn?.title || 'nada'}`, cost: priceOf(i) ? `${fmt(priceOf(i), priceOf(i) % 1 ? 1 : 0)} ex` : 'sem preço', dps: Math.round(i.delta.CombinedDPS), ehp: Math.round(i.delta.TotalEHP), spirit: 0, item: i }));
  return [...actions, ...items.sort((a, b) => b.dps - a.dps)].sort((a, b) => a.group - b.group);
}
function openUpgrade(row) {
  if (row.item) return openItem(row.item);
  openSide('Melhoria', `<div class="it"><div class="pic">${row.icon}</div><div><h2>${esc(row.name)}</h2><p>${esc(row.cost)}</p></div></div><section class="sec"><p>${esc(row.note)}</p></section>
    <section class="sec"><dl>${row.effects.map(([l, v]) => `<div class="prop"><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>${D.actions[row.action].apply ? `<div class="acts">${button('Testar no E se', { icon: 'refresh', data: 'data-try' })}</div>` : ''}</section>`);
  const attempt = $('#side [data-try]');
  if (attempt) attempt.onclick = () => { state.lab = { ...freshLab(), on: [row.action] }; forgetLab(); save(); paintCards(); go('lab'); };
}

function paintFound() {
  const box = $('#found'), go_ = $('#find-go'), f = FOUND.answer; if (!box) return;
  go_.disabled = FOUND.busy; go_.innerHTML = findLabel();
  const top = f?.best_mods[0]?.gain_percent || 1;
  box.innerHTML = FOUND.error ? `<p class="no" role="alert">${esc(FOUND.error)}</p>` : FOUND.busy ? `<div role="status" aria-label="Medindo cada mod no seu personagem">${Array.from({ length: 8 }, (_, i) => `<div class="mrow skel" style="grid-template-columns:18px minmax(0,260px) minmax(0,1fr) 52px"><i></i><i style="width:${88 - i * 7 % 40}%"></i><i></i><i></i></div>`).join('')}</div>`
    : !f ? '<p class="d">Escolha um espaço: o app mede quanto cada mod rende em você e monta uma busca só.</p>'
    : `${f.best_mods.slice(0, 8).map(m => { const line = modLine(m); return `<div class="mrow" style="grid-template-columns:18px minmax(0,260px) minmax(0,1fr) 52px" data-tip="${esc(tip(line, `valor típico do mod num item liso`))}">${modGlyph(line)}<span class="t2 Mexplicit">${esc(line)}</span>${meter(m.gain_percent / top)}<b class="ok">${sgn(m.gain_percent, 1)}%</b></div>`; }).join('')}<div class="acts" style="margin-top:10px">${outLink(f.link, 'Abrir a busca no trade', 'pri')}<span class="m">No site, clique em Sum para ordenar pelo que mais rende.</span></div>`;
}

PAGES.upgrades = {
  title: 'Fila de upgrades', need: rateItems,
  top: () => `<span class="sp"></span>${button('Medir um item', { icon: 'plus', data: 'data-go="compare/paste"' })}`,
  html() {
    const end = D.path.at(-1) || D.base, base = D.base, rows = queueRows(), s = state.search;
    return stats([
      { label: 'Hoje', value: fmt(base.CombinedDPS), note: 'de DPS', icon: 'k_dps', color: 'plain' }, { label: 'Com os ajustes', value: fmt(end.CombinedDPS), note: signed(pct(end.CombinedDPS, base.CombinedDPS), 1, '%'), icon: 'k_dps', color: 'ac' },
      { label: 'Vida efetiva', value: fmt(end.TotalEHP), note: signed(pct(end.TotalEHP, base.TotalEHP), 1, '%'), icon: 'k_ehp', color: 'plain' }, { label: 'Spirit livre', value: sgn(end.SpiritUnreserved) || '0', note: signed(end.SpiritUnreserved - base.SpiritUnreserved), icon: 'k_spirit', color: 'spirit', tone: end.SpiritUnreserved < 0 ? 'no' : '' }])
      + `<section class="pan" id="queue">${rows.length ? COST_GROUPS.map(([title], g) => { const mine = rows.filter(r => r.group === g); return mine.length ? `<div class="grp">${title}<span class="d">${mine.length}</span></div>${mine.map(r => `<button type="button" class="li two queued" data-i="${rows.indexOf(r)}" aria-pressed="false">${r.icon}<span class="t2"><span class="b">${esc(r.name)}</span><span class="m">${esc(r.note)}</span></span><span class="r">${r.dps ? `${signed(r.dps)} <span class="d">DPS</span>` : r.spirit ? `${signed(r.spirit)} <span class="d">Spirit</span>` : ''}</span><span class="r">${r.ehp ? `${signed(r.ehp)} <span class="d">vida ef.</span>` : ''}</span><span class="r ${r.group ? '' : 'd'}">${esc(r.cost)}</span></button>`).join('')}` : ''; }).join('') : empty('Fila vazia', 'Copie um item no jogo ou cole aqui para medir.')}</section>`
      + panel('O que procurar no trade', `<div class="row" style="grid-template-columns:260px minmax(0,1fr);gap:24px"><div class="stack" style="gap:14px"><div class="field"><span class="m">Espaço</span>${select('find-slot', SEARCH_SLOTS.map(k => [k, slotName(k)]), s.slot, { label: 'Espaço', full: true })}</div><div class="field"><span class="m">O que pesa mais</span>${seg('find-goal', GOALS, s.goal)}</div>
        <div class="field"><span class="m">Preço máximo</span><div style="display:grid;grid-template-columns:1fr 1.2fr;gap:8px"><input class="inp" id="find-max" inputmode="decimal" aria-describedby="find-max-note" placeholder="sem limite" aria-label="Preço máximo" value="${esc(s.max)}">${select('find-coin', COINS, s.coin, { label: 'Moeda', full: true })}</div><span class="no" id="find-max-note" role="status"></span></div><button type="button" class="btn pri" id="find-go" style="justify-content:center"></button></div><div id="found"></div></div>`, { fill: true, id: 'search' });
  },
  run(part) {
    const rows = queueRows(), s = state.search, keep = change => { Object.assign(s, change); save(); };
    onPick('queue', i => openUpgrade(rows[i]), part || !rows.length ? null : 0);
    const forget = () => { FOUND.turn++; Object.assign(FOUND, { answer: null, error: '', busy: false }); paintFound(); };
    const checkMax = () => { const fine = markNumber($('#find-max')); $('#find-max-note').textContent = fine ? '' : 'Escreva só o número, como 35 ou 1.000.'; return fine; };
    onSelect('find-slot', SEARCH_SLOTS.map(k => [k, slotName(k)]), k => { keep({ slot: k }); forget(); }); onSelect('find-coin', COINS, k => { keep({ coin: k }); forget(); });
    onSeg('find-goal', k => { keep({ goal: k }); forget(); });
    $('#find-max').oninput = e => { keep({ max: e.target.value }); checkMax(); forget(); };
    checkMax();
    $('#find-go').onclick = async () => {
      if (!checkMax()) return $('#find-max').focus();
      const max = readNumber(s.max), price = max ? { max_price: max, currency: s.coin } : {}, turn = ++FOUND.turn, got = { answer: null, error: '', busy: false };
      Object.assign(FOUND, got, { busy: true }); paintFound();
      try { got.answer = await api.tool('find_upgrades', { slot: s.slot, goal: s.goal, max_level: D.char.level, ...price }); } catch (err) { got.error = errorText(err); }
      if (turn === FOUND.turn) { Object.assign(FOUND, got); paintFound(); }
    };
    if (part === 'search') { forget(); $('#search').scrollIntoView({ block: 'end' }); $('#find-go').click(); } else paintFound();
  }
};
