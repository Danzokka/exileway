/* troca de build: o caminho da árvore do personagem até a de um build guardado, com cada etapa medida */
const RESPEC = { id: '', stage: null, of: '', plan: null, error: null, now: [], failed: null, running: false, held: false };
const RESPEC_STATS = () => [['CombinedDPS', 'DPS'], ['TotalEHP', tr('common.ehp')]];
/* quedas menores que isto são ruído do arredondamento */
const RESPEC_NOISE = .5;
const poolName = pool => tr(+pool === 0 ? 'respec.pool_common' : pool === 'ascendancy' ? 'respec.pool_ascendancy' : 'respec.pool_weapons', { pool });

function openRespec(id, stage = null) { Object.assign(RESPEC, { id, stage, plan: null }); go('respec'); }

/* `now` é o de hoje seguido das etapas; as que ainda não foram medidas ficam vazias */
function deepestDrops(now) {
  return RESPEC_STATS().map(([stat, name]) => {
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
  const reach = k => ({ now: fmt(base[k]), end: end && fmt(end[k]) });
  return [
    ...ATTR().filter(([k]) => needs.attributes[k].need > after[k]).map(([k, l, , icon]) => [icon, tr('app.needs', { name: l, amount: needs.attributes[k].need - after[k] }), `${tr(needs.attributes[k].what ? 'respec.needs' : 'respec.supports_need', { what: esc(needs.attributes[k].what), need: fmt(needs.attributes[k].need) })} ${tr(end ? 'respec.you_have_end' : 'respec.you_have', reach(k))}`]),
    ...needs.levels.map(n => ['lock', tr('respec.needs_level', { what: esc(n.what), level: n.level }), tr('respec.your_level', { level: D.char.level })]),
    needs.spirit > after.Spirit && ['k_spirit', tr('app.needs', { name: 'Spirit', amount: needs.spirit - after.Spirit }), tr(end ? 'respec.spirit_end' : 'respec.spirit', { need: fmt(needs.spirit), ...reach('Spirit') })],
    ...Object.entries(short).map(([pool, n]) => ['k_node', tr('respec.short', { pool: poolName(pool), n }), tr('respec.short_note')]),
    points.unreachable?.length && ['k_node', tr('respec.unreachable', { n: points.unreachable.length }), tr('respec.unreachable_note')],
    points.other_ascendancy?.length && ['k_node', tr('respec.other_ascendancy'), tr('respec.other_ascendancy_note', { n: points.other_ascendancy.length })],
    points.unknown && ['warn', tr('respec.unknown', { n: points.unknown }), tr('respec.unknown_note')]
  ].filter(Boolean);
}

/* gemas e itens do build que o personagem não usa hoje */
function respecLacks(plan) {
  const gems = stageSkills(plan).filter(s => s.lack).map(s => `<div class="vch">${gemPic(s.name)}<span><p>${esc(s.name)}</p><small>${tr(s.has ? 'respec.lacks' : s.supports.length ? 'respec.lacks_gem_with' : 'respec.lacks_gem', { names: esc(LIST.format(s.supports.filter(x => !x.has).map(x => x.name))) })}</small></span><span></span></div>`);
  const items = stageItems(plan).filter(it => !sameItem(it)).map(it => `<div class="vch">${itemPic(it.name)}<span><p class="${it.rarity}">${esc(it.name)}</p><small>${esc([slotName(it.slot), ...it.mods].join(', '))}</small></span><span></span></div>`);
  return changeGroup(tr('respec.lacking_gems'), gems) + changeGroup(tr('respec.lacking_items'), items);
}

const respecCell = (r, stat) => { const by = pct(r[stat], RESPEC.now[0][stat]); return `<b class="b">${fmt(r[stat])}</b> <small>${Math.abs(by) < RESPEC_NOISE ? `<span class="d">${tr('respec.same')}</span>` : signed(by, 1, '%')}</small>`; };
function respecRow(s, i) {
  const r = RESPEC.now[i + 1], base = RESPEC.now[0], lowest = deepestDrops(RESPEC.now).filter(d => d.at === i + 1);
  const counts = [s.remove.length && tr('respec.remove', { count: s.remove.length }), s.add.length && tr('respec.add', { count: s.add.length })].filter(Boolean).join(', ');
  const marks = r ? lowest.map(d => tag('warn', tr(`respec.drop_${d.stat}`), 'wa')).join('') + respecAlerts(r, base).map(a => tag(a.icon, a.text, 'wa')).join('') : '';
  return `<button type="button" class="li rsp" data-i="${i}" aria-pressed="false"><span><b class="b">${tr('respec.step', { at: i + 1 })}</b><small class="m">${poolName(s.pool)}: ${counts}${s.short ? `, ${tr('respec.extra', { n: s.short })}` : ''}</small></span>${r ? RESPEC_STATS().map(([k, l]) => `<span class="r">${respecCell(r, k)}<small class="m">${l}</small></span>`).join('') : `<span class="r m rspw">${tr('respec.unmeasured')}</span>`}${marks ? `<span class="acts">${marks}</span>` : ''}</button>`;
}

function respecSummary() {
  const { plan, now, failed, running } = RESPEC, done = plan.steps.filter((_, i) => now[i + 1]).length, all = plan.steps.length, drops = now[0] ? deepestDrops(now) : [];
  const state = failed ? tag('warn', esc(failed.loose ? tr('respec.loose', failed.loose) : errorText(failed)), 'no') : done === all && now[0] ? drops.length ? '' : tag('k_check', tr('respec.no_drop'), 'ok') : running ? `<span class="acts">${busyMark}<span>${tr('respec.measuring', { done, all })}</span></span>` : `<span class="m">${tr('respec.paused', { done, all })}</span>`;
  return `${state}${drops.map(d => `<p>${tr('respec.worst', { stat: d.name, at: d.at, change: signed(d.by, 1, '%') })}</p>`).join('')}`;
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
  stop.hidden = !left; $('span', stop).textContent = tr(RESPEC.running && !RESPEC.held ? 'respec.stop' : 'respec.resume');
}
function respecBlocksHtml() {
  const { plan, now } = RESPEC, rows = respecBlocks(plan, now[0] || D.base, now[plan.steps.length]);
  return rows.length ? rows.map(([icon, title, text]) => `<div class="vch"><span class="big wa">${glyph(icon)}</span><span><p>${title}</p><small>${text}</small></span><span></span></div>`).join('') : tag('k_check', tr('respec.all_ready'), 'ok');
}

/* uma etapa por pedido: o motor fica livre entre elas, e parar vale na etapa seguinte */
async function measureRespec() {
  if (RESPEC.running) return;
  let now; RESPEC.running = true; RESPEC.failed = null;
  try {
    while (ROUTE.id === 'respec' && !RESPEC.held && RESPEC.plan && !LIVE_ENGINE.collecting) {
      const { plan } = RESPEC, all = plan.steps.length; now = RESPEC.now;
      // a árvore final vem logo depois da de hoje, porque ela diz o que falta antes de gastar
      const at = !now[0] ? 0 : !now[all] ? all : now.findIndex((r, i) => i && !r); if (at < 0 || !all) break;
      paintRespec();
      const [result] = await api.calc([{ name: 'respec', ...at ? { tree: plan.steps[at - 1].tree } : {} }]);
      if (result.error) throw result.error;
      if (result.loose) throw { loose: { at, n: result.loose.length } };
      now[at] = result;
    }
  } catch (e) {
    // o erro de um plano que já saiu da tela não para o de agora
    if (now && now !== RESPEC.now) { RESPEC.running = false; return measureRespec(); }
    RESPEC.failed = e; RESPEC.held = true;
  }
  RESPEC.running = false;
  if (ROUTE.id === 'respec') paintRespec();
}

const respecNode = ({ id }) => { const n = T.nodes[id]; return `<div class="vch">${n ? nodeSprite(id, 34) : `<span class="big">${glyph('k_node')}</span>`}<span><p>${esc(n?.[3] || tr('respec.passive'))}</p><small>${esc(n ? nodeLines(n).slice(0, 2).join(', ') : '')}</small></span></div>`; };
function openRespecStep(key) {
  const i = +key, s = RESPEC.plan.steps[i], r = RESPEC.now[i + 1], base = RESPEC.now[0];
  const row = ([k, l, icon, c, unit]) => `<div class="ba">${tinted(icon, c)}<span class="t2">${l}</span><span class="v"><span class="d">${fmt(base[k])}${unit || ''} →</span> <b class="b">${fmt(r[k])}${unit || ''}</b></span><span>${Math.round(r[k]) === Math.round(base[k]) ? `<span class="d">${tr('respec.same')}</span>` : unit == null ? signed(pct(r[k], base[k]), 1, '%') : signed(r[k] - base[k])}</span></div>`;
  openSide(tr('respec.step_of', { at: i + 1, pool: poolName(s.pool).toLowerCase() }), `${r ? `<section class="sec"><h3>${tr('respec.today_to_here')}</h3>${COMPARED().concat([LAB_ROWS().find(([k]) => k === 'SpiritUnreserved')]).map(row).join('')}</section>` : ''}${section(tr('respec.remove_first'), s.remove.map(respecNode), s.remove.length)}${section(tr('respec.then_add'), s.add.map(respecNode), s.add.length)}`);
  paintNodeArt($('#side'));
}

const respecOptions = () => RESPEC.plan.stages.map(name => [name, stageName(name)]);
function respecCost({ points, steps }) {
  const out = steps.reduce((n, s) => n + s.remove.length, 0), asc = steps.filter(s => s.pool === 'ascendancy').reduce((n, s) => n + s.remove.length, 0), added = steps.reduce((n, s) => n + s.add.length, 0);
  const notes = [asc && tr('respec.cost_ascendancy', { n: asc }), points.twice && tr('respec.cost_twice', { n: points.twice }), points.spare && tr('respec.cost_spare', { n: points.spare }), points.undecided && tr('respec.cost_undecided', { n: points.undecided })].filter(Boolean);
  return `<p><b class="big2">${tr('respec.cost_remove', { n: out })}</b></p><p class="m">${tr('respec.cost_add', { n: added })} ${notes.join(' ')}</p><p style="margin-top:8px">${tr('respec.cost_gold')}</p>`;
}

PAGES.respec = {
  async need() {
    await needTree(); await needChoices();
    if (!RESPEC.id || !TAURI) return;
    // o personagem mudou desde o último plano, ou é outro build
    const of = `${labKey()}|${RESPEC.id}|${RESPEC.stage}`; if (RESPEC.plan && RESPEC.of === of) return;
    Object.assign(RESPEC, { of, plan: null, error: null, now: [], failed: null, held: false });
    try { const plan = await api.respecPlan(RESPEC.id, RESPEC.stage); if (RESPEC.of === of) RESPEC.plan = plan; } catch (e) { if (RESPEC.of === of) { RESPEC.error = e; RESPEC.of = ''; } }
  },
  top: () => `${RESPEC.plan ? `<span class="m t2">${tr('respec.from_to', { from: esc(D.build), to: esc(RESPEC.plan.title) })}</span>` : ''}<span class="sp"></span>${RESPEC.plan?.stages.length > 1 ? `<span class="m xs">${tr('respec.up_to')}</span>${select('rsp-to', respecOptions(), RESPEC.plan.stage, { label: tr('respec.build_stage') })}` : ''}${button(tr('nav.library'), { icon: 'book', kind: 'gh', data: 'data-go="library"' })}`,
  html() {
    const back = button(tr('nav.library'), { icon: 'book', data: 'data-go="library"' }), { plan } = RESPEC;
    if (RESPEC.error) return empty(tr('respec.no_plan'), esc(errorText(RESPEC.error)), back);
    if (!plan) return empty(tr('respec.choose'), tr('respec.choose_note'), back);
    if (plan.class) return empty(tr('respec.other_class'), tr('respec.other_class_note', { theirs: esc(plan.class), yours: esc(D.char.class) }), back);
    const lacks = respecLacks(plan);
    return `<div class="row rsps"><div class="stack">${panel(tr('respec.before_spending'), `<div id="rsp-blocks" role="status">${respecBlocksHtml()}</div>`, { icon: 'lock' })}${panel(tr('respec.cost'), respecCost(plan), { icon: 'k_node' })}${lacks ? panel(tr('respec.gems_items'), lacks, { icon: 'm_level' }) : ''}</div>
      ${panel(tr('respec.steps'), plan.steps.length ? `<div class="in"><p class="m">${tr('respec.steps_note')}</p><div class="note" id="rsp-state" role="status"></div></div><div id="rsp-list"></div>` : empty(tr('respec.nothing'), tr(plan.points.spare ? 'respec.nothing_spare' : 'respec.nothing_same')), { flush: true, action: plan.steps.length ? button(tr('respec.stop'), { id: 'rsp-stop' }) : '' })}</div>`;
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
