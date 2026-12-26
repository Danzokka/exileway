const ALL_GIVES = () => [[tr('elements.Fire'), 'Fire Resistance', 'fire', '%', 'm_fire'], [tr('elements.Cold'), 'Cold Resistance', 'cold', '%', 'm_cold'], [tr('elements.Lightning'), 'Lightning Resistance', 'light', '%', 'm_light'], [tr('elements.Chaos'), 'Chaos Resistance', 'chaos', '%', 'm_chaos'], [tr('common.life'), 'maximum Life', 'life', '', 'k_life'], [tr('common.es'), 'maximum Energy Shield', 'es', '', 'k_es'], [tr('app.str'), 'Strength', 'str', '', 'a_str'], [tr('app.dex'), 'Dexterity', 'dex', '', 'a_dex'], [tr('app.int'), 'Intelligence', 'int', '', 'a_int']];
const isWorn = slot => !/Flask|Charm/.test(slot);
const wornSlots = () => Object.keys(D.gear).filter(isWorn);
/* the rare whose mods are furthest from the best tier, free places counting as the worst */
function weakestRare() {
  const quality = slot => { const mods = detailOf(D.gear[slot]).mods.filter(m => m.tier && m.of > 1); return mods.reduce((n, m) => n + 1 - (m.tier - 1) / (m.of - 1), 0) / 6; };
  return wornSlots().filter(s => D.gear[s].rarity === 'Rare' && !s.endsWith('Swap')).sort((a, b) => quality(a) - quality(b))[0];
}

function gearMatrix() {
  const slots = wornSlots().filter(s => !s.startsWith('Weapon') || s.endsWith('Swap') === (state.wset === 2)), GIVES = ALL_GIVES().filter(([, stat]) => slots.some(s => given(D.gear[s], stat))), gives = Object.fromEntries(slots.map(s => [s, GIVES.map(([, stat]) => given(D.gear[s], stat))])), top = GIVES.map((_, j) => Math.max(1, ...slots.map(s => gives[s][j])));
  const cell = (v, j) => { const [, , c, unit] = GIVES[j]; return `<span class="cel">${v ? `<i style="background:${v < 0 ? 'var(--no)' : color(c)};opacity:${v < 0 ? .35 : .14 + .4 * v / top[j]}"></i>${v}${unit}` : ''}</span>`; };
  const holds = (s, k) => { const v = held(D.gear[s], k); return `<span class="r ${v ? 'b' : 'd'}">${D.gear[s].drop ? fmt(v) : ''}</span>`; };
  const row = s => `<button type="button" class="li mxr${s.endsWith('Swap') ? ' away' : ''}" data-i="${esc(s)}" aria-pressed="false"><span class="nmx">${itemPic(D.gear[s].name, D.gear[s].base)}<span class="t2"><span class="${esc(D.gear[s].rarity)}">${esc(D.gear[s].name)}</span><small class="m">${esc(slotName(s))}</small></span></span><span>${affixMarks(D.gear[s])}</span>${gives[s].map(cell).join('')}${holds(s, 'CombinedDPS')}${holds(s, 'TotalEHP')}</button>`;
  const sum = GIVES.map((_, j) => slots.reduce((n, s) => n + gives[s][j], 0));
  return `<div class="mxs" style="--n:${GIVES.length}"><div class="mxr mxh li"><span></span><span data-tip="${tr('gear.tiers_tip')}">Mods</span>${GIVES.map(([l, , c, , icon]) => `<span data-tip="${l}" aria-label="${l}">${tinted(icon, c)}</span>`).join('')}<span class="r" data-tip="${tr('gear.dps_tip')}">DPS</span><span class="r" data-tip="${tr('gear.ehp_tip')}">${tr('gear.ehp_short')}</span></div>
    <div id="matrix">${slots.map(row).join('')}</div>
    <div class="mxr li mxt"><span class="nmx">${tr('gear.sum')}</span><span></span>${sum.map((v, j) => `<span class="cel">${v ? `${v}${GIVES[j][3]}` : ''}</span>`).join('')}<span></span><span></span></div></div>`;
}
const SOURCE_TONES = [1, .72, .5, .34, .24];
function attributeSources() {
  const { current, required, sources } = D.attributes;
  return ATTR().map(([k, l, c, icon]) => {
    const plus = sources.filter(s => s[k] > 0).sort((a, b) => b[k] - a[k]), minus = sources.filter(s => s[k] < 0), top = Math.max(current[k], required[k], 1);
    const parts = plus.map((s, i) => ({ value: s[k], color: `color-mix(in srgb, var(--${c}) ${SOURCE_TONES[Math.min(i, 4)] * 100}%, var(--bg3))`, label: esc(sourceName(s.source)) }));
    return `<div class="atr"><div>${tinted(icon, c)}<span>${l}</span><span class="sp"></span><span>${tr('gear.have_of', { have: `<b class="b ${current[k] < required[k] ? 'no' : ''}">${fmt(current[k])}</b>`, need: fmt(required[k]) })}</span></div><div class="need" style="--at:${required[k] / top * 100}%"><div style="width:${Math.max(0, current[k]) / top * 100}%">${share(parts)}</div><u></u></div>${legend([...parts, ...minus.map(s => ({ value: s[k], color: 'var(--no)', label: esc(sourceName(s.source)), text: sgn(s[k]) }))])}</div>`;
  }).join('');
}

PAGES.gear = {
  top: () => `<span class="m">${tr('gear.pieces', { n: Object.keys(D.gear).length })}</span><span class="sp"></span>${button(tr('common.measure_item'), { icon: 'paste', data: 'data-paste' })}`,
  html() {
    const worn = wornSlots().map(s => detailOf(D.gear[s])), tiers = worn.flatMap(d => d.mods).filter(m => m.tier && m.of > 1), last = Math.max(5, ...tiers.map(m => m.tier));
    const runes = worn.reduce((n, d) => n + d.runes.length, 0), sockets = worn.reduce((n, d) => n + (d.sockets || 0), 0), base = D.base, best = tiers.filter(m => m.tier === 1).length;
    const facts = [['m_arm', 'plain', tr('common.armour'), fmt(base.Armour)], ['m_eva', 'dex', tr('common.evasion'), fmt(base.Evasion), tr('gear.evades', { chance: fmt(base.EvadeChance) })], ['k_es', 'es', tr('common.es'), fmt(base.EnergyShield)], ['m_speed', 'plain', tr('gear.movement'), `${sgn((base.EffectiveMovementSpeedMod - 1) * 100)}%`], ['m_dot', 'rare', tr('common.runes'), tr('gear.runes_of', { used: runes, all: Math.max(runes, sockets) }), sockets > runes ? tr('gear.empty_sockets', { n: sockets - runes }) : tr('gear.full_sockets')]];
    return panel(tr('gear.gives'), '<div id="gear-table"></div>', { flush: true, action: D.gear['Weapon 1 Swap'] ? `<span class="m">${tr('gear.weapons')}</span>${seg('gear-set', [['1', 'I'], ['2', 'II']], String(state.wset))}` : '' })
      + `<div class="row c3 fill">${panel(tr('gear.tiers'), `<p class="m">${best ? tr('gear.best', { n: best, all: tiers.length }) : tr('gear.no_best', { all: tiers.length })}</p>${columns(Array.from({ length: last }, (_, i) => { const mine = tiers.filter(m => m.tier === i + 1); return { label: `T${i + 1}`, value: mine.length, text: mine.length || '', tone: i === 0 ? 'gold' : i < 3 ? 'on' : '', tip: tip(`Tier ${i + 1}`, ...mine.slice(0, 6).map(m => m.line)) }; }))}`)}
        ${panel(tr('gear.attributes'), attributeSources())}
        ${panel(tr('gear.worn'), facts.map(([icon, c, l, v, note]) => `<div class="mrow" style="grid-template-columns:18px minmax(0,1fr) auto;min-height:40px">${tinted(icon, c)}<span>${l}${note ? `<small class="m" style="display:block;font-size:12px;line-height:15px">${note}</small>` : ''}</span><b>${v}</b></div>`).join(''))}</div>`;
  },
  run() {
    const paint = first => { $('#gear-table').innerHTML = gearMatrix(); onPick('matrix', openGear, first); };
    paint(weakestRare() || wornSlots()[0]);
    if ($('#gear-set')) onSeg('gear-set', k => { state.wset = +k; save(); paint(); });
  }
};
