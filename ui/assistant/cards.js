/* parts of an answer: work log and cards */
const quoted = text => `“${String(text).length > 44 ? `${String(text).slice(0, 44)}…` : text}”`;
function changeText(input = {}) {
  if (input.swap_support) return tr('assistantCards.swap_for', input.swap_support);
  if (input.items?.length) return tr('assistantCards.other_item', { slots: LIST.format(input.items.map(i => slotName(i.slot))) });
  if (input.mods?.length) return input.mods.length > 1 ? tr('assistantCards.mods_together', { count: input.mods.length }) : input.mods[0];
  if (input.gem_level) return tr('assistantCards.gem_at', { level: input.gem_level });
  if (input.low_life) return tr('assistantCards.low_life');
  return input.level ? tr('assistantCards.character_at', { level: input.level }) : tr('assistantCards.character_as_is');
}
const hostOf = url => { try { return new URL(url).host.replace(/^www\./, ''); } catch { return tr('assistantCards.some_page'); } };
/* o que entra no texto de cada passo; as ferramentas que não estão aqui têm o texto fixo */
const STEP_PARAMS = {
  simulate: i => ({ change: changeText(i) }), suggest_change: i => ({ title: quoted(i.title) }), craft_guide: i => ({ title: quoted(i.title) }), patch_point: i => ({ name: quoted(i.name) }),
  market_prices: i => ({ what: i.text || tr('assistantCards.everything') }), find_upgrades: i => ({ slot: slotName(i.slot) }), best_piece: i => ({ slot: slotName(i.slot) }),
  rate_items: i => ({ n: i.items?.length || 1 }), measure_set: i => ({ n: i.items?.length || 1 }),
  lookup: i => ({ text: quoted(i.text) }), known_names: i => ({ text: quoted(i.text) }), stash: i => ({ text: quoted(i.text) }), WebSearch: i => ({ query: quoted(i.query) }), WebFetch: i => ({ page: hostOf(i.url) })
};
const stepKind = ({ name, input }) => name === 'stash' && input?.text ? 'stash_search' : name === 'saved_builds' && input?.id ? 'saved_build' : tr(`assistantCards.doing_${name}`) ? name : 'other';
/* o texto enquanto roda, o de depois, e como o resumo conta o passo */
function stepOf(s) {
  const kind = stepKind(s), params = STEP_PARAMS[s.name]?.(s.input || {});
  return [tr(`assistantCards.doing_${kind}`, params), tr(`assistantCards.done_${kind}`, params), n => tr(`assistantCards.sum_${kind}`, { n })];
}
/* o que o histórico guarda de cada passo é o que o texto dele usa, sem o texto dos itens; assim ele muda com o idioma */
const briefInput = input => { const { swap_support, items, mods, gem_level, low_life, level, title, text, slot, name, query, url, id } = input || {}; return { swap_support, items: Array.isArray(items) ? items.map(i => ({ slot: i?.slot })) : undefined, mods, gem_level, low_life, level, title, text, slot, name, query, url, id }; };
/* as conversas antigas guardaram o texto pronto */
const stepText = s => s.done ? [s.doing, s.done] : stepOf(s);
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
function workSummary(steps) {
  if (steps.length === 1) return stepText(steps[0])[1];
  const names = [...new Set(steps.map(s => s.name))], parts = names.map(n => stepOf(steps.find(s => s.name === n))[2](steps.filter(s => s.name === n).length));
  return capital(LIST.format(parts.length > 3 ? [...parts.slice(0, 2), tr('assistantCards.more_steps', { n: parts.length - 2 })] : parts));
}
const STEP_MARKS = { on: '<i class="spin"></i>', no: glyph('x'), cut: glyph('minus') };
const STEP_ICONS = { fight_damage: 'k_dps', market_prices: 'm_rar', character: 'm_attr', simulate: 'swap', suggest_change: 'spark', find_upgrades: 'search', best_piece: 'k_up', trade_link: 'globe', craft_route: 'm_attr', rate_items: 'm_arm', measure_set: 'm_arm', lookup: 'book', next_steps: 'k_up', followed_build: 'k_node', stash: 'm_rar', saved_builds: 'book', patch_notes: 'book', patch_point: 'book', video_captions: 'book', known_names: 'search', craft_guide: 'book', character_history: 'k_clock', WebSearch: 'globe', WebFetch: 'globe' };
const stepMark = s => `<span class="st">${STEP_MARKS[s.state] || (s.pic ? gemPic(s.pic) : glyph(STEP_ICONS[s.name] || 'check'))}</span>`;
const gainText = (value, unit = '%') => Math.abs(value) < .05 ? `<span class="d">${tr('assistantCards.same')}</span>` : `<span class="${value > 0 ? 'ok' : 'no'}">${sgn(value, 1)}${unit}</span>`;
function workHtml({ steps }, live, open) {
  const rows = `<ul>${steps.map(s => `<li data-state="${s.state}">${stepMark(s)}<span class="t2" data-tip="${esc(stepText(s)[1])}">${esc(stepText(s)[s.state === 'on' ? 0 : 1])}</span>${s.gain == null ? '' : `<b>${gainText(s.gain)}</b>`}</li>`).join('')}</ul>`;
  if (live) return rows;
  const failed = steps.filter(s => s.state === 'no').length, best = Math.max(...steps.map(s => s.gain ?? -Infinity));
  return `<button type="button" class="sum" data-fold aria-expanded="${!!open}">${glyph('check')}<span class="t2">${esc(workSummary(steps))}</span>${best > .05 ? `<span class="nw">${tr('assistantCards.best', { gain: gainText(best) })}</span>` : ''}${failed ? `<span class="d nw">${tr('assistantCards.failed', { n: failed })}</span>` : ''}${glyph('down')}</button>${open ? rows : ''}`;
}

/* what a suggestion changed in the scenario; it stays there while no one changes the same fields */
const modLines = text => text.split('\n').filter(x => x.trim());
const inLab = ({ put }) => !!put && put.mods.every(m => modLines(state.lab.mods).includes(m)) && Object.entries(put.set).every(([k, v]) => state.lab[k] === v) && (!put.swap || state.lab.swaps[put.swap[0]] === put.swap[1]);
const inList = c => c.items.every(i => state.items.some(s => s.text === i.text));
/* no meio da frase, só a primeira letra muda: DPS e HP continuam grandes */
const uncapital = text => text === 'DPS' ? text : text.charAt(0).toLowerCase() + text.slice(1);
const CARD_STATS = () => [['CombinedDPS', 'DPS', 'k_dps', 'ac'], ['TotalEHP', tr('common.ehp'), 'k_ehp', 'plain'], ['Life', tr('common.life'), 'k_life', 'life'], ['EnergyShield', tr('common.es'), 'k_es', 'es'], ['SpiritUnreserved', tr('effects.SpiritUnreserved'), 'k_spirit', 'spirit'], ...ELEMENTS().map(([k, l, c]) => [`${k}Resist`, l, 'm_all', c])];
const changeIcon = ({ swap_support, items }) => swap_support ? swapPic(swap_support.from, swap_support.to) : items?.length ? itemPic(D.gear[items[0].slot]?.name) : `<span class="big">${glyph('k_up')}</span>`;
const rungName = i => i ? tr('assistantCards.version', { number: i + 1 }) : tr('assistantCards.ceiling');
/* o cartão antigo guardou a unidade escrita, e só a do dano é DPS */
const byEhp = ({ goal, unit }) => goal ? goal === 'defence' : unit !== 'DPS';
const CARDS = {
  change(c) {
    const rows = CARD_STATS().filter(([k]) => !c.unmeasured && c.changes?.[k]).slice(0, 4), short = ATTR().filter(([k]) => !c.unmeasured && c.attributes?.[k] < c.required?.[`Req${k}`]).map(([k]) => tr('assistantCards.attribute', { amount: fmt(c.required[`Req${k}`] - c.attributes[k]), attribute: ATTRIBUTE_NAMES()[k] }));
    if (c.state === 'dropped') return `<div class="ch slim">${changeIcon(c.input)}<span class="t2 d">${esc(c.title)}</span>${button(tr('assistantCards.show_again'), { kind: 'gh', data: 'data-card="reopen"' })}</div>`;
    const main = rows[0], lead = main && c.changes[main[0]], flat = main && (main[0].endsWith('Resist') || main[0] === 'SpiritUnreserved');
    return `<div class="hero2">${changeIcon(c.input)}<span class="t2 b" style="white-space:normal">${esc(c.title)}</span>${main ? `<b>${gainText(flat ? Math.round(lead.after - lead.before) : lead.percent ?? 0, flat ? '' : '%')}<small>${uncapital(main[1])}</small></b>` : ''}</div><div class="cs">${rows.map(([k, l, icon, color]) => { const { before, after, percent } = c.changes[k], points = k.endsWith('Resist') || k === 'SpiritUnreserved'; return `<span style="--k:var(--${color})">${glyph(icon)}${l}</span><span class="d">${fmt(before)}</span><b>${fmt(after)}</b>${gainText(points ? Math.round(after - before) : percent ?? 0, points ? '' : '%')}`; }).join('') || `<span class="d" style="grid-column:1/-1">${tr(c.unmeasured ? 'assistantCards.unmeasured' : 'assistantCards.changes_nothing')}</span>`}</div>
      ${short.length ? `<div>${tag('warn', tr('assistantCards.missing', { list: LIST.format(short) }), 'wa')}</div>` : ''}<div class="acts">${inLab(c) ? `<span class="okd">${glyph('check')}${tr('assistantCards.in_lab')}</span><span class="sp"></span>${button(tr('common.undo'), { kind: 'gh', data: 'data-card="undo"' })}${button(tr('common.open'), { data: 'data-go="lab"' })}${wishButton('data-card="wish"')}` : `${button(tr('assistantCards.to_lab'), { icon: 'swap', kind: 'pri', data: 'data-card="take"' })}${wishButton('data-card="wish"')}${button(tr('assistantCards.dismiss'), { kind: 'gh', data: 'data-card="drop"' })}`}</div>`;
  },
  search(c) {
    const top = c.mods[0]?.gain_percent || 1;
    return `<div class="ch">${itemPic(D.gear[c.slot]?.name)}<b>${tr('assistantCards.look_for', { slot: esc(slotName(c.slot)) })}</b></div><p class="m" style="font-size:12px">${tr('assistantCards.over_plain')}</p><div class="cm">${c.mods.map(m => { const line = modLine(m); return `<div class="mrow" style="grid-template-columns:18px minmax(0,1fr) 56px 46px">${modGlyph(line)}<span class="t2 Mexplicit" data-tip="${esc(tip(line))}">${esc(line)}</span>${meter(m.gain_percent / top)}<b class="ok">${sgn(m.gain_percent, 1)}%</b></div>`; }).join('')}</div><div class="acts">${outLink(c.link, tr('assistantCards.open_trade'))}</div>`;
  },
  /* da melhor peça possível até o que é mais fácil de achar */
  ladder: c => `<div class="ch">${itemPic(D.gear[c.slot]?.name)}<b>${tr('assistantCards.ladder', { slot: esc(slotName(c.slot)) })}</b></div><p class="m" style="font-size:12px">${tr('assistantCards.ladder_note', { dps: fmt(c.today) })}</p><div class="cm">${c.steps.map((s, i) => `<div class="mrow" style="grid-template-columns:minmax(0,1fr) auto auto"><span data-tip="${esc(tip(rungName(i), s.mods.join(' · ')))}"><b>${rungName(i)}</b> <span class="d">${tr('assistantCards.mods', { n: s.mods.length })}</span><br><small class="m">${[i ? tr('assistantCards.below_ceiling', { percent: fmt(Math.abs(s.lost), 1) }) : tr('assistantCards.best_possible'), ...ATTR().filter(([k]) => s.missing?.[k] > 0).map(([k]) => tr('app.lacks', { amount: fmt(s.missing[k]), attribute: ATTRIBUTE_NAMES()[k] }))].join(', ')}</small></span><b>${gainText(s.gain, byEhp(c) ? tr('assistantCards.percent_ehp') : '% DPS')}</b>${outLink(s.link, i ? tr('common.search') : tr('assistantCards.see_price'), 'gh')}</div>`).join('')}</div>`,
  rated: c => `<div class="cm">${c.items.map((i, n) => `<div class="ch">${itemPic(i.title, i.base)}<span class="t2"><b class="${RARITIES[i.rarity] || ''}">${esc(i.title)}</b><span class="d"> ${esc(slotName(i.slot))}</span></span><span class="r">${gainText(c.dps ? i.dps / c.dps * 100 : 0, '% DPS')}</span>${button('', { icon: 'wish', kind: 'gh', name: tr('assistantCards.to_wishlist', { name: esc(i.title) }), data: `data-card="wish" data-n="${n}"` })}</div>`).join('')}</div><div class="acts">${inList(c) ? `<span class="okd">${glyph('check')}${tr('assistantCards.in_list')}</span><span class="sp"></span>${button(tr('common.open'), { data: 'data-go="compare"' })}` : button(tr('assistantCards.to_compare'), { icon: 'plus', data: 'data-card="compare"' })}</div>`,
  link: c => `<div class="ch"><span class="big">${glyph('search')}</span><b>${tr('assistantCards.trade_ready')}</b>${outLink(c.link, tr('common.open'))}</div>`
};
/* a suggestion only touches the scenario of the lab, and can be taken back */
const CARD_ACTIONS = {
  take(c) {
    const l = state.lab, i = c.input, item = i.items?.[0], swap = i.swap_support, was = modLines(l.mods);
    const set = { ...item && { slot: item.slot, item: item.text }, ...i.gem_level && { gem: i.gem_level }, ...i.level && { level: i.level } };
    c.put = { mods: i.mods || [], added: (i.mods || []).filter(m => !was.includes(m)), set, before: Object.fromEntries(Object.keys(set).map(k => [k, l[k]])), swap: swap && [swap.from, swap.to], swapped: swap && l.swaps[swap.from], moved: swap && Object.entries(l.swaps).find(([k, v]) => v === swap.to && k !== swap.from) };
    if (swap) putSwap(swap.from, swap.to); if (item) LAB.piece = null;
    Object.assign(l, set, { mods: [...was, ...c.put.added].join('\n') });
    forgetLab(); say({ icon: glyph('check'), text: tr('assistantCards.added_to_lab'), value: tr('common.open'), run: () => go('lab') });
  },
  undo(c) {
    const l = state.lab, { added, before, swap, swapped, moved } = c.put;
    if (swap) { if (swapped) putSwap(swap[0], swapped); else withoutSwap(swap[0]); if (moved && !l.swaps[moved[0]] && !Object.values(l.swaps).includes(moved[1])) putSwap(...moved); } if (before.item != null) LAB.piece = null;
    Object.assign(l, before, { mods: modLines(l.mods).filter(m => !added.includes(m)).join('\n') });
    delete c.put; forgetLab();
  },
  wish: (c, n) => saveWish(c.type === 'rated' ? { origin: 'assistant', name: c.items[n].title, thing: { item: { text: c.items[n].text, base: c.items[n].base } } } : suggestedWish(c)),
  drop(c) { c.state = 'dropped'; },
  reopen(c) { delete c.state; },
  async compare(c) { await addItems(c.items.map(i => i.text).join('\n---\n')); }
};
async function runCard(card, name, n) { await CARD_ACTIONS[name](card, n); save(); paintCards(); paintRun(); if (ROUTE.id === 'lab' || ROUTE.id === 'compare') route(); if (document.activeElement === document.body) $('#ask')?.focus(); }
