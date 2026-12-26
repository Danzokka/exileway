const LAB_ROWS = () => [['TotalEHP', tr('common.ehp'), 'k_ehp', 'plain'], ['Life', tr('common.life'), 'k_life', 'life'], ['EnergyShield', tr('common.es'), 'k_es', 'es'], ['SpiritUnreserved', tr('effects.SpiritUnreserved'), 'k_spirit', 'spirit', ''], ...ELEMENTS().map(([k, l, c]) => [`${k}Resist`, l, `m_${c}`, c, '%'])];
const LAB = { result: null, seq: 0, timer: 0, piece: null };
/* os testes medidos desde que o app abriu, do mais novo para o mais velho, só do personagem em uso */
const TRIED = { of: '', list: [] }, TRIED_MAX = 20;
const triedTests = () => { if (TRIED.of !== labKey()) Object.assign(TRIED, { of: labKey(), list: [] }); return TRIED.list; };
const scenarioKey = () => JSON.stringify([labChanges(), state.lab.slot]);
/* a mesma mudança medida de novo atualiza a linha que já existe */
function keepTest(now) {
  const list = triedTests(), key = scenarioKey(), was = list.find(t => t.key === key), test = { key, lab: structuredClone(state.lab), dps: now.CombinedDPS, ehp: now.TotalEHP };
  if (was) Object.assign(was, test); else { list.unshift(test); list.length = Math.min(list.length, TRIED_MAX); }
}
/* o nome de um item copiado é a linha depois da raridade */
const pastedName = text => { const lines = text.split('\n').map(l => l.trim()).filter(Boolean); return lines[lines.findIndex(l => /^Rarity:/.test(l)) + 1] || ''; };
function testName(l) {
  return [...l.on.map(i => D.actions[i] && actionText(D.actions[i]).title), ...Object.entries(l.swaps).map(([from, to]) => tr('lab.swapped_for', { from, to })), l.item.trim() && `${slotName(l.slot)}: ${pastedName(l.item)}`, ...modLines(l.mods),
    l.gem !== mainGem().level && tr('lab.gem_at', { name: mainGem().name, level: l.gem }), l.level !== D.char.level && tr('lab.character_at', { level: l.level })].filter(Boolean);
}
function testsHtml() {
  const list = triedTests(), here = scenarioKey(), by = (t, k, stat) => gainText(pct(t[k], D.base[stat]));
  return list.length ? `<h3>${tr('lab.tests')}</h3>${list.map((t, i) => { const [first, ...more] = testName(t.lab); return `<button type="button" class="tried" data-test="${i}"${t.key === here ? ' aria-current="true"' : ''}><span><b class="b">${esc(first)}</b>${more.map(m => `<small>${esc(m)}</small>`).join('')}${t.key === here ? `<small class="ac">${tr('lab.on_screen')}</small>` : ''}</span><span class="r"><small>DPS</small> ${by(t, 'dps', 'CombinedDPS')}<br><small>${tr('common.ehp')}</small> ${by(t, 'ehp', 'TotalEHP')}</span></button>`; }).join('')}` : '';
}
/* drops the measure on screen and the one on its way */
function forgetLab() { clearTimeout(LAB.timer); LAB.seq++; LAB.result = null; }
FORGET.push(() => { forgetLab(); LAB.piece = null; });
const freshLab = () => ({ on: [], mods: '', slot: Object.keys(D.gear)[0] || 'Weapon 1', item: '', swaps: {}, gem: mainGem().level, level: D.char.level });
/* a ready made gem swap lives with the other swaps, so a socket never holds two answers */
const actionOn = i => { const l = state.lab, swap = D.actions[i].apply?.swap; return swap ? l.swaps[swap[0]] === swap[1] : l.on.includes(i); };
const withoutSwap = from => { state.lab.swaps = Object.fromEntries(Object.entries(state.lab.swaps).filter(([k]) => k !== from)); };
/* a support fits in one socket only */
const putSwap = (from, to) => { state.lab.swaps = { ...Object.fromEntries(Object.entries(state.lab.swaps).filter(([, v]) => v !== to)), [from]: to }; };
function switchAction(i, on) {
  const l = state.lab, swap = D.actions[i].apply?.swap;
  if (!swap) l.on = on ? [...l.on, i].sort((a, z) => a - z) : l.on.filter(x => x !== i);
  else if (on) putSwap(...swap); else withoutSwap(swap[0]);
}
function labChanges() {
  const l = state.lab, out = l.on.map(i => D.actions[i]?.apply).filter(Boolean);
  if (l.mods.trim()) out.push({ mods: l.mods.trim() });
  if (l.item.trim()) out.push({ items: { [l.slot]: l.item.trim() } });
  Object.entries(l.swaps).forEach(swap => out.push({ swap }));
  if (l.gem !== mainGem().level) out.push({ gemLevel: l.gem });
  if (l.level !== D.char.level) out.push({ level: l.level });
  return out;
}

function labResult(now, { busy, error } = {}) {
  const base = D.base, r = now || base, rows = LAB_ROWS().map(row => [...row.slice(0, 4), row[4], Math.round(r[row[0]] - base[row[0]])]).filter(row => row[5]);
  const ignored = (r.skipped || []).filter(line => !D.gear[state.lab.slot]?.text?.includes(line)), was = Object.fromEntries(alerts(base).map(a => [a.short, a.by])), all = alerts(r), fresh = all.filter(a => !(a.by <= was[a.short])), old = all.filter(a => a.by <= was[a.short]);
  const warnings = [r.misfits && tag('warn', tr('lab.misfit', { slots: LIST.format(r.misfits.map(slotName)) }), 'wa'), r.unread && tag('warn', tr('lab.unread', { mods: esc(LIST.format(r.unread.map(quoted))) }), 'wa'), ignored.length && tag('warn', tr('lab.ignored', { mods: esc(LIST.format(ignored.map(quoted))) }), 'wa'), alertTags(fresh)].filter(Boolean).join('');
  return (rows.length ? rows.map(([k, l, icon, c, unit, by]) => `<div class="ba">${tinted(icon, c)}<span class="t2">${l}</span><span class="v"><span class="d">${fmt(base[k])}${unit || ''} →</span> <b class="b">${fmt(r[k])}${unit || ''}</b></span><span>${unit == null ? signed(pct(r[k], base[k]), 1, '%') : signed(by)}</span></div>`).join('') : `<p class="m">${tr(labChanges().length ? 'lab.no_change' : 'lab.nothing_on')}</p>`)
    + `<div class="note" role="status">${error ? tag('warn', esc(error), 'no') : busy ? `<span class="m" style="display:flex;gap:8px;align-items:center">${busyMark}${tr('lab.calculating')}</span>` : warnings || (old.length ? '' : tag('k_check', tr('lab.all_fine'), 'ok'))}${old.length ? `<small class="m">${tr('lab.already')}</small>${old.map(a => tag(a.icon, a.text)).join('')}` : ''}</div>`;
}

const bareLine = line => line.replace(/\{[^}]*\}/g, '').replace(/ \((fractured|desecrated|crafted|implicit|rune|enchant)\)$/, '').replace(/(\d)\(-?[\d.]+--?[\d.]+\)/g, '$1').trim();
/* starts a scenario over; what was there comes back with one click */
function startLab(fresh, action, text = tr('lab.new_scenario')) {
  const was = state.lab, of = labKey(), had = labChanges().length; state.lab = { ...freshLab(), ...fresh }; action?.(); LAB.piece = null; forgetLab(); save(); paintCards(); go('lab');
  if (had) say({ icon: glyph('refresh'), text, value: tr('common.undo'), run: () => { if (of !== labKey()) return complain(tr('lab.other_character')); state.lab = was; LAB.piece = null; forgetLab(); save(); paintCards(); go('lab'); } });
}
const itemLines = () => state.lab.item.split('\n');
const labSlots = () => Object.keys(D.gear).map(s => [s, slotName(s), { icon: itemPic(D.gear[s].name, D.gear[s].base), note: esc(D.gear[s].name) }]);
/* o que o assistente recebe quando a pessoa pede uma peça; os valores vão como número puro para a busca */
function pieceQuestion(slot, worn, { min, max, coin }) {
  const from = readNumber(min), to = readNumber(max), name = COINS.find(c => c[0] === coin)[1];
  const find = from && to ? 'lab.ask_between' : to ? 'lab.ask_up_to' : from ? 'lab.ask_from' : 'lab.ask_any';
  const limits = [from && `min_price ${from}`, to && `max_price ${to}`, (from || to) && `currency ${coin}`].filter(Boolean).join(', ');
  return {
    text: `${tr(find, { slot: slotName(slot), from, to, coin: name })} ${tr('lab.ask_order')}`,
    body: `the ${slot} slot, now with "${worn}"${limits ? `; search with ${limits}` : ''}`
  };
}
const budgetProblem = ({ min, max }) => { const from = readNumber(min), to = readNumber(max); return Number.isNaN(from + to) ? tr('common.only_number') : to && from > to ? tr('lab.min_over_max') : ''; };
const budgetHtml = () => { const b = state.budget; return `<div class="field budget"><span class="m">${tr('lab.ask_note')}</span><div class="acts">${amount('ask-min', { value: b.min, placeholder: tr('lab.min'), label: tr('lab.min_price'), data: 'aria-describedby="ask-note"' })}<span class="m">${tr('lab.range_to')}</span>${amount('ask-max', { value: b.max, placeholder: tr('lab.max'), label: tr('lab.max_price'), data: 'aria-describedby="ask-note"' })}${select('ask-coin', COINS, b.coin, { label: tr('common.coin') })}</div><span class="no" id="ask-note" role="status"></span><div class="acts">${button(tr('lab.ask_go'), { icon: 'spark', data: 'id="ask-piece"' })}</div></div>`; };
async function askPiece() {
  const { slot } = state.lab, worn = D.gear[slot], problem = budgetProblem(state.budget);
  if (problem) return $(Number.isNaN(readNumber(state.budget.min)) ? '#ask-min' : '#ask-max').focus();
  const { text, body } = pieceQuestion(slot, worn.name, state.budget);
  await openChat(); if (!CHAT.agents.length) return;
  putAsk(draftOf(text, [{ kind: 'gear', label: slotName(slot), icon: itemPic(worn.name, worn.base), body }], screenContext()));
}
/* the piece being tried: what the engine read of its text, or the field to paste one */
function pieceHtml() {
  const l = state.lab, piece = LAB.piece, worn = D.gear[l.slot];
  if (!l.item.trim() || !piece) return `<div class="field" style="margin-top:10px">${area('lab-item', { value: l.item, placeholder: tr('lab.paste_hint'), label: tr('lab.item_text') })}</div>
      <div class="acts" style="margin-top:10px">${worn?.text ? button(tr('lab.edit_worn'), { icon: 'edit', data: 'id="lab-worn"' }) : ''}${RATED.items.some(i => !i.error) ? button(tr('lab.use_copied'), { icon: 'paste', kind: 'gh', data: 'id="lab-copied" aria-haspopup="listbox"' }) : ''}</div>${worn && SEARCH_SLOTS.includes(l.slot) ? budgetHtml() : ''}`;
  const removable = new Set(itemLines().map(bareLine)), skipped = LAB.result?.skipped || [];
  return `<div class="labi"><div class="pic">${itemPic(piece.title, piece.base)}</div><div><b class="b ${RARITIES[piece.rarity] || ''}">${esc(piece.title)}</b><p class="m">${piece.detail.quality ? tr('lab.with_quality', { base: esc(piece.base), quality: esc(piece.detail.quality) }) : esc(piece.base)}</p>${affixMarks({ rarity: RARITIES[piece.rarity], detail: piece.detail })}</div></div>
    <div style="margin-top:8px">${piece.detail.mods.map(m => `<div class="lm2${skipped.includes(m.line) ? ' bad' : ''}">${modGlyph(m.line)}<p class="M${esc(m.origin || 'explicit')}">${esc(m.line)}${skipped.includes(m.line) ? `<small>${tr('lab.not_counted')}</small>` : ''}</p>${tierTag(m) || '<span></span>'}${removable.has(m.line) ? button('', { icon: 'x', kind: 'gh', name: tr('lab.drop', { name: esc(m.line) }), data: `data-cut="${esc(m.line)}"` }) : '<span></span>'}</div>`).join('')}</div>
    <div class="acts" style="margin-top:8px;flex-wrap:nowrap"><input class="inp" id="lab-add" placeholder="${tr('lab.put_hint')}" aria-label="${tr('lab.put_label')}">${button(tr('lab.put'), { data: 'id="lab-put"' })}${button(tr('lab.drop_piece'), { kind: 'gh', data: 'id="lab-out-item"' })}</div>`;
}
function modsHtml() {
  const on = modLines(state.lab.mods), known = [...D.mods].sort((a, b) => b.dps - a.dps), bad = (LAB.result?.unread || []), own = on.filter(m => !known.some(k => k.mod === m));
  const row = (m, gain, checked) => `<div class="lm2${bad.includes(m) ? ' bad' : ''}">${modGlyph(m)}<p class="Mexplicit">${esc(m)}${bad.includes(m) ? `<small>${tr('lab.not_understood')}</small>` : ''}</p>${gain == null ? '<span></span>' : `<b class="b ${gain > 0 ? 'ok' : 'd'}">${sgn(gain, 1)}%</b>`}${button('', { icon: checked ? 'check' : 'plus', kind: checked ? 'pri' : '', name: tr(checked ? 'lab.drop' : 'lab.add_named', { name: esc(m) }), data: `data-mod="${esc(m)}"` })}</div>`;
  return own.map(m => row(m, null, true)).join('') + known.map(({ mod, dps }) => row(mod, pct(dps, D.base.CombinedDPS), on.includes(mod))).join('');
}
const labSockets = () => `<div class="scks">${mainGroup().gems.slice(1).map(g => { const to = state.lab.swaps[g.name], by = supportWorth(g.name); return `<button type="button" class="sck${to ? ' new' : ''}" data-from="${esc(g.name)}" aria-haspopup="listbox" aria-expanded="false" aria-label="${tr('lab.swap_named', { name: esc(g.name) })}">${to ? `<span class="gm">${gemPic(to)}</span>` : gemRing(g)}<span>${esc(to || g.name)}</span>${to ? `<b class="ac">${tr('lab.swapped')}</b>` : `<b class="${by ? 'm' : 'd'}">${by ? sgn(by) : tr('lab.no_dps')}</b>`}</button>`; }).join('')}</div>`;
function gemColumns() {
  const need = new Map(D.attributes.mainGem?.map(g => [g.level, g.char])), top = D.gemLevels.at(-1).dps || 1;
  return `<div class="cols">${D.gemLevels.map(g => `<span class="${g.level === state.lab.gem ? 'on' : ''}" style="--f:${g.dps / top}"><b>${need.get(g.level) > state.lab.level ? glyph('lock').replace('class="g"', 'class="g" style="width:12px;height:12px;margin:0 auto 2px;color:var(--wa)"') : ''}</b><i></i>${g.level}</span>`).join('')}</div>`;
}
const gemNote = () => { const need = D.attributes.mainGem?.find(g => g.level === state.lab.gem)?.char; return need > state.lab.level ? `<span class="wa">${tr('lab.needs_level', { level: need })}</span>` : ''; };

/* what each support gives in this socket, with everything else that is on */
async function pickSupport(owner) {
  const from = owner.dataset.from, l = state.lab, held = new Set([...mainGroup().gems.map(g => g.name), ...Object.values(l.swaps)]); held.delete(l.swaps[from]);
  const names = [...new Set([...D.swaps.map(s => s.to), ...D.supports.map(s => s.name)])].filter(n => !held.has(n)), others = labChanges().filter(c => c.swap?.[0] !== from);
  const keep = [from, from, { icon: gemPic(from), note: tr('lab.in_game') }], found = new Map(), paint = done => [keep, ...names.map(n => ({ n, now: found.get(n) })).sort((a, b) => !!D.caveats[a.n] - !!D.caveats[b.n] || (b.now?.CombinedDPS || 0) - (a.now?.CombinedDPS || 0)).map(({ n, now }) => [n, n, { icon: gemPic(n), group: tr(D.caveats[n] ? 'lab.conditional' : 'lab.always'), end: now ? D.caveats[n] ? `<span class="m">${sgn(pct(now.CombinedDPS, now.was), 1) || 0}%</span>` : gainText(pct(now.CombinedDPS, now.was)) : done ? '' : busyMark, note: now ? reqText(now) : '' }])];
  const refresh = openMenu(owner, paint(), { value: l.swaps[from] || from, width: 320, head: `<p class="m" style="padding:8px 10px 4px">${tr('lab.in_place_of', { name: esc(from) })}</p>`, pick: to => { if (to === from) withoutSwap(from); else putSwap(from, to); paintLab.sockets(); paintLab.measure(); $(`[data-from="${CSS.escape(from)}"]`)?.focus(); } });
  try {
    const [was] = await api.calc([scenarioJob(others, 'now')]), order = [...names].sort((a, b) => !!D.caveats[a] - !!D.caveats[b]);
    for (let i = 0; i < order.length; i += 5) {
      if (owner.getAttribute('aria-expanded') !== 'true') return;
      const batch = order.slice(i, i + 5), now = await api.calc(batch.map(n => scenarioJob([...others, { swap: [from, n] }], n)));
      batch.forEach((n, j) => found.set(n, now[j]?.error ? null : { ...now[j], was: was.CombinedDPS })); refresh(paint(i + 5 >= order.length));
    }
  } catch (e) { complain(e); refresh(paint(true)); }
}
const reqText = now => ATTR().filter(([k]) => now[k] < now[`Req${k}`]).map(([k]) => tr('app.lacks', { amount: now[`Req${k}`] - now[k], attribute: ATTRIBUTE_NAMES()[k] })).join(', ');
const paintLab = { sockets() { $('#lab-sockets').innerHTML = labSockets(); }, measure() {} };

PAGES.lab = {
  need: rateItems,
  top: () => `<span class="m t2">${tr('lab.top_note')}</span><span class="sp"></span>${button(tr('lab.undo_all'), { icon: 'refresh', kind: 'gh', data: 'id="lab-reset"' })}`,
  html() {
    const l = state.lab, gem = mainGem(), acts = D.actions.map((a, i) => [a, i]).filter(([a]) => a.apply);
    return `<div class="row labg"><div class="stack">
        ${acts.length ? panel(tr('lab.ready'), `<div id="lab-acts">${acts.map(([a, i]) => { const t = actionText(a), step = pathStep(i); return `<button type="button" class="li" role="switch" aria-checked="${actionOn(i)}" data-a="${i}" data-tip="${esc(t.why)}">${actionIcon(a)}<span class="tx"><b>${esc(t.title)}</b><small>${isCheck(a) ? tag('computer', tr('lab.check_pob')) : `<span class="m">${esc(t.cost)}</span>`}${lackTags(a.missing)}</small></span>${step ? stepGain(step.now, step.before) : '<span></span>'}<span class="swt"><i></i></span></button>`; }).join('')}</div>`, { flush: true, icon: 'k_up', color: 'ok' }) : ''}
        ${mainGroup().gems.length > 1 ? panel(tr('lab.supports_of', { name: esc(gem.name) }), '<div id="lab-sockets"></div>', { icon: gemPic(gem.name), action: `<span class="m" style="padding-right:6px">${tr('lab.click_to_swap')}</span>` }) : ''}
        ${panel(tr('lab.levels'), `<div class="form" style="grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)"><div class="field"><span class="m"><span>${esc(gem.name)} <span id="lab-gem-note"></span></span><b class="b" id="lab-gem-n">${l.gem}</b></span>${slider('lab-gem', { min: D.gemLevels[0].level, max: D.gemLevels.at(-1).level, value: l.gem, label: tr('lab.level_of', { name: esc(gem.name) }), body: gemColumns() })}</div><div class="field"><span class="m">${tr('nav.character')}<b class="b" id="lab-level-n">${l.level}</b></span>${slider('lab-level', { min: D.levels[0].level, max: 100, value: l.level, label: tr('lab.character_level') })}</div></div>`, { icon: 'k_up' })}</div>
      <div class="stack">${panel(tr('lab.swap_piece'), `${select('lab-slot', labSlots(), l.slot, { label: tr('lab.item_slot'), full: true })}<div id="lab-piece"></div>`, { icon: 'm_arm' })}
        ${panel(tr('lab.add_mods'), `<p class="m">${tr('lab.add_mods_note')}</p><div class="acts" style="margin:10px 0 6px;flex-wrap:nowrap"><input class="inp" id="lab-mods" placeholder="30% increased Attack Speed" aria-label="${tr('lab.mod_to_add')}">${button(tr('lab.add'), { data: 'id="lab-mods-add"' })}</div><div id="lab-best"></div>`, { icon: 'm_attr' })}</div>
      <section class="pan out" id="lab-side"><header><h2>${tr('lab.result')}</h2></header><div class="in"><b class="bign" id="lab-0"></b><p class="was" id="lab-by"></p><div id="lab-out" style="margin-top:10px"></div><div id="lab-tests"></div></div></section></div>`;
  },
  run() {
    const l = state.lab; let shown = D.base.CombinedDPS;
    const paint = (now, status = {}) => {
      if (!$('#lab-out')) return;
      const dps = (now || D.base).CombinedDPS, from = shown; shown = dps;
      $('#lab-out').innerHTML = labResult(now, status); roll(from, dps, v => { const box = $('#lab-0'); if (box) box.textContent = fmt(v); });
      $('#lab-by').innerHTML = Math.abs(dps - D.base.CombinedDPS) >= 1 ? tr('lab.versus', { change: signed(pct(dps, D.base.CombinedDPS), 1, '%'), now: D.base.CombinedDPS }) : tr('lab.same_dps');
      $('#lab-best').innerHTML = modsHtml();
      const held = document.activeElement?.dataset.test; $('#lab-tests').innerHTML = testsHtml(); if (held) $(`[data-test="${held}"]`)?.focus({ preventScroll: true });
      syncTour();
    };
    const measure = () => {
      save(); clearTimeout(LAB.timer); paintCards(); $$('#lab-acts .li').forEach(b => b.setAttribute('aria-checked', actionOn(+b.dataset.a)));
      const seq = ++LAB.seq, changes = labChanges();
      if (!changes.length) { LAB.result = null; return paint(null); }
      paint(LAB.result, { busy: true });
      LAB.timer = setTimeout(async () => {
        try {
          const [now] = await api.calc([scenarioJob(changes)]);
          if (seq !== LAB.seq) return;
          if (now.error) return paint(LAB.result, { error: errorText(now.error) });
          LAB.result = now; keepTest(now); paint(now); if (now.skipped && LAB.piece && !$('#lab-add')?.value) paintPiece();
        } catch (e) { if (seq === LAB.seq) paint(LAB.result, { error: errorText(e) }); }
      }, 350);
    };
    const paintPiece = () => { const box = $('#lab-piece'); if (!box) return; const here = box.contains(document.activeElement); box.innerHTML = pieceHtml(); if (here) ($('#lab-add') || $('#lab-item')).focus(); if ($('#lab-item')) onArea('lab-item', text => { l.item = text; clearTimeout(LAB.reading); LAB.reading = setTimeout(() => readPiece(), 300); });
      if (!$('#ask-piece')) return;
      const check = () => { save(); $('#ask-note').textContent = budgetProblem(state.budget); };
      for (const key of ['min', 'max']) $(`#ask-${key}`).oninput = e => { state.budget[key] = e.target.value; markNumber(e.target); check(); };
      onSelect('ask-coin', COINS, coin => { state.budget.coin = coin; check(); }); check(); };
    const putSlot = slot => { l.slot = slot; const owner = $('#lab-slot'), option = labSlots().find(o => o[0] === slot); if (owner && option) { owner.dataset.value = slot; owner.innerHTML = `${optionFace(option)}${glyph('down')}`; } };
    /* the slot is the one Comparar would choose, unless the person keeps another one that fits */
    const readPiece = async keep => {
      const text = l.item.trim(); if (!text) { LAB.piece = null; paintPiece(); return measure(); }
      if (keep) measure();
      let piece = null; try { [piece] = (await api.tool('rate_items', { items: [text], goal: 'balanced', detail: true })).items; } catch {}
      if (l !== state.lab || l.item.trim() !== text) return;
      LAB.piece = piece && !piece.error ? piece : null;
      if (LAB.piece && !keep) putSlot(piece.slot);
      if (LAB.piece) { FOUND_ART[piece.title] ??= await api.icon(piece).catch(() => null); paintPiece(); }
      if (!keep) measure();
    };
    const putItem = (text, slot) => { l.item = text; if (slot) putSlot(slot); readPiece(!!slot); };
    const putMods = list => { l.mods = list.join('\n'); measure(); };
    paintLab.measure = measure;
    if ($('#lab-sockets')) { paintLab.sockets(); $('#lab-sockets').onclick = e => { const b = e.target.closest('[data-from]'); if (b) pickSupport(b); }; }
    paintPiece(); if (l.item.trim()) readPiece(true);
    $('#lab-acts')?.addEventListener('click', e => {
      const b = e.target.closest('.li'); if (!b) return;
      const i = +b.dataset.a; switchAction(i, !actionOn(i)); if ($('#lab-sockets')) paintLab.sockets(); measure();
    });
    const showGem = () => { $('#lab-gem .cols').outerHTML = gemColumns(); $('#lab-gem-note').innerHTML = gemNote(); $('#lab-gem-n').textContent = l.gem; };
    onSlide('lab-gem', v => { l.gem = v; showGem(); measure(); }); showGem();
    onSlide('lab-level', v => { l.level = v; $('#lab-level-n').textContent = v; showGem(); measure(); });
    onSelect('lab-slot', labSlots(), k => { l.slot = k; if (LAB.piece || !l.item.trim()) paintPiece(); measure(); });
    $('#lab-piece').onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'ask-piece') askPiece();
      else if (b.id === 'lab-worn') putItem(D.gear[l.slot].text, l.slot);
      else if (b.id === 'lab-out-item') { LAB.piece = null; putItem(''); }
      else if (b.id === 'lab-put') addLine();
      else if (b.dataset.cut) { const lines = itemLines(); lines.splice(lines.findLastIndex(x => bareLine(x) === b.dataset.cut), 1); putItem(lines.join('\n'), l.slot); }
      else if (b.id === 'lab-copied') openMenu(b, RATED.items.filter(i => !i.error).map(i => [String(i.id), i.title, { icon: itemPic(i.title, i.base), note: esc(slotName(i.slot)), end: gainText(gainOf(i)) }]), { width: 300, pick: k => putItem(ratedItem(k).text) });
    };
    const addLine = () => { const line = $('#lab-add').value.trim(); if (line) putItem(`${l.item.trimEnd()}\n${line}`, l.slot); };
    $('#lab-piece').onkeydown = e => { if (e.key === 'Enter' && e.target.id === 'lab-add') { e.preventDefault(); addLine(); } };
    const field = $('#lab-mods'), sum = () => { const typed = field.value.split('\n').map(x => x.trim()).filter(Boolean); if (typed.length) { field.value = ''; putMods([...new Set([...modLines(l.mods), ...typed])]); } };
    field.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); sum(); } }; $('#lab-mods-add').onclick = sum;
    $('#lab-best').onclick = e => { const mod = e.target.closest('[data-mod]')?.dataset.mod; if (!mod) return; const on = modLines(l.mods); putMods(on.includes(mod) ? on.filter(x => x !== mod) : [...on, mod]); ($(`#lab-best [data-mod="${CSS.escape(mod)}"]`) || field).focus(); };
    $('#lab-tests').onclick = e => { const b = e.target.closest('[data-test]'), test = b && triedTests()[+b.dataset.test]; if (test && test.key !== scenarioKey()) startLab(structuredClone(test.lab), null, tr('lab.back_to_test')); };
    $('#lab-reset').onclick = () => startLab({}, null, tr('lab.undone'));
    paint(LAB.result); if (labChanges().length && !l.item.trim()) measure();
  }
};
