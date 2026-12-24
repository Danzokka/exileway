const NO_GUIDE = () => `<div class="void"><b>Você ainda não segue um guia</b><p>Com um guia do planner do jogo, o app mostra o que falta em cada etapa e mede cada árvore com o seu equipamento.</p>
  <ol style="display:grid;gap:6px;text-align:left"><li>1. No Mobalytics, abra o guia e clique em Download Build File.</li><li>2. Ponha o arquivo em Documentos, My Games, Path of Exile 2, BuildPlanner.</li><li>3. Volte aqui e recalcule.</li></ol>
  <div class="acts">${button('Recalcular', { icon: 'refresh', kind: 'pri', data: 'data-recalc' })}${button('Escolher guia', { data: 'data-go="settings"' })}</div></div>`;

const missingOf = (from, to) => { const has = new Set(to); return from.filter(id => !has.has(id)); };
/* the stage whose tree is closest to the one of the character */
const reachedStage = () => { const apart = D.stages.map(s => { const plan = D.tree.plans[s.name] || []; return missingOf(plan, D.tree.mine).length + missingOf(D.tree.mine, plan).length; }); return apart.indexOf(Math.min(...apart)); };
const pickedStage = () => stageAt(state.stage) || D.stages[Math.max(0, reachedStage())];

function stageItems(stage) {
  return stage.slots.map(s => {
    const slot = /^(Flask|Charm)1$/.test(s.inventory_id) ? `${s.inventory_id.slice(0, 5)} ${(Number(s.slot_x) || 0) + 1}` : INVENTORY[s.inventory_id], [base, ...mods] = (s.additional_text || '').split('\n');
    return slot && { slot, name: cleanName(s.unique_name || base || slotName(slot)), rarity: s.unique_name ? 'Unique' : 'Rare', mods: mods.map(m => m.replace(/^\d+\.\s*/, '')), trade: s.trade };
  }).filter(Boolean);
}
function stageGaps(stage) {
  const owned = new Map(D.groups.map(g => [g.gems[0].name, new Set(g.gems.map(x => x.name))])), nodes = missingOf(D.tree.plans[stage.name] || [], D.tree.mine);
  const named = nodes.map(id => T.nodes[id]).filter(n => n && n[2] !== 'small' && n[3]).map(n => n[3]), out = [];
  if (nodes.length) out.push({ icon: `<span class="big">${glyph('k_node')}</span>`, title: `Alocar ${plural(nodes.length, 'ponto')}`, text: named.slice(0, 3).join(', ') || 'Só passivas pequenas', to: 'tree' });
  for (const skill of stage.skills) {
    const has = owned.get(skill.name), lack = skill.supports.filter(s => !has?.has(s));
    if (!has) out.push({ icon: gemPic(skill.name), title: `Engastar ${skill.name}`, text: skill.supports.length ? `Com ${LIST.format(skill.supports)}` : 'Sem suportes', to: 'gems' });
    else if (lack.length) out.push({ icon: gemPic(skill.name), title: skill.name, text: `Falta ${LIST.format(lack)}`, to: 'gems' });
  }
  const need = D.attributes.stages.find(s => s.name === stage.name)?.max || {}, short = ATTR.filter(([k]) => need[k] > D.attributes.current[k]).map(([k]) => `${fmt(need[k] - D.attributes.current[k])} de ${ATTRIBUTE_NAMES[k]}`);
  if (short.length) out.push({ icon: `<span class="big">${glyph('m_attr')}</span>`, title: 'Subir atributos', text: `Faltam ${LIST.format(short)}`, to: 'gear' });
  return out;
}

PAGES.leveling = {
  title: 'Trilha', need: needTree,
  top: () => D.plan ? `<span class="d t2">${esc(D.plan.title)}, de ${esc(D.plan.author)}</span><span class="sp"></span>${outLink(D.plan.link, 'Abrir o guia', 'gh')}${button('Trocar de guia', { data: 'data-go="settings"' })}` : '<span class="sp"></span>',
  html() {
    if (!D.plan || !D.stages.length) return NO_GUIDE();
    const at = reachedStage(), stage = pickedStage(), gaps = stageGaps(stage), items = stageItems(stage), points = missingOf(D.tree.plans[stage.name] || [], D.tree.mine).length;
    return stats([
      { label: 'Etapa atual', value: `${at + 1} de ${D.stages.length}`, icon: 'k_check', color: 'ac' }, { label: 'DPS da etapa', value: fmt(stage.dps), note: signed(pct(stage.dps, D.base.CombinedDPS), 0, '%'), icon: 'k_dps', color: 'ac' },
      { label: 'Vida da etapa', value: fmt(stage.life), note: signed(stage.life - D.base.Life), icon: 'k_life', color: 'life' }, { label: 'Pontos a alocar', value: fmt(points), icon: 'k_node', color: 'plain' }, { label: 'Nível', value: D.char.level, icon: 'k_up', color: 'ok' }])
      + panel('Etapas do guia', `<div class="trk" id="stages">${D.stages.map((s, i) => `<button type="button" data-stage="${esc(s.name)}" class="${i < at ? 'done' : i === at ? 'here' : ''}" aria-pressed="${s === stage}"><i>${i < at ? glyph('check') : ''}</i><span class="b">${esc(stageName(s.name))}</span><span class="m">${s.points} pontos${i === at ? ', você está aqui' : ''}</span><span>${fmt(s.dps)} <span class="d">DPS com as suas gemas</span></span></button>`).join('')}</div>`)
      + `<div class="row fill" style="grid-template-columns:minmax(0,1.3fr) minmax(0,1fr)">${panel('Falta para esta etapa', gaps.length ? `<div>${gaps.map(g => `<button type="button" class="li two" data-go="${g.to}" style="grid-template-columns:28px minmax(0,1fr)">${g.icon}<span class="t2"><span class="b">${esc(g.title)}</span><span class="m">${esc(g.text)}</span></span></button>`).join('')}</div>` : empty('Etapa completa', 'Árvore, gemas e atributos batem com o guia.'), { flush: true })}
        <div class="stack">${panel('Vida efetiva por nível', '<div class="plot" id="by-level"></div>', { fill: true })}${items.length ? panel('Itens do guia', `<div id="wanted">${items.map((it, i) => `<button type="button" class="li" data-i="${i}" aria-pressed="false" style="grid-template-columns:28px minmax(0,1fr) auto">${itemPic(it.name)}<span class="t2 ${it.rarity}">${esc(it.name)}</span><span class="d">${esc(slotName(it.slot))}</span></button>`).join('')}</div>`, { flush: true }) : ''}</div></div>`;
  },
  run() {
    if (!D.plan || !D.stages.length) return;
    const stage = pickedStage(), items = stageItems(stage), levels = D.levels;
    $('#stages').onclick = e => { const b = e.target.closest('button'); if (b) { state.stage = state.treeStage = b.dataset.stage; save(); go('leveling'); } };
    lineChart('by-level', { labels: levels.map(l => String(l.level)), values: levels.map(l => l.TotalEHP), tip: i => [`Nível ${levels[i].level}`, [`${fmt(levels[i].TotalEHP)} de vida efetiva`, `${fmt(levels[i].Life)} de vida`]] });
    if (items.length) onPick('wanted', i => { const it = items[i]; openSide(slotName(it.slot), itemSheet({ ...it, base: '' }, { actions: outLink(it.trade, 'Buscar no trade', 'pri') })); });
  }
};
