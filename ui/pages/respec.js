/* troca de build: o caminho da árvore do personagem até a de um build guardado, com cada etapa medida */
const RESPEC = { id: '', stage: null, of: '', plan: null, error: '', now: [], failed: '', running: false, held: false };
const RESPEC_STATS = [['CombinedDPS', 'DPS'], ['TotalEHP', 'Vida efetiva']];
/* quedas menores que isto são ruído do arredondamento */
const RESPEC_NOISE = .5;
const poolName = pool => ({ 0: 'Pontos comuns', ascendancy: 'Ascendência' })[pool] || `Conjunto de armas ${pool}`;

function openRespec(id, stage = null) { Object.assign(RESPEC, { id, stage, plan: null }); go('respec'); }

/* `now` é o de hoje seguido das etapas; as que ainda não foram medidas ficam vazias */
function deepestDrops(now) {
  return RESPEC_STATS.map(([stat, name]) => {
    const falls = now.map((r, at) => ({ at, by: r ? pct(r[stat], now[0]?.[stat]) : 0 })), worst = falls.reduce((a, b) => b.by < a.by ? b : a, { at: 0, by: 0 });
    return { stat, name, ...worst };
  }).filter(d => d.by < -RESPEC_NOISE);
}
/* o que piora em relação a hoje e trava ou expõe o personagem nesta etapa */
const respecAlerts = (r, base) => { const was = Object.fromEntries(alerts(base).map(a => [a.short, a.by])); return alerts(r).filter(a => !(a.by <= was[a.short])); };

/* o que falta antes de gastar; `end` é o personagem com a árvore final, quando ela já foi medida */
function respecBlocks(plan, base, end) {
  const { needs, points = {}, steps } = plan, after = end || base, short = {};
  steps.forEach(s => { if (s.short) short[s.pool] = (short[s.pool] || 0) + s.short; });
  const reach = k => end ? `${fmt(base[k])} hoje e ${fmt(end[k])} com a árvore final` : `${fmt(base[k])} hoje`;
  return [
    ...ATTR.filter(([k]) => needs.attributes[k].need > after[k]).map(([k, l, , icon]) => [icon, `${l}: faltam ${fmt(needs.attributes[k].need - after[k])}`, `${needs.attributes[k].what ? esc(needs.attributes[k].what) : 'A soma dos suportes'} pede ${fmt(needs.attributes[k].need)}. Com o seu equipamento, você tem ${reach(k)}.`]),
    ...needs.levels.map(n => ['lock', `${esc(n.what)} pede nível ${fmt(n.level)}`, `Você está no ${D.char.level}.`]),
    needs.spirit > after.Spirit && ['k_spirit', `Spirit: faltam ${fmt(needs.spirit - after.Spirit)}`, `As skills do build reservam ao menos ${fmt(needs.spirit)}, sem contar os suportes. Você tem ${reach('Spirit')}.`],
    ...Object.entries(short).map(([pool, n]) => ['k_node', `${poolName(pool)}: ${n === 1 ? 'falta 1 ponto' : `faltam ${fmt(n)} pontos`}`, 'O build usa mais pontos do que a sua árvore. Confira no jogo se você tem pontos livres.']),
    points.unreachable?.length && ['k_node', `${plural(points.unreachable.length, 'ponto')} sem ligação`, 'Não há caminho até eles a partir do começo da sua classe. O build pode usar um jewel que você não tem. Eles ficam fora do plano.'],
    points.other_ascendancy?.length && ['k_node', 'O build usa outra ascendência', `${plural(points.other_ascendancy.length, 'ponto')} dela fora do plano, que mantém a sua ascendência.`],
    points.unknown && ['warn', `${plural(points.unknown, 'passiva')} que o Path of Building não conhece`, 'O build pode ser de outra versão do jogo. Elas ficam fora do plano.']
  ].filter(Boolean);
}

/* gemas e itens do build que o personagem não usa hoje */
function respecLacks(plan) {
  const gems = stageSkills(plan).filter(s => s.lack).map(s => `<div class="vch">${gemPic(s.name)}<span><p>${esc(s.name)}</p><small>${s.has ? '' : 'falta a gema'}${!s.has && s.supports.length ? ', com ' : s.has ? 'falta ' : ''}${esc(LIST.format(s.supports.filter(x => !x.has).map(x => x.name)))}</small></span><span></span></div>`);
  const items = stageItems(plan).filter(it => !sameItem(it)).map(it => `<div class="vch">${itemPic(it.name)}<span><p class="${it.rarity}">${esc(it.name)}</p><small>${esc([slotName(it.slot), ...it.mods].join(', '))}</small></span><span></span></div>`);
  return changeGroup('Gemas e suportes que faltam', gems) + changeGroup('Itens que faltam', items);
}

const respecCell = (r, stat) => { const by = pct(r[stat], RESPEC.now[0][stat]); return `<b class="b">${fmt(r[stat])}</b> <small>${Math.abs(by) < RESPEC_NOISE ? '<span class="d">igual</span>' : signed(by, 1, '%')}</small>`; };
function respecRow(s, i) {
  const r = RESPEC.now[i + 1], base = RESPEC.now[0], lowest = deepestDrops(RESPEC.now).filter(d => d.at === i + 1);
  const counts = [s.remove.length && `tirar ${s.remove.length}`, s.add.length && `pôr ${s.add.length}`].filter(Boolean).join(', ');
  const marks = r ? lowest.map(d => tag('warn', `maior queda de ${d.stat === 'CombinedDPS' ? 'DPS' : 'vida efetiva'}`, 'wa')).join('') + respecAlerts(r, base).map(a => tag(a.icon, a.text, 'wa')).join('') : '';
  return `<button type="button" class="li rsp" data-i="${i}" aria-pressed="false"><span><b class="b">Etapa ${i + 1}</b><small class="m">${poolName(s.pool)}: ${counts}${s.short ? `, ${plural(s.short, 'ponto')} a mais` : ''}</small></span>${r ? RESPEC_STATS.map(([k, l]) => `<span class="r">${respecCell(r, k)}<small class="m">${l}</small></span>`).join('') : '<span class="r m rspw">sem medir</span>'}${marks ? `<span class="acts">${marks}</span>` : ''}</button>`;
}

function respecSummary() {
  const { plan, now, failed, running } = RESPEC, done = plan.steps.filter((_, i) => now[i + 1]).length, all = plan.steps.length, drops = now[0] ? deepestDrops(now) : [];
  const state = failed ? tag('warn', esc(failed), 'no') : done === all && now[0] ? drops.length ? '' : tag('k_check', 'Nenhuma etapa fica abaixo de hoje', 'ok') : running ? `<span class="acts">${busyMark}<span>Medindo, ${done} de ${all}</span></span>` : `<span class="m">Medição parada em ${done} de ${all}</span>`;
  return `${state}${drops.map(d => `<p><b class="b">${d.name}: maior queda na etapa ${d.at}</b>, ${signed(d.by, 1, '%')} em relação a hoje.</p>`).join('')}`;
}
function paintRespec() {
  const list = $('#rsp-list'); if (!list) return;
  const open = $('[aria-pressed=true]', list)?.dataset.i, held = list.contains(document.activeElement) && document.activeElement.dataset.i;
  list.innerHTML = RESPEC.plan.steps.map(respecRow).join('');
  if (open) $(`[data-i="${open}"]`, list)?.setAttribute('aria-pressed', 'true');
  if (held) $(`[data-i="${held}"]`, list)?.focus({ preventScroll: true });
  $('#rsp-state').innerHTML = respecSummary();
  $('#rsp-blocks').innerHTML = respecBlocksHtml();
  const stop = $('#rsp-stop'), left = RESPEC.plan.steps.some((_, i) => !RESPEC.now[i + 1]);
  stop.hidden = !left; $('span', stop).textContent = RESPEC.running && !RESPEC.held ? 'Parar' : 'Continuar';
}
function respecBlocksHtml() {
  const { plan, now } = RESPEC, rows = respecBlocks(plan, now[0] || D.base, now[plan.steps.length]);
  return rows.length ? rows.map(([icon, title, text]) => `<div class="vch"><span class="big wa">${glyph(icon)}</span><span><p>${title}</p><small>${text}</small></span><span></span></div>`).join('') : tag('k_check', 'Nível, atributos, Spirit e pontos dão conta', 'ok');
}

/* uma etapa por pedido: o motor fica livre entre elas, e parar vale na etapa seguinte */
async function measureRespec() {
  if (RESPEC.running) return;
  RESPEC.running = true; RESPEC.failed = '';
  try {
    while (ROUTE.id === 'respec' && !RESPEC.held && RESPEC.plan && !LIVE_ENGINE.collecting) {
      const { plan, now } = RESPEC, all = plan.steps.length;
      // a árvore final vem logo depois da de hoje, porque ela diz o que falta antes de gastar
      const at = !now[0] ? 0 : !now[all] ? all : now.findIndex((r, i) => i && !r); if (at < 0 || !all) break;
      paintRespec();
      const [result] = await api.calc([{ name: 'respec', ...at ? { tree: plan.steps[at - 1].tree } : {} }]);
      if (result.error) throw result.error;
      if (result.loose) throw { message: `A etapa ${at} deixaria ${plural(result.loose.length, 'ponto')} sem ligação. Não siga este plano.` };
      now[at] = result;
    }
  } catch (e) { RESPEC.failed = errorText(e); RESPEC.held = true; }
  RESPEC.running = false;
  if (ROUTE.id === 'respec') paintRespec();
}

const respecNode = ({ id }) => { const n = T.nodes[id]; return `<div class="vch">${n ? nodeSprite(id, 34) : `<span class="big">${glyph('k_node')}</span>`}<span><p>${esc(n?.[3] || 'Passiva')}</p><small>${esc(n ? nodeLines(n).slice(0, 2).join(', ') : '')}</small></span></div>`; };
function openRespecStep(key) {
  const i = +key, s = RESPEC.plan.steps[i], r = RESPEC.now[i + 1], base = RESPEC.now[0];
  const row = ([k, l, icon, c, unit]) => `<div class="ba">${tinted(icon, c)}<span class="t2">${l}</span><span class="v"><span class="d">${fmt(base[k])}${unit || ''} →</span> <b class="b">${fmt(r[k])}${unit || ''}</b></span><span>${Math.round(r[k]) === Math.round(base[k]) ? '<span class="d">igual</span>' : unit == null ? signed(pct(r[k], base[k]), 1, '%') : signed(r[k] - base[k])}</span></div>`;
  openSide(`Etapa ${i + 1}, ${poolName(s.pool).toLowerCase()}`, `${r ? `<section class="sec"><h3>De hoje até aqui</h3>${COMPARED.concat([LAB_ROWS.find(([k]) => k === 'SpiritUnreserved')]).map(row).join('')}</section>` : ''}${section('Tirar primeiro, nesta ordem', s.remove.map(respecNode), s.remove.length)}${section('Depois pôr, nesta ordem', s.add.map(respecNode), s.add.length)}`);
  paintNodeArt($('#side'));
}

const respecOptions = () => RESPEC.plan.stages.map(name => [name, stageName(name)]);
function respecCost({ points, steps }) {
  const out = steps.reduce((n, s) => n + s.remove.length, 0), asc = steps.filter(s => s.pool === 'ascendancy').reduce((n, s) => n + s.remove.length, 0), added = steps.reduce((n, s) => n + s.add.length, 0);
  const notes = [asc && `${plural(asc, 'ponto')} ${asc === 1 ? 'é' : 'são'} da ascendência.`, points.twice && `${plural(points.twice, 'ponto sai e volta', 'pontos saem e voltam')}, para a árvore não se soltar.`, points.spare && `${plural(points.spare, 'ponto seu fica', 'pontos seus ficam')} fora do build: ele usa menos pontos, e tirar esses não ajuda.`, points.undecided && `${plural(points.undecided, 'ponto')} de atributo sem escolha no build ${points.undecided === 1 ? 'entra' : 'entram'} na conta sem somar atributo.`].filter(Boolean);
  return `<p><b class="big2">${plural(out, 'ponto')} a tirar</b></p><p class="m">${plural(added, 'ponto')} a pôr. ${notes.join(' ')}</p><p style="margin-top:8px">O custo em ouro está no jogo: o app ainda não tem a fórmula confirmada.</p>`;
}

PAGES.respec = {
  title: 'Troca de build',
  async need() {
    await needTree(); await needChoices();
    if (!RESPEC.id || !TAURI) return;
    // o personagem mudou desde o último plano, ou é outro build
    const of = `${labKey()}|${RESPEC.id}|${RESPEC.stage}`; if (RESPEC.plan && RESPEC.of === of) return;
    Object.assign(RESPEC, { of, plan: null, error: '', now: [], failed: '', held: false });
    try { const plan = await api.respecPlan(RESPEC.id, RESPEC.stage); if (RESPEC.of === of) RESPEC.plan = plan; } catch (e) { if (RESPEC.of === of) { RESPEC.error = errorText(e); RESPEC.of = ''; } }
  },
  top: () => `${RESPEC.plan ? `<span class="m t2">De ${esc(D.build)} para ${esc(RESPEC.plan.title)}</span>` : ''}<span class="sp"></span>${RESPEC.plan?.stages.length > 1 ? `<span class="m xs">Até a etapa</span>${select('rsp-to', respecOptions(), RESPEC.plan.stage, { label: 'Etapa do build' })}` : ''}${button('Builds guardados', { icon: 'book', kind: 'gh', data: 'data-go="library"' })}`,
  html() {
    const back = button('Builds guardados', { icon: 'book', data: 'data-go="library"' }), { plan } = RESPEC;
    if (RESPEC.error) return empty('Não deu para montar o plano', esc(RESPEC.error), back);
    if (!plan) return empty('Escolha um build guardado', 'O app mostra o caminho da sua árvore até a dele, etapa por etapa, antes de você gastar ouro.', back);
    if (plan.class) return empty('Este build é de outra classe', `Ele é de ${esc(plan.class)}, e o seu personagem é ${esc(D.char.class)}. A árvore começa em outro lugar, e o jogo não troca a classe.`, back);
    const lacks = respecLacks(plan);
    return `<div class="row rsps"><div class="stack">${panel('Antes de gastar', `<div id="rsp-blocks" role="status">${respecBlocksHtml()}</div>`, { icon: 'lock' })}${panel('Custo', respecCost(plan), { icon: 'k_node' })}${lacks ? panel('Gemas e itens', lacks, { icon: 'm_level' }) : ''}</div>
      ${panel('Etapas da árvore', plan.steps.length ? `<div class="in"><p class="m">Cada etapa mantém a árvore ligada e usa as suas gemas e o seu equipamento de hoje. É uma boa ordem, mas pode haver outra melhor.</p><div class="note" id="rsp-state" role="status"></div></div><div id="rsp-list"></div>` : empty('Nada a trocar na árvore', plan.points.spare ? 'Tudo o que o build pede e dá para ligar já está na sua árvore.' : 'As passivas são as mesmas.'), { flush: true, action: plan.steps.length ? button('Parar', { id: 'rsp-stop' }) : '' })}</div>`;
  },
  run() {
    const { plan } = RESPEC; if (!plan) return;
    if (plan.stages.length > 1) onSelect('rsp-to', respecOptions(), stage => openRespec(RESPEC.id, stage));
    if (plan.class || !plan.steps.length) return;
    onPick('rsp-list', openRespecStep);
    $('#rsp-stop').onclick = () => { RESPEC.held = RESPEC.running && !RESPEC.held; paintRespec(); measureRespec(); };
    paintRespec(); measureRespec();
  }
};
