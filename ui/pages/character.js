const DOLL = { 'Weapon 1': [0, 0, 2, 4], 'Weapon 2': [6, 0, 2, 4], Helmet: [3, 0, 2, 2], 'Body Armour': [3, 2, 2, 3], Amulet: [5, 1, 1, 1], 'Ring 1': [2, 3, 1, 1], 'Ring 2': [5, 3, 1, 1], Gloves: [1, 4, 2, 2], Boots: [5, 4, 2, 2], Belt: [3, 5, 2, 1], 'Flask 1': [1, 6, 1, 2], 'Flask 2': [6, 6, 1, 2], 'Charm 1': [2.5, 6, 1, 1], 'Charm 2': [3.5, 6, 1, 1], 'Charm 3': [4.5, 6, 1, 1] };
const swapped = slot => state.wset === 2 && slot.startsWith('Weapon') ? `${slot} Swap` : slot;
const held = (item, stat) => Math.max(0, -(item?.drop?.[stat] || 0));
const holdsText = item => item.drop ? `<div class="vals"><span style="--k:var(--ac)">${glyph('k_dps')}DPS que segura <b>${fmt(held(item, 'CombinedDPS'))}</b></span><span style="--k:var(--plain)">${glyph('k_ehp')}Vida efetiva <b>${fmt(held(item, 'TotalEHP'))}</b></span></div>` : '';

function openGear(slot) {
  const item = D.gear[slot];
  if (!item) return openSide(slotName(slot), `<div class="void"><p>Nada equipado neste espaço.</p>${button('Procurar no trade', { icon: 'ext', data: 'data-find' })}</div>`), wireGear(slot);
  openSide(slotName(slot), itemSheet(item, { extra: holdsText(item), actions: `${button('Procurar melhor', { icon: 'search', data: 'data-find' })}${outLink(item.trade, 'Parecidos no trade', 'gh')}` }));
  wireGear(slot);
}
function wireGear(slot) {
  const find = $('#side [data-find]');
  if (find) { find.hidden = !SEARCH_SLOTS.includes(slot); find.onclick = () => { state.search.slot = slot; save(); go('upgrades', 'search'); }; }
}

function dollPiece(slot) {
  const at = swapped(slot), item = D.gear[at], [x, y, w, h] = DOLL[slot];
  const place = `left:calc(var(--c)*${x} + 2px);top:calc(var(--c)*${y} + 2px);width:calc(var(--c)*${w} - 4px);height:calc(var(--c)*${h} - 4px)`;
  if (!item) return `<button type="button" data-i="${at}" aria-pressed="false" aria-label="${esc(slotName(at))}: vazio" style="${place}"><span class="void">${w * h > 1 ? esc(slotName(at)) : ''}</span></button>`;
  const runes = detailOf(item).runes, quality = +item.quality;
  return `<button type="button" data-i="${at}" aria-pressed="false" aria-label="${esc(`${slotName(at)}: ${item.name}`)}" style="${place}">${itemPic(item.name, item.base)}${quality && w * h > 1 ? `<span class="q">+${quality}%</span>` : ''}<span class="v"></span><i></i>${runes.length ? `<span class="sock" style="--n:${runes.length > 1 ? 2 : 1}">${runes.map(r => `<span>${picture(artOf('items', r.name)) || glyph('m_dot')}</span>`).join('')}</span>` : ''}</button>`;
}

function skillPanel() {
  const { gems } = mainGroup(), main = gems[0], base = D.base, losses = D.without.map(w => ({ name: w.name, value: Math.round(base.CombinedDPS - w.dps) })).sort((a, b) => b.value - a.value);
  const facts = [[fmt(base.AverageDamage), 'por acerto', base.AverageDamage], [fmt(base.Speed, 2), main.kind === 'spell' ? 'usos por segundo' : 'ataques por segundo', base.Speed], [`${fmt(base.CritChance, 1)}%`, 'de crítico', base.CritChance], [`${fmt(base.CritMultiplier * 100)}%`, 'de dano crítico', base.CritMultiplier]].filter(f => f[2] > 0);
  return `<section class="pan"><header>${gemPic(main.name)}<h2>${esc(main.name)}</h2><span class="d">nível ${main.level}</span></header>
    <div class="nums">${facts.map(([v, l]) => `<span><b>${v}</b> ${l}</span>`).join('')}</div>
    <div class="half"><div><p class="m">Quanto cada suporte soma de DPS</p>${losses.length ? bars(losses.map(l => ({ icon: gemPic(l.name), label: esc(l.name), value: l.value, text: l.value < 0 ? sgn(l.value) : fmt(l.value), color: l.value < 0 ? 'var(--no)' : '', tone: l.value < 0 ? 'no' : l.value ? '' : 'd' })), { width: '134px', end: '50px' }) : '<p class="d">Nenhum suporte ligado.</p>'}</div>
    <div><p class="m">DPS por nível da gema</p>${columns(D.gemLevels.map(g => ({ label: g.level, value: g.dps, text: g.level === main.level ? fmt(g.dps) : '', tone: g.level === main.level ? 'on' : '', tip: tip(`Nível ${g.level}`, `${fmt(g.dps)} de DPS`, `${sgn(pct(g.dps, base.CombinedDPS), 1)}%`) })))}</div></div></section>`;
}

const STAT_IDS = ['CombinedDPS', 'TotalEHP', 'Life', 'EnergyShield', 'SpiritUnreserved'];
PAGES.character = {
  title: 'Personagem',
  top: () => `<span class="d t2">${esc(D.char.asc || D.char.class)}, nível ${D.char.level}</span><span class="sp"></span>${button('Recalcular', { icon: 'refresh', data: 'data-recalc' })}`,
  html: () => stats([
    { label: 'DPS', icon: 'k_dps', color: 'ac', id: 'st-CombinedDPS' }, { label: 'Vida efetiva', icon: 'k_ehp', color: 'plain', id: 'st-TotalEHP' }, { label: 'Vida', icon: 'k_life', color: 'life', id: 'st-Life' },
    { label: 'Escudo', icon: 'k_es', color: 'es', id: 'st-EnergyShield' }, { label: 'Spirit livre', icon: 'k_spirit', color: 'spirit', id: 'st-SpiritUnreserved' }, { label: 'Crítico', icon: 'k_crit', color: 'crit', value: `${fmt(D.base.CritChance, 1)}%` }])
    + `<div class="row worn">${panel('Equipamento', `<div class="doll" id="doll"></div>`, { action: `${D.gear['Weapon 1 Swap'] ? seg('wset', [['1', 'I'], ['2', 'II']], String(state.wset)) : ''}${seg('lens', [['CombinedDPS', 'DPS'], ['TotalEHP', 'Vida efetiva']], state.lens)}` })}
      ${panel('Caminho', D.path.length ? '<div class="plot" id="path"></div><div class="steps" id="steps"></div>' : empty('Nada grátis para ajustar', 'O próximo ganho vem de comprar ou craftar.', button('Ver a fila', { data: 'data-go="upgrades"' })))}</div>`
    + `<div class="row fill" style="grid-template-columns:minmax(0,1fr) minmax(0,2.1fr)">${panel('Resistências', '<div id="resists"></div><div class="attrs" id="attrs"></div>')}${skillPanel()}</div>`,
  run() {
    const doll = $('#doll');
    const light = () => $$('button', doll).forEach(b => {
      const part = held(D.gear[b.dataset.i], state.lens) / (D.base[state.lens] || 1), bar = $('i', b); if (!bar) return;
      bar.style.setProperty('--f', Math.min(1, part)); $('.v', b).textContent = part >= .005 ? `${fmt(part * 100)}%` : ''; $('.v', b).hidden = part < .005;
    });
    const dress = () => { doll.innerHTML = Object.keys(DOLL).map(dollPiece).join(''); light(); };
    const open = slot => { $$('button', doll).forEach(b => b.setAttribute('aria-pressed', b.dataset.i === slot)); openGear(slot); };
    dress();
    if ($('#wset')) onSeg('wset', k => { state.wset = +k; save(); dress(); });
    onSeg('lens', k => { state.lens = k; save(); light(); });
    doll.onclick = e => { const b = e.target.closest('button'); if (b) open(b.dataset.i); };
    doll.onpointermove = e => {
      const runes = detailOf(D.gear[e.target.closest('button')?.dataset.i] || {}).runes;
      if (runes.length) showTip(e, `<b>${plural(runes.length, 'runa')}</b>${runes.map(runeRow).join('')}`); else hideTip();
    };
    doll.onpointerleave = hideTip;
    if (innerWidth > 1180) open(swapped('Weapon 1'));

    const points = [{ ...D.base, title: 'Hoje', why: 'como está no Path of Building' }, ...D.path.map(p => ({ ...p, ...actionText(D.actions[p.action]) }))];
    let shown = Object.fromEntries(STAT_IDS.map(k => [k, 0])), step = -1, chart;
    $('#resists').innerHTML = ELEMENTS.map(([, l, c]) => `<div class="mrow" style="grid-template-columns:42px minmax(0,1fr) 40px"><span>${l}</span>${meter(0, { color: color(c), mark: RESIST_CAP / 80 })}<b></b></div>`).join('');
    const walk = i => {
      const now = points[i], from = { ...shown }; step = i;
      if (chart) { chart.on = i; chart.draw(); }
      roll(0, 1, k => { if (step !== i || !$('#st-Life')) return; STAT_IDS.forEach(s => { shown[s] = from[s] + (now[s] - from[s]) * k; $(`#st-${s}`).textContent = s === 'SpiritUnreserved' ? sgn(Math.round(shown[s])) : fmt(shown[s]); }); });
      $('#st-SpiritUnreserved').className = now.SpiritUnreserved < 0 ? 'no' : '';
      $$('#steps .li').forEach((b, j) => { b.setAttribute('aria-pressed', j === i); $('.chk', b).classList.toggle('on', j <= i); });
      $$('#resists .mrow').forEach((row, j) => { const v = now[`${ELEMENTS[j][0]}Resist`], b = $('b', row); $('.meter', row).style.setProperty('--f', Math.max(0, Math.min(1, v / 80))); b.textContent = `${fmt(v)}%`; b.className = v < RESIST_CAP ? 'no' : ''; });
      const top = Math.max(...ATTR.flatMap(([k]) => [now[k], now[`Req${k}`]])) * 1.05;
      $('#attrs').innerHTML = ATTR.map(([k, l, c]) => { const have = now[k], need = now[`Req${k}`]; return `<div data-tip="${esc(tip(l, `você tem ${fmt(have)}`, `gemas e itens pedem ${fmt(need)}`))}"><span class="m">${l}</span><p><b class="${have < need ? 'no' : ''}">${fmt(have)}</b> <span class="d">de ${fmt(need)}</span></p>${meter(have / top, { color: color(c), mark: need / top })}</div>`; }).join('');
    };
    if (D.path.length) {
      $('#steps').innerHTML = points.map((p, i) => { const by = i ? Math.round(p.CombinedDPS - points[i - 1].CombinedDPS) : 0, spirit = i ? Math.round(p.SpiritUnreserved - points[i - 1].SpiritUnreserved) : 0; return `<button type="button" class="li" data-i="${i}">${check(false)}<span class="t2" title="${esc(p.why || '')}">${esc(p.title)}</span><span class="r">${fmt(p.CombinedDPS)}</span><span class="r">${by ? signed(by) : spirit ? `${signed(spirit)}` : ''}${!by && spirit ? glyph('k_spirit').replace('class="g"', 'class="g" style="display:inline;width:13px;height:13px;color:var(--spirit);vertical-align:-2px"') : ''}</span></button>`; }).join('');
      chart = lineChart('path', { labels: points.map((_, i) => i ? String(i) : 'Hoje'), values: points.map(p => p.CombinedDPS), on: 0, dots: true, pick: walk, tip: i => [points[i].title, [`${fmt(points[i].CombinedDPS)} de DPS`, `${fmt(points[i].TotalEHP)} de vida efetiva`]] });
      $('#steps').onclick = e => { const b = e.target.closest('.li'); if (b) walk(+b.dataset.i); };
    }
    walk(0);
  }
};
