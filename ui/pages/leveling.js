const GUIDE_STEPS = [['globe', 'Baixe no Mobalytics', 'Abra o guia e clique em Download Build File.'], ['folder', 'Envie os arquivos', 'Se vier zipado, extraia antes. Selecione todos os .build de uma vez, um por etapa.'], ['refresh', 'Confira e guarde', 'O app mostra as etapas antes de guardar e mede cada uma com o seu personagem.']];
const guideSteps = () => `<ul class="facts3">${GUIDE_STEPS.map(([icon, title, text]) => `<li>${glyph(icon)}<span><b class="b">${title}</b><br><span class="m">${text}</span></span></li>`).join('')}</ul>`;
const NO_GUIDE = () => `<div class="void first" style="text-align:left;justify-items:start"><h2>Você ainda não segue um guia</h2><p>Com um guia do planner do jogo, o app mostra o que falta em cada etapa e mede cada árvore com o seu equipamento.</p>${guideSteps()}<div class="acts">${button('Enviar arquivos', { icon: 'import', kind: 'pri', data: 'data-guide' })}${button('Builds guardados', { icon: 'book', data: 'data-go="library"' })}</div></div>`;

const missingOf = (from, to) => { const has = new Set(to); return from.filter(id => !has.has(id)); };
/* the stage whose tree is closest to the one of the character */
const reachedStage = () => { const apart = D.stages.map(s => { const plan = D.tree.plans[s.name] || []; return missingOf(plan, D.tree.mine).length + missingOf(D.tree.mine, plan).length; }); return apart.indexOf(Math.min(...apart)); };
const pickedStage = () => stageAt(state.stage) || D.stages[Math.max(0, reachedStage())];

function stageItems(stage) {
  return stage.slots.map(s => {
    const slot = /^(Flask|Charm)1$/.test(s.inventory_id) ? `${s.inventory_id.slice(0, 5)} ${(Number(s.slot_x) || 0) + 1}` : INVENTORY[s.inventory_id], [base, ...mods] = (s.additional_text || '').split('\n');
    return slot && { slot, name: cleanName(s.unique_name || base || slotName(slot)), base, rarity: s.unique_name ? 'Unique' : 'Rare', mods: mods.map(m => m.replace(/^\d+\.\s*/, '')), trade: s.trade, from: s.level_interval?.[0] || 0 };
  }).filter(Boolean);
}
const sameItem = item => { const mine = D.gear[item.slot]; return !!mine && (mine.name === item.name || item.rarity !== 'Unique' && mine.base === item.name); };
/* skills of the stage, the main one first, with what the character still lacks */
function stageSkills(stage) {
  const owned = new Map(D.groups.map(g => [g.gems[0].name, new Set(g.gems.map(x => x.name))]));
  return stage.skills.map(s => ({ ...s, has: owned.has(s.name), supports: s.supports.map(name => ({ name, has: !!owned.get(s.name)?.has(name) })) }))
    .map(s => ({ ...s, lack: (s.has ? 0 : 1) + s.supports.filter(x => !x.has).length })).sort((a, b) => (b.name === mainGem().name) - (a.name === mainGem().name) || !!b.lack - !!a.lack);
}
const nodeSprite = (id, size) => `<i class="spr" data-node-art="${id}" style="width:${size}px;height:${size}px"></i>`;

PAGES.leveling = {
  title: 'Trilha', need: needTree,
  top: () => (D.plan ? `<span class="m t2">${esc(D.plan.title)}, ${byAuthor(D.plan)}</span><span class="sp"></span>${outLink(D.plan.link, 'Abrir o guia', 'gh')}${button('Trocar de guia', { icon: 'book', kind: 'gh', data: 'data-go="library"' })}` : '<span class="sp"></span>') + referencesButton(),
  html() {
    if (!D.plan || !D.stages.length) return NO_GUIDE();
    const at = reachedStage(), stage = pickedStage(), skills = stageSkills(stage), items = stageItems(stage), lacking = missingOf(D.tree.plans[stage.name] || [], D.tree.mine), notables = lacking.filter(id => T.nodes[id] && T.nodes[id][2] !== 'small' && T.nodes[id][3]);
    const need = D.attributes.stages.find(s => s.name === stage.name)?.max || {}, same = items.filter(sameItem).length, short = ATTR.filter(([k]) => need[k] > D.attributes.current[k]);
    return panel('Etapas do guia', `<div class="trk" id="stages">${D.stages.map((s, i) => `<button type="button" data-stage="${esc(s.name)}" class="${i < at ? 'done' : i === at ? 'here' : ''}" aria-pressed="${s === stage}"><i></i><span class="b">${esc(stageName(s.name))}</span><span class="m">${i === at ? 'você está aqui, ' : ''}${s.points} pontos</span><span class="aim">${glyph('k_dps')}<b class="b">${fmt(s.dps)}</b> ${signed(pct(s.dps, D.base.CombinedDPS), 1, '%')}</span></button>`).join('')}</div><p class="m" style="margin-top:10px">O DPS de cada etapa usa a árvore dela com as suas gemas e o seu equipamento.</p>`)
      + `<div class="row way" style="grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);align-items:start">${panel('Gemas da etapa', skills.map(s => `<button type="button" class="sgem" data-go="gems">${gemPic(s.name)}<span><p>${esc(s.name)}</p><small>${!s.has ? '<span class="wa">falta engastar</span>' : s.lack ? `falta ${esc(LIST.format(s.supports.filter(x => !x.has).map(x => x.name)))}` : '<span class="ok">igual ao guia</span>'}</small></span><span class="sup">${s.supports.map(x => `<span data-tip="${esc(tip(x.name, x.has ? 'você já usa' : 'falta'))}"><span class="gm s${x.has ? '' : ' off'}">${gemPic(x.name)}${x.has ? `<span class="ck">${glyph('check')}</span>` : ''}</span></span>`).join('')}</span></button>`).join(''), { flush: true, icon: 'm_level' })}
        ${items.length ? panel('Itens, o seu e o do guia', `<div id="wanted">${items.map((it, i) => { const mine = D.gear[it.slot], ok = sameItem(it); return `<button type="button" class="li pair" data-i="${i}" aria-pressed="false">${itemPic(mine?.name, mine?.base)}${glyph('right')}${itemPic(it.name)}<span class="t2"><span class="${it.rarity}">${esc(it.name)}</span><br><span class="m" style="font-size:12px">${esc(slotName(it.slot))}</span></span>${ok ? it.rarity === 'Unique' ? tag('check', 'já usa', 'ok') : tag('', 'mesma base') : it.from > D.char.level ? tag('lock', `nível ${it.from}`, 'wa') : '<span></span>'}</button>`; }).join('')}</div>`, { flush: true, icon: 'm_arm', action: `<span class="m" style="padding-right:6px">${same} de ${items.length} no lugar</span>` }) : ''}
        <div class="stack">${panel('Árvore', lacking.length ? `<p><b class="b">${plural(lacking.length, 'ponto')}</b> <span class="m">a alocar${notables.length ? ', com estes notáveis' : ', só passivas pequenas'}</span></p><div style="margin-top:8px">${notables.slice(0, 4).map(id => `<div class="nd ndi">${nodeSprite(id, 34)}<span><p>${esc(T.nodes[id][3])}</p><small class="t2">${esc(T.nodes[id][4][0] || '')}</small></span></div>`).join('')}</div>` : tag('k_check', 'Igual à do guia', 'ok'), { icon: 'k_node', action: button('Ver na árvore', { kind: 'gh', data: 'data-go="tree"' }) })}
        ${short.length ? panel('Atributos que as gemas e itens do guia pedem', ATTR.map(([k, l, c, icon]) => `<div class="mrow" style="grid-template-columns:18px 90px minmax(0,1fr) auto">${tinted(icon, c)}<span>${l}</span>${meter(D.attributes.current[k] / Math.max(need[k] || 1, D.attributes.current[k]), { color: color(c) })}<span class="r">${need[k] > D.attributes.current[k] ? `<b class="wa">faltam ${fmt(need[k] - D.attributes.current[k])}</b>` : '<span class="ok">ok</span>'}</span></div>`).join(''), { icon: 'm_attr' }) : ''}</div></div>`;
  },
  run() {
    if (!D.plan || !D.stages.length) return;
    const items = stageItems(pickedStage());
    paintNodeArt();
    $('#stages').onclick = e => { const b = e.target.closest('button'); if (b) { state.stage = state.treeStage = b.dataset.stage; save(); go('leveling'); } };
    if (items.length) onPick('wanted', i => { const it = items[i]; openSide(slotName(it.slot), itemSheet({ ...it, base: '' }, { actions: outLink(it.trade, 'Buscar no trade', 'pri') + wishButton() })); $('#side [data-wish]').onclick = () => saveWish(guideWish(it, pickedStage())); });
  }
};
