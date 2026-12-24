const LAB_ROWS = [['DPS', 'CombinedDPS'], ['Vida efetiva', 'TotalEHP'], ['Vida', 'Life'], ['Escudo', 'EnergyShield'], ...ELEMENTS.map(([k, l]) => [l, `${k}Resist`, true])];
const LAB = { result: null, seq: 0, timer: 0 };
/* drops the measure on screen and the one on its way */
function forgetLab() { clearTimeout(LAB.timer); LAB.seq++; LAB.result = null; }
const SLOTS_OF = [[/^Gloves/, 'Gloves'], [/^Boots/, 'Boots'], [/^Helmets/, 'Helmet'], [/^Body Armours/, 'Body Armour'], [/^Amulets/, 'Amulet'], [/^Rings/, 'Ring 1', 'Ring 2', 'Ring 3'], [/^Belts/, 'Belt'], [/^(Quivers|Shields|Foci|Bucklers)/, 'Weapon 2', 'Weapon 2 Swap'], [/^Charms/, 'Charm 1', 'Charm 2', 'Charm 3'], [/^Life Flasks/, 'Flask 1'], [/^Mana Flasks/, 'Flask 2'], [/^(Bows|Crossbows|Quarterstaves|Staves|Wands|Sceptres|Spears|Talismans|Flails|(One|Two) Hand|Claws|Daggers)/, 'Weapon 1', 'Weapon 2', 'Weapon 1 Swap', 'Weapon 2 Swap']];
/* the slot stays when the item fits it */
function slotFor(text, slot) {
  const kind = text.match(/^Item Class: (.+)$/m)?.[1], fits = SLOTS_OF.find(([test]) => kind && test.test(kind))?.slice(1) || [];
  return fits.includes(slot) ? slot : fits.find(s => D.gear[s]) || slot;
}
const freshLab = () => ({ on: [], mods: '', slot: Object.keys(D.gear)[0] || 'Weapon 1', item: '', from: '', to: '', gem: mainGem().level, level: D.char.level });
function labChanges() {
  const l = state.lab, out = l.on.map(i => D.actions[i]?.apply).filter(Boolean);
  if (l.mods.trim()) out.push({ mods: l.mods.trim() });
  if (l.item.trim()) out.push({ items: { [l.slot]: l.item.trim() } });
  if (l.from && l.to) out.push({ swap: [l.from, l.to] });
  if (l.gem !== mainGem().level) out.push({ gemLevel: l.gem });
  if (l.level !== D.char.level) out.push({ level: l.level });
  return out;
}

function labResult(now, { busy, error } = {}) {
  const base = D.base, r = now || base;
  const spirit = r.SpiritUnreserved, short = ATTR.filter(([k]) => r[k] < r[`Req${k}`]).map(([k]) => `${fmt(r[`Req${k}`] - r[k])} de ${ATTRIBUTE_NAMES[k]}`);
  const warnings = [spirit < 0 && `Falta Spirit: ${fmt(-spirit)} a mais do que você tem.`, short.length && `Faltam ${LIST.format(short)}.`, r.misfits && `Este item não cabe em ${LIST.format(r.misfits.map(slotName))}. Escolha o espaço certo.`, r.unread && `O Path of Building não entendeu ${LIST.format(r.unread.map(quoted))}. Escreva o mod em inglês, como no jogo.`].filter(Boolean);
  return LAB_ROWS.map(([l, k, points]) => {
    const by = Math.round(r[k] - base[k]), part = base[k] ? by / Math.abs(base[k]) : 0, unit = points ? '%' : '';
    return `<div class="ba"><span class="m">${l}</span><span class="r d">${fmt(base[k])}${unit}</span><span class="r b">${fmt(r[k])}${unit}</span><span class="dv${by ? '' : ' zero'}"><i style="--w:${Math.min(1, Math.abs(part) / .3) * 50}%;${by < 0 ? 'right:50%' : 'left:50%'};background:var(--${by < 0 ? 'no' : 'ok'})"></i></span><span class="r">${by ? signed(points ? by : part * 100, points ? 0 : 1, points ? ' pts' : '%') : '<span class="d" aria-label="igual">–</span>'}</span></div>`;
  }).join('') + `<p class="note ${error ? 'no' : busy ? 'd' : warnings.length ? 'wa' : 'ok'}" role="status">${error ? esc(error) : busy ? 'Calculando…' : esc(warnings.join(' ')) || 'Cabe tudo: Spirit e atributos fecham.'}</p>`;
}

PAGES.lab = {
  title: 'E se',
  top: () => `<span class="d t2">Teste antes de gastar</span><span class="sp"></span>${button('Desfazer tudo', { data: 'id="lab-reset"' })}`,
  html() {
    const l = state.lab, gem = mainGem(), acts = D.actions.map((a, i) => [a, i]).filter(([a]) => a.apply), top = D.gemLevels.at(-1).level;
    const mods = [...D.mods].sort((a, b) => b.dps - a.dps), swapTo = labSwapTargets();
    return stats([{ label: 'DPS', icon: 'k_dps', color: 'ac', id: 'lab-0' }, { label: 'Vida efetiva', icon: 'k_ehp', color: 'plain', id: 'lab-1' }, { label: 'Vida', icon: 'k_life', color: 'life', id: 'lab-2' }, { label: 'Escudo', icon: 'k_es', color: 'es', id: 'lab-3' }, { label: 'Spirit livre', icon: 'k_spirit', color: 'spirit', id: 'lab-4' }])
      + `<div class="row" style="grid-template-columns:minmax(0,1fr) minmax(0,1.15fr)"><div class="stack">${acts.length ? panel('Mudanças', `<div id="lab-acts">${acts.map(([a, i]) => { const t = actionText(a); return `<button type="button" class="li two" role="switch" aria-checked="${l.on.includes(i)}" data-a="${i}" style="grid-template-columns:28px minmax(0,1fr) 34px">${actionIcon(a)}<span class="t2"><span class="b">${esc(t.title)}</span><span class="m">${esc(t.why)}</span></span><span class="swt"><i></i></span></button>`; }).join('')}</div>`, { flush: true }) : ''}
        ${panel('Níveis', `<div class="form"><div class="field"><span class="m">${esc(gem.name)}<b id="lab-gem-n">${l.gem}</b></span>${slider('lab-gem', { min: D.gemLevels[0].level, max: top, value: l.gem, label: `Nível de ${esc(gem.name)}` })}</div><div class="field"><span class="m">Personagem<b id="lab-level-n">${l.level}</b></span>${slider('lab-level', { min: D.levels[0].level, max: 100, value: l.level, label: 'Nível do personagem' })}</div></div>`, { fill: true })}</div>
        ${panel('Antes e depois', '<div id="lab-out"></div>')}</div>
      <div class="row fill" style="grid-template-columns:minmax(0,1fr) minmax(0,1.15fr)">${panel('Trocar peças', `<div class="form"><div class="field"><span class="m">Tirar o suporte</span>${select('lab-from', labSwapSources(), l.from, { label: 'Suporte que sai', full: true })}</div><div class="field"><span class="m">Pôr no lugar</span>${select('lab-to', swapTo, l.to, { label: 'Suporte que entra', full: true })}</div>
          <div class="field wide"><span class="m">Trocar o item de</span>${select('lab-slot', labSlots(), l.slot, { label: 'Espaço do item', full: true })}${area('lab-item', { value: l.item, placeholder: 'Cole o texto do item', label: 'Texto do item' })}</div>
          <div class="field wide"><span class="m">Somar mods, um por linha</span>${area('lab-mods', { value: l.mods, placeholder: '30% increased Attack Speed', label: 'Mods' })}</div></div>`)}
        ${panel('Qual mod rende mais em você', `<div id="lab-best">${mods.map(m => { const gain = pct(m.dps, D.base.CombinedDPS); return `<button type="button" class="mrow" data-mod="${esc(m.mod)}" style="grid-template-columns:18px minmax(0,300px) minmax(0,1fr) 52px">${modGlyph(m.mod)}<span class="t2 Mexplicit">${esc(m.mod)}</span>${meter(gain / Math.max(.1, pct(mods[0].dps, D.base.CombinedDPS)))}<b class="${gain > 0 ? 'ok' : 'd'}">${sgn(gain, 1)}%</b></button>`; }).join('')}</div>`)}</div>`;
  },
  run() {
    const l = state.lab; let shown = ['CombinedDPS', 'TotalEHP', 'Life', 'EnergyShield', 'SpiritUnreserved'].map(k => D.base[k]);
    const paint = (now, status = {}) => {
      const r = now || D.base, keys = ['CombinedDPS', 'TotalEHP', 'Life', 'EnergyShield', 'SpiritUnreserved'];
      if (!$('#lab-out')) return;
      $('#lab-out').innerHTML = labResult(now, status);
      keys.forEach((k, i) => { const box = $(`#lab-${i}`), from = shown[i], by = Math.round(r[k] - D.base[k]); shown[i] = r[k]; roll(from, r[k], v => { box.textContent = k === 'SpiritUnreserved' ? sgn(Math.round(v)) || '0' : fmt(v); }); box.nextElementSibling.innerHTML = by ? signed(by) : ''; if (k === 'SpiritUnreserved') box.className = r[k] < 0 ? 'no' : ''; });
    };
    const measure = () => {
      save(); clearTimeout(LAB.timer); paintCards();
      const seq = ++LAB.seq, changes = labChanges();
      if (!changes.length) { LAB.result = null; return paint(null); }
      paint(LAB.result, { busy: true });
      LAB.timer = setTimeout(async () => {
        try {
          const [now] = await api.calc([scenarioJob(changes)]);
          if (seq !== LAB.seq) return;
          if (now.error) return paint(LAB.result, { error: errorText(now.error) });
          LAB.result = now; paint(now);
        } catch (e) { if (seq === LAB.seq) paint(LAB.result, { error: errorText(e) }); }
      }, 350);
    };
    $('#lab-acts')?.addEventListener('click', e => {
      const b = e.target.closest('.li'); if (!b) return;
      const i = +b.dataset.a, on = !l.on.includes(i); l.on = on ? [...l.on, i].sort((a, z) => a - z) : l.on.filter(x => x !== i); b.setAttribute('aria-checked', on); measure();
    });
    onSlide('lab-gem', v => { l.gem = v; $('#lab-gem-n').textContent = v; measure(); });
    onSlide('lab-level', v => { l.level = v; $('#lab-level-n').textContent = v; measure(); });
    onSelect('lab-from', labSwapSources(), k => { l.from = k; measure(); });
    onSelect('lab-to', labSwapTargets(), k => { l.to = k; measure(); });
    onSelect('lab-slot', labSlots(), k => { l.slot = k; measure(); });
    onArea('lab-item', v => {
      const slot = slotFor(v, l.slot); l.item = v;
      if (slot !== l.slot) { l.slot = slot; const box = $('#lab-slot'); box.dataset.value = slot; $('span', box).textContent = labSlots().find(o => o[0] === slot)[1]; }
      measure();
    });
    onArea('lab-mods', v => { l.mods = v; measure(); });
    $('#lab-best').onclick = e => { const b = e.target.closest('[data-mod]'); if (!b) return; const lines = l.mods.split('\n').filter(x => x.trim()), mod = b.dataset.mod; l.mods = (lines.includes(mod) ? lines.filter(x => x !== mod) : [...lines, mod]).join('\n'); const box = $('#lab-mods'); box.value = l.mods; box.dispatchEvent(new Event('input')); };
    $('#lab-reset').onclick = () => { state.lab = freshLab(); forgetLab(); save(); paintCards(); go('lab'); };
    LAB.result ? paint(LAB.result) : paint(null); if (labChanges().length) measure();
  }
};
const labSwapSources = () => [['', 'Nenhum'], ...mainGroup().gems.slice(1).map(g => [g.name, g.name])];
const labSwapTargets = () => { const used = new Set(mainGroup().gems.map(g => g.name)); return [['', 'Nenhum'], ...[...new Set([...D.swaps.map(s => s.to), ...D.supports.map(s => s.name), state.lab.to].filter(Boolean))].filter(n => !used.has(n)).map(n => [n, n])]; };
const labSlots = () => Object.keys(D.gear).map(s => [s, `${slotName(s)}: ${D.gear[s].name}`]);
