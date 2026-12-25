/* parts of an answer: work log and cards */
const quoted = text => `“${String(text).length > 44 ? `${String(text).slice(0, 44)}…` : text}”`;
function changeText(input = {}) {
  if (input.swap_support) return `${input.swap_support.to} no lugar de ${input.swap_support.from}`;
  if (input.items?.length) return `outro item em ${LIST.format(input.items.map(i => slotName(i.slot)))}`;
  if (input.mods?.length) return input.mods.length > 1 ? `${input.mods.length} mods juntos` : input.mods[0];
  if (input.gem_level) return `a gema no nível ${input.gem_level}`;
  if (input.low_life) return 'o personagem em Low Life';
  return input.level ? `o personagem no nível ${input.level}` : 'o personagem como está';
}
const hostOf = url => { try { return new URL(url).host.replace(/^www\./, ''); } catch { return 'uma página'; } };
/* what the step says while it runs, what it says after, and how the summary counts it */
const STEPS = {
  character: () => ['Lendo o personagem', 'Leu o personagem', () => 'leu o personagem'],
  simulate: i => [`Testando ${changeText(i)}`, `Testou ${changeText(i)}`, n => `testou ${plural(n, 'mudança')}`],
  suggest_change: i => [`Medindo a sugestão`, `Mediu ${quoted(i.title)}`, () => 'mediu a sugestão'],
  fight_damage: () => ['Simulando a luta', 'Simulou a luta', n => `simulou ${plural(n, 'luta')}`],
  market_prices: i => [`Vendo o preço de ${i.text || 'tudo'}`, `Viu o preço de ${i.text || 'tudo'}`, n => `viu ${plural(n, 'preço')}`],
  find_upgrades: i => [`Medindo os mods de ${slotName(i.slot)}`, `Mediu os mods de ${slotName(i.slot)}`, n => `mediu os mods de ${plural(n, 'espaço')}`],
  trade_link: () => ['Montando a busca no trade', 'Montou a busca no trade', () => 'montou a busca no trade'],
  craft_route: () => ['Montando o craft', 'Montou o craft', n => `montou ${plural(n, 'craft')}`],
  rate_items: i => [`Medindo ${plural(i.items?.length || 1, 'item', 'itens')}`, `Mediu ${plural(i.items?.length || 1, 'item', 'itens')}`, () => 'mediu os itens'],
  lookup: i => [`Consultando ${quoted(i.text)}`, `Consultou ${quoted(i.text)}`, n => `consultou ${plural(n, 'mecânica')}`],
  next_steps: () => ['Lendo os próximos passos', 'Leu os próximos passos', () => 'leu os próximos passos'],
  followed_build: () => ['Lendo a build que você segue', 'Leu a build que você segue', () => 'leu a build que você segue'],
  WebSearch: i => [`Pesquisando ${quoted(i.query)}`, `Pesquisou ${quoted(i.query)}`, n => `fez ${plural(n, 'pesquisa')}`],
  WebFetch: i => [`Abrindo ${hostOf(i.url)}`, `Abriu ${hostOf(i.url)}`, n => `abriu ${plural(n, 'página')}`]
};
const stepOf = s => STEPS[s.name]?.(s.input || {}) || ['Usando uma ferramenta', 'Usou uma ferramenta', () => 'usou uma ferramenta'];
const stepText = s => s.done ? [s.doing, s.done] : stepOf(s);
const capital = text => text.charAt(0).toUpperCase() + text.slice(1);
function workSummary(steps) {
  if (steps.length === 1) return stepText(steps[0])[1];
  const names = [...new Set(steps.map(s => s.name))], parts = names.map(n => stepOf(steps.find(s => s.name === n))[2](steps.filter(s => s.name === n).length));
  return capital(LIST.format(parts.length > 3 ? [...parts.slice(0, 2), `mais ${plural(parts.length - 2, 'passo')}`] : parts));
}
const STEP_MARKS = { on: '<i class="spin"></i>', no: glyph('x'), cut: glyph('minus') };
const STEP_ICONS = { fight_damage: 'k_dps', market_prices: 'm_rar', character: 'm_attr', simulate: 'swap', suggest_change: 'spark', find_upgrades: 'search', trade_link: 'globe', craft_route: 'm_attr', rate_items: 'm_arm', lookup: 'book', next_steps: 'k_up', followed_build: 'k_node', WebSearch: 'globe', WebFetch: 'globe' };
const stepMark = s => `<span class="st">${STEP_MARKS[s.state] || (s.pic ? gemPic(s.pic) : glyph(STEP_ICONS[s.name] || 'check'))}</span>`;
const gainText = (value, unit = '%') => Math.abs(value) < .05 ? '<span class="d">igual</span>' : `<span class="${value > 0 ? 'ok' : 'no'}">${sgn(value, 1)}${unit}</span>`;
function workHtml({ steps }, live, open) {
  const rows = `<ul>${steps.map(s => `<li data-state="${s.state}">${stepMark(s)}<span class="t2" data-tip="${esc(stepText(s)[1])}">${esc(stepText(s)[s.state === 'on' ? 0 : 1])}</span>${s.gain == null ? '' : `<b>${gainText(s.gain)}</b>`}</li>`).join('')}</ul>`;
  if (live) return rows;
  const failed = steps.filter(s => s.state === 'no').length, best = Math.max(...steps.map(s => s.gain ?? -Infinity));
  return `<button type="button" class="sum" data-fold aria-expanded="${!!open}">${glyph('check')}<span class="t2">${esc(workSummary(steps))}</span>${best > .05 ? `<span class="nw">melhor ${gainText(best)}</span>` : ''}${failed ? `<span class="d nw">${plural(failed, 'falhou', 'falharam')}</span>` : ''}${glyph('down')}</button>${open ? rows : ''}`;
}

/* what a suggestion changed in the scenario; it stays there while no one changes the same fields */
const modLines = text => text.split('\n').filter(x => x.trim());
const inLab = ({ put }) => !!put && put.mods.every(m => modLines(state.lab.mods).includes(m)) && Object.entries(put.set).every(([k, v]) => state.lab[k] === v) && (!put.swap || state.lab.swaps[put.swap[0]] === put.swap[1]);
const inList = c => c.items.every(i => state.items.some(s => s.text === i.text));
const CARD_STATS = [['CombinedDPS', 'DPS', 'k_dps', 'ac'], ['TotalEHP', 'Vida efetiva', 'k_ehp', 'plain'], ['Life', 'Vida', 'k_life', 'life'], ['EnergyShield', 'Escudo', 'k_es', 'es'], ['SpiritUnreserved', 'Spirit livre', 'k_spirit', 'spirit'], ...ELEMENTS.map(([k, l, c]) => [`${k}Resist`, l, 'm_all', c])];
const changeIcon = ({ swap_support, items }) => swap_support ? swapPic(swap_support.from, swap_support.to) : items?.length ? itemPic(D.gear[items[0].slot]?.name) : `<span class="big">${glyph('k_up')}</span>`;
const CARDS = {
  change(c) {
    const rows = CARD_STATS.filter(([k]) => c.changes?.[k]).slice(0, 4), short = ATTR.filter(([k]) => c.attributes?.[k] < c.required?.[`Req${k}`]).map(([k]) => `${fmt(c.required[`Req${k}`] - c.attributes[k])} de ${ATTRIBUTE_NAMES[k]}`);
    if (c.state === 'dropped') return `<div class="ch slim">${changeIcon(c.input)}<span class="t2 d">${esc(c.title)}</span>${button('Rever', { kind: 'gh', data: 'data-card="reopen"' })}</div>`;
    const main = rows[0], lead = main && c.changes[main[0]], flat = main && (main[0].endsWith('Resist') || main[0] === 'SpiritUnreserved');
    return `<div class="hero2">${changeIcon(c.input)}<span class="t2 b" style="white-space:normal">${esc(c.title)}</span>${main ? `<b>${gainText(flat ? Math.round(lead.after - lead.before) : lead.percent ?? 0, flat ? '' : '%')}<small>${main[1] === 'DPS' ? 'DPS' : main[1].toLowerCase()}</small></b>` : ''}</div><div class="cs">${rows.map(([k, l, icon, color]) => { const { before, after, percent } = c.changes[k], points = k.endsWith('Resist') || k === 'SpiritUnreserved'; return `<span style="--k:var(--${color})">${glyph(icon)}${l}</span><span class="d">${fmt(before)}</span><b>${fmt(after)}</b>${gainText(points ? Math.round(after - before) : percent ?? 0, points ? '' : '%')}`; }).join('') || '<span class="d" style="grid-column:1/-1">Não muda os números do personagem.</span>'}</div>
      ${short.length ? `<div>${tag('warn', `falta ${LIST.format(short)}`, 'wa')}</div>` : ''}<div class="acts">${inLab(c) ? `<span class="okd">${glyph('check')}No E se</span><span class="sp"></span>${button('Desfazer', { kind: 'gh', data: 'data-card="undo"' })}${button('Abrir', { data: 'data-go="lab"' })}` : `${button('Pôr no E se', { icon: 'swap', kind: 'pri', data: 'data-card="take"' })}${button('Dispensar', { kind: 'gh', data: 'data-card="drop"' })}`}</div>`;
  },
  search(c) {
    const top = c.mods[0]?.gain_percent || 1;
    return `<div class="ch">${itemPic(D.gear[c.slot]?.name)}<b>O que procurar em ${esc(slotName(c.slot))}</b></div><p class="m" style="font-size:12px">Ganho sobre uma peça lisa</p><div class="cm">${c.mods.map(m => { const line = modLine(m); return `<div class="mrow" style="grid-template-columns:18px minmax(0,1fr) 56px 46px">${modGlyph(line)}<span class="t2 Mexplicit" data-tip="${esc(tip(line))}">${esc(line)}</span>${meter(m.gain_percent / top)}<b class="ok">${sgn(m.gain_percent, 1)}%</b></div>`; }).join('')}</div><div class="acts">${outLink(c.link, 'Abrir no trade')}</div>`;
  },
  rated: c => `<div class="cm">${c.items.map(i => `<div class="ch">${itemPic(i.title, i.base)}<span class="t2"><b class="${RARITIES[i.rarity] || ''}">${esc(i.title)}</b><span class="d"> ${esc(slotName(i.slot))}</span></span><span class="r">${gainText(c.dps ? i.dps / c.dps * 100 : 0, '% DPS')}</span></div>`).join('')}</div><div class="acts">${inList(c) ? `<span class="okd">${glyph('check')}Na lista</span><span class="sp"></span>${button('Abrir', { data: 'data-go="compare"' })}` : button('Pôr na Comparar', { icon: 'plus', data: 'data-card="compare"' })}</div>`,
  link: c => `<div class="ch"><span class="big">${glyph('search')}</span><b>Busca pronta no trade</b>${outLink(c.link, 'Abrir')}</div>`
};
/* a suggestion only touches the scenario of the lab, and can be taken back */
const CARD_ACTIONS = {
  take(c) {
    const l = state.lab, i = c.input, item = i.items?.[0], swap = i.swap_support, was = modLines(l.mods);
    const set = { ...item && { slot: item.slot, item: item.text }, ...i.gem_level && { gem: i.gem_level }, ...i.level && { level: i.level } };
    c.put = { mods: i.mods || [], added: (i.mods || []).filter(m => !was.includes(m)), set, before: Object.fromEntries(Object.keys(set).map(k => [k, l[k]])), swap: swap && [swap.from, swap.to], swapped: swap && l.swaps[swap.from], moved: swap && Object.entries(l.swaps).find(([k, v]) => v === swap.to && k !== swap.from) };
    if (swap) putSwap(swap.from, swap.to); if (item) LAB.piece = null;
    Object.assign(l, set, { mods: [...was, ...c.put.added].join('\n') });
    forgetLab(); say({ icon: glyph('check'), text: 'Sugestão no E se', value: 'Abrir', run: () => go('lab') });
  },
  undo(c) {
    const l = state.lab, { added, before, swap, swapped, moved } = c.put;
    if (swap) { if (swapped) putSwap(swap[0], swapped); else withoutSwap(swap[0]); if (moved && !l.swaps[moved[0]] && !Object.values(l.swaps).includes(moved[1])) putSwap(...moved); } if (before.item != null) LAB.piece = null;
    Object.assign(l, before, { mods: modLines(l.mods).filter(m => !added.includes(m)).join('\n') });
    delete c.put; forgetLab();
  },
  drop(c) { c.state = 'dropped'; },
  reopen(c) { delete c.state; },
  async compare(c) { await addItems(c.items.map(i => i.text).join('\n---\n')); }
};
async function runCard(card, name) { await CARD_ACTIONS[name](card); save(); paintCards(); if (ROUTE.id === 'lab' || ROUTE.id === 'compare') route(); if (document.activeElement === document.body) $('#ask')?.focus(); }
