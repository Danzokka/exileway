const GIVES = [['Fogo', 'Fire Resistance', 'fire', '%'], ['Frio', 'Cold Resistance', 'cold', '%'], ['Raio', 'Lightning Resistance', 'light', '%'], ['Caos', 'Chaos Resistance', 'chaos', '%'], ['Vida', 'maximum Life', 'life', ''], ['Escudo', 'maximum Energy Shield', 'es', ''], ['Força', 'Strength', 'str', ''], ['Destr.', 'Dexterity', 'dex', ''], ['Intel.', 'Intelligence', 'int', '']];
const isWorn = slot => !/Flask|Charm/.test(slot);

function gearMatrix() {
  const slots = Object.keys(D.gear).filter(isWorn), given_ = slots.map(s => GIVES.map(([, stat]) => given(D.gear[s], stat))), top = GIVES.map((_, j) => Math.max(1, ...given_.map(r => r[j])));
  const cell = (v, j) => { const [, , c, unit] = GIVES[j]; return `<span class="cel">${v ? `<i style="background:${v < 0 ? 'var(--no)' : color(c)};opacity:${v < 0 ? .35 : .12 + .38 * v / top[j]}"></i>${v}${unit}` : '<span class="d">·</span>'}</span>`; };
  const holds = (s, k) => { const v = held(D.gear[s], k); return `<span class="r ${v ? '' : 'd'}">${D.gear[s].drop ? fmt(v) : ''}</span>`; };
  return `<div class="mxs"><div class="mxr mxh li"><span></span>${GIVES.map(g => `<span>${g[0]}</span>`).join('')}<span>DPS</span><span>Vida ef.</span></div><div id="matrix">${slots.map((s, i) => `<button type="button" class="li mxr" data-i="${esc(s)}" aria-pressed="false"><span class="nmx">${itemPic(D.gear[s].name, D.gear[s].base)}<span class="t2 ${esc(D.gear[s].rarity)}">${esc(D.gear[s].name)}</span></span>${given_[i].map(cell).join('')}${holds(s, 'CombinedDPS')}${holds(s, 'TotalEHP')}</button>`).join('')}</div></div>`;
}
function attributeSources() {
  const { current, required, sources } = D.attributes, top = Math.max(...ATTR.flatMap(([k]) => [current[k], required[k]])) * 1.05;
  return ATTR.map(([k, l, c]) => `<div class="atr"><div><span>${l}</span><span><b class="b ${current[k] < required[k] ? 'no' : ''}">${fmt(current[k])}</b> <span class="d">de ${fmt(required[k])}</span></span></div>${meter(current[k] / top, { color: color(c), mark: required[k] / top })}<p class="d">${sources.filter(s => s[k]).map(s => `${esc(sourceName(s.source))} ${sgn(s[k])}`).join(', ')}</p></div>`).join('');
}

PAGES.gear = {
  title: 'Equipamento',
  top: () => `<span class="d">${plural(Object.keys(D.gear).length, 'peça')}</span><span class="sp"></span>${button('Medir um item', { icon: 'plus', data: 'data-go="compare/paste"' })}`,
  html() {
    const worn = Object.entries(D.gear).filter(([s]) => isWorn(s)).map(([, i]) => detailOf(i)), tiers = worn.flatMap(d => d.mods).filter(m => m.tier && m.of > 1), last = Math.max(5, ...tiers.map(m => m.tier));
    const runes = worn.reduce((n, d) => n + d.runes.length, 0), sockets = worn.reduce((n, d) => n + (d.sockets || 0), 0), hits = D.maxhit[D.char.level] || D.base, base = D.base;
    return stats([
      { label: 'Mods T1', value: fmt(tiers.filter(m => m.tier === 1).length), note: `de ${tiers.length} com tier`, icon: 'k_up', color: 'rare' }, { label: 'Runas', value: fmt(runes), note: sockets > runes ? `<span class="wa">${plural(sockets - runes, 'soquete vazio', 'soquetes vazios')}</span>` : 'soquetes cheios', icon: 'm_dot', color: 'plain' },
      { label: 'Armadura', value: fmt(base.Armour), icon: 'm_arm', color: 'plain' }, { label: 'Evasão', value: fmt(base.Evasion), icon: 'm_eva', color: 'dex' }, { label: 'Movimento', value: `${sgn((base.EffectiveMovementSpeedMod - 1) * 100)}%`, icon: 'm_speed', color: 'plain' }])
      + panel('O que cada peça dá', gearMatrix(), { flush: true })
      + `<div class="row c3 fill">${panel('Tiers dos seus mods', columns(Array.from({ length: last }, (_, i) => { const mine = tiers.filter(m => m.tier === i + 1); return { label: `T${i + 1}`, value: mine.length, text: fmt(mine.length), tone: i === 0 ? 'gold' : i < 3 ? 'on' : '', tip: tip(`Tier ${i + 1}`, ...mine.slice(0, 6).map(m => m.line)) }; })))}
        ${panel('Maior golpe que você aguenta', bars(DAMAGES.map(([k, l, c]) => ({ label: l, value: hits[`${k}MaximumHitTaken`], color: color(c) })), { width: '52px' }))}${panel('De onde vêm os atributos', attributeSources())}</div>`;
  },
  run() {
    const slots = Object.keys(D.gear).filter(isWorn), weakest = slots.filter(s => D.gear[s].drop).sort((a, b) => held(D.gear[b], 'TotalEHP') - held(D.gear[a], 'TotalEHP'))[0];
    onPick('matrix', openGear, weakest || slots[0]);
  }
};
