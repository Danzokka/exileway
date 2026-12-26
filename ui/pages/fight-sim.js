/* a luta no tempo: gráfico, suposições com o efeito de cada uma e comparação com o jogo */
const SIM = { open: '', turn: 0, busy: false };
const SAMPLES = 150, LONGEST_FIGHT = 600, LONGEST_MINUTES = LONGEST_FIGHT / 60, EXPLAINED_AT_ONCE = 2, TOP_REASONS = 3, SAME_TIME = .02;
const seconds = n => { const tenth = Math.round(n * 10) / 10; return `${fmt(tenth, tenth % 1 && n < 100 ? 1 : 0)}\u00a0s`; };
const typed = text => { const n = readNumber(text || ''); return n > 0 ? n : undefined; };

/* o tempo que a pessoa escolheu vira o da ferramenta; sem a duração informada, vale o padrão do motor */
function timingArgs(timing, active) {
  const out = {};
  for (const [id, t] of Object.entries(timing)) {
    // o tempo de uma condição desligada fica guardado para quando ela voltar
    if (!id.includes(':') && !active?.[id]) continue;
    if (t.mode === 'never') out[id] = { up: 0 };
    else if (t.mode === 'always') out[id] = { start: t.start };
    else if (t.up > 0) out[id] = { start: t.start, up: t.up, ...t.every > 0 && { every: t.every } };
  }
  return out;
}
const fightArgs = f => {
  const life = typed(f.life), took = typed(f.took);
  return {
    enemy: f.enemy, distance: f.distance, active: f.active || undefined, uptime: f.uptime, hits: f.hits, rate: typed(f.rate),
    seconds: f.seconds, life, took: life && took ? Math.min(LONGEST_FIGHT, took) : undefined, timing: timingArgs(f.timing, f.active)
  };
};
const modeOf = t => t.up === 0 ? 'never' : t.up == null ? 'always' : 'cycle';
/* a escolha da pessoa, ou o que a ferramenta supôs */
const timingOf = a => state.fight.timing[a.id] || { mode: modeOf(a.timing), start: a.timing.start, up: Math.round(a.timing.up ?? a.known.duration ?? 0), every: Math.round(a.timing.every ?? a.known.cooldown ?? 0) };
const assumptionName = a => tr(`fightSim.name_${a.id}`) ?? conditionName(a);

/* pontos do gráfico: a média de cada pedaço do tempo, para um efeito curto não sumir entre dois pontos */
function samplesOf(sim) {
  const step = [.1, .2, .5, 1, 2, 5].find(s => sim.seconds / s <= SAMPLES), count = Math.max(1, Math.ceil(sim.seconds / step - 1e-6));
  return Array.from({ length: count }, (_, i) => {
    const from = i * step, to = Math.min(sim.seconds, from + step), inside = sim.segments.filter(s => s.to > from + 1e-9 && s.from < to - 1e-9);
    const dps = inside.reduce((sum, s) => sum + s.dps * (Math.min(s.to, to) - Math.max(s.from, from)), 0) / (to - from);
    return { at: from, step, dps, segment: inside[0] };
  });
}
const labelStep = (total, step) => Math.round([1, 2, 5, 10, 20, 30, 60, 120].find(s => total / s <= 7) / step);

/* o que cada resultado alternativo diz sobre a suposição */
function effectOf(sim, kind, average) {
  const gain = pct(average, sim.average), text = tr(`fightSim.effect_${kind}`);
  return { text, gain, same: Math.abs(gain) < SMALLEST_GAIN };
}
function knownText(a) {
  if (a.kind === 'fight') return tr(`fightSim.note_${a.id}`);
  const k = a.known, t = a.timing, parts = [k.duration && tr('fightSim.lasts', { time: seconds(k.duration) }), k.cooldown && tr('fightSim.recharges', { time: seconds(k.cooldown) }), k.uses && tr('fightSim.charges', { n: k.uses })].filter(Boolean);
  const engine = parts.length ? tr('fightSim.pob_says', { facts: LIST.format(parts) }) : tr('fightSim.pob_silent');
  if (a.limited) return tr('fightSim.limited', { count: FIGHT.now.simulation.most_changing });
  const mode = modeOf(t), late = how => t.start ? tr('fightSim.how_late', { how, start: seconds(t.start) }) : how;
  const how = a.kind === 'mana_flask' ? tr(mode === 'never' ? 'fightSim.how_unused' : 'fightSim.how_flask') : mode === 'never' ? tr('fightSim.how_never') : late(mode === 'always' ? tr('fightSim.how_always') : t.every ? t.every <= t.up && !t.uses ? tr('fightSim.how_renewed') : tr('fightSim.how_cycle', { up: seconds(t.up), every: seconds(Math.max(t.every, t.up)) }) : tr('fightSim.how_once', { up: seconds(t.up) }));
  return tr('fightSim.known', { engine, how });
}
function timingEditor(a) {
  const t = timingOf(a), flask = a.kind === 'mana_flask', modes = flask ? [['always', tr('fightSim.mode_use')], ['never', tr('fightSim.mode_skip')]] : [['always', tr('fightSim.mode_always')], ['cycle', tr('fightSim.mode_cycle')], ...a.kind === 'condition' ? [] : [['never', tr('fightSim.mode_never')]]];
  const field = (key, label, value) => `<div class="field"><span class="m">${label}</span>${stepper(`sim-${key}`, value, tr('fightSim.in_seconds', { label }))}</div>`;
  return `<div class="simed">${seg('sim-mode', modes, flask && t.mode !== 'never' ? 'always' : t.mode)}${flask || t.mode === 'never' ? '' : `<div class="simf">${field('start', tr('fightSim.starts'), t.start)}${t.mode === 'cycle' ? field('up', tr('fightSim.up'), t.up) + field('every', tr('fightSim.every'), t.every) : ''}</div>
    <p class="d">${tr(t.mode === 'cycle' ? t.up > 0 ? 'fightSim.cycle_help' : 'fightSim.up_missing' : 'fightSim.start_help')}</p>`}${state.fight.timing[a.id] ? button(tr('fightSim.clear'), { icon: 'refresh', kind: 'gh', data: 'data-sim-clear' }) : ''}</div>`;
}
function assumptionRow(sim, a) {
  const still = a.kind === 'fight', open = SIM.open === a.id;
  const effects = (a.alternatives || []).map(o => effectOf(sim, o.kind, o.average)), told = effects.filter(e => !e.same);
  const worth = effects.length ? told.map(e => `<span>${e.text} ${signed(e.gain, 1, '%')}</span>`).join('') || `<span class="d">${tr('fightSim.no_effect')}</span>` : SIM.busy ? `<span class="d">${busyMark}</span>` : a.timing?.up === 0 ? `<span class="d">${tr('fightSim.not_counted')}</span>` : '';
  const face = `<span class="simn"><b>${esc(assumptionName(a))}</b><small>${esc(knownText(a))}</small></span><span class="simw">${worth}</span>`;
  return still ? `<div class="li simr">${face}</div>` : `<div class="simr-box"><button type="button" class="li simr" data-sim="${esc(a.id)}" aria-expanded="${open}">${face}${glyph(open ? 'up' : 'down')}</button>${open ? timingEditor(a) : ''}</div>`;
}
/* o motor já conta estes pela média, e a pessoa não os muda aqui */
function averagesText({ averages: v, measure }) {
  const ailments = ['ignite', 'bleed', 'poison'].filter(k => v[k] > 0).map(k => tr(`fightSim.average_${k}`, { amount: v[k] }));
  const parts = [v.crit > 0 && tr('fightSim.average_crit', { chance: fmt(v.crit, 1) }), v.hit > 0 && v.hit < 100 && tr('fightSim.average_hit', { chance: v.hit }), ...ailments].filter(Boolean);
  return [parts.length && tr('fightSim.averages', { list: LIST.format(parts) }), tr(`fightSim.measure_${measure}`), tr('fightSim.no_time')].filter(Boolean).join(' ');
}
function reasonText(sim, reason) {
  const a = sim.assumptions.find(x => x.id === reason.id), name = `<b>${esc(assumptionName(a))}</b>`;
  return reason.seconds == null ? tr(`fightSim.stands_${reason.kind}`, { name, minutes: LONGEST_MINUTES }) : tr(`fightSim.falls_${reason.kind}`, { name, time: seconds(reason.seconds) });
}

const simLength = f => `<div class="field" id="sim-length"${typed(f.life) ? ' hidden' : ''}><span class="m">${tr('fightSim.length')}<b class="b" id="len-n">${seconds(f.seconds)}</b></span>${slider('len', { min: 5, max: 120, value: f.seconds, label: tr('fightSim.length_label') })}</div>${D.base.measure === 'use' ? `<div class="field"><span class="m">${tr('fight.uses')}</span>${amount('sim-rate', { value: f.rate, placeholder: FIGHT.now?.speed ? fmt(FIGHT.now.speed, 2) : tr('fightSim.rate_hint'), label: tr('fight.uses') })}</div>` : ''}`;
const simPanels = f => `<div class="row simg">${panel(tr('fightSim.title'), '<div id="sim-chart"></div>')}
  ${panel(tr('fightSim.compare'), `<div class="simc"><div class="field"><span class="m">${tr('fightSim.life')}</span>${amount('sim-life', { value: f.life, placeholder: tr('fightSim.life_hint'), label: tr('fightSim.life') })}</div><div class="field"><span class="m">${tr('fightSim.took')}</span>${amount('sim-took', { value: f.took, placeholder: tr('fightSim.took_hint'), label: tr('fightSim.took_label'), end: '<span class="d" style="padding-right:10px">s</span>' })}</div></div><div id="sim-compare" aria-live="polite"></div>`)}
  ${panel(tr('fightSim.assumes'), '<div id="sim-list"></div>', { flush: true })}</div>`;

function paintChart() {
  const box = $('#sim-chart'), sim = FIGHT.now?.simulation; if (!box) return;
  if (!sim) { box.innerHTML = FIGHT.now ? `<p class="m">${tr(D.base.measure === 'use' ? 'fightSim.needs_rate' : 'fightSim.no_damage')}</p>` : ''; return; }
  const points = samplesOf(sim), marks = [sim.killed && ['check', tr('fightSim.dies', { time: seconds(sim.seconds) }), 'ok'], sim.life && !sim.killed && ['warn', tr('fightSim.survives', { minutes: LONGEST_MINUTES }), 'wa'],
    sim.mana_out != null && ['m_mana', tr('fightSim.mana_out', { time: seconds(sim.mana_out) }), 'wa'], sim.low_life_at != null && ['m_life', tr('fightSim.low_life_at', { time: seconds(sim.low_life_at) }), '']].filter(Boolean);
  box.innerHTML = `<div class="plot" id="sim-plot"></div><div class="simp">${sim.phases.map(p => `<div><span class="m">${tr(`fightSim.phase_${p.name}`, { from: p.from, to: seconds(Math.round(p.to)) })}</span><b class="big2">${fmt(p.dps)}</b><small class="d">${tr('fightSim.per_second')}</small></div>`).join('')}</div>
    <div class="note simm">${marks.map(([icon, text, tone]) => tag(icon, text, tone)).join('')}</div>`;
  const activeText = s => sim.assumptions.filter(a => s.active.includes(a.id)).map(assumptionName);
  lineChart('sim-plot', {
    labels: points.map(p => seconds(p.at)), values: points.map(p => p.dps), zero: true, every: labelStep(sim.seconds, points[0].step),
    tip: i => { const { at, dps, segment: s } = points[i], on = activeText(s); return [seconds(at), [tr('fightSim.amount_per_second', { amount: dps }), on.length ? tr('fightSim.active', { list: LIST.format(on) }) : tr('fightSim.none_active'), s.no_mana && tr('fightSim.no_mana'), s.low_life && tr('fightSim.low_life')].filter(Boolean)]; }
  });
}
function paintAssumptions() {
  const box = $('#sim-list'), sim = FIGHT.now?.simulation; if (!box) return;
  const held = document.activeElement?.closest('#sim-list') && document.activeElement, row = held?.dataset.sim, key = held?.closest('[data-step]')?.dataset.step, by = held?.dataset.by, mode = held?.dataset.k;
  box.innerHTML = sim ? `${sim.assumptions.filter(a => !NOT_CONDITIONS.includes(a.id)).map(a => assumptionRow(sim, a)).join('')}<p class="m simt">${esc(averagesText(FIGHT.now))}</p>` : '';
  if ($('#sim-mode')) onSeg('sim-mode', simMode);
  const back = row ? `[data-sim="${CSS.escape(row)}"]` : key ? `[data-step="${key}"] ${by ? `[data-by="${by}"]` : 'input'}` : mode ? `[data-k="${mode}"]` : '';
  if (back) $(back, box)?.focus({ preventScroll: true });
}
function paintCompare() {
  const box = $('#sim-compare'), f = state.fight, sim = FIGHT.now?.simulation, c = sim?.compared; if (!box) return;
  if (!c) { box.innerHTML = `<p class="m">${tr('fightSim.compare_help')}</p>`; return; }
  const same = c.difference != null && Math.abs(c.difference) <= c.took * SAME_TIME, reasons = c.explained_by.slice(0, TOP_REASONS);
  const gap = c.difference == null ? tr('fightSim.gap_survives', { minutes: LONGEST_MINUTES }) : same ? tr('fightSim.gap_same') : tr(c.difference > 0 ? 'fightSim.gap_longer' : 'fightSim.gap_shorter', { time: seconds(Math.abs(c.difference)) });
  box.innerHTML = `<div class="mrow simv"><span>${tr('fightSim.in_simulation')}</span><b>${sim.killed ? seconds(sim.seconds) : tr('fightSim.does_not_die')}</b><span class="m">${tr('fightSim.amount_per_second', { amount: sim.average })}</span></div><div class="mrow simv"><span>${tr('fightSim.in_game')}</span><b>${seconds(c.took)}</b><span class="m">${tr('fightSim.amount_per_second', { amount: c.real_dps })}</span></div><p>${gap}</p>
    ${same ? '' : `<p class="m">${tr('fightSim.reasons')}</p>${SIM.busy ? `<p class="m" role="status">${busyMark} ${tr('fightSim.simulating')}</p>` : `<ul class="how2">${[c.uptime_needed && tr('fightSim.uptime_needed', { part: c.uptime_needed }), ...reasons.map(r => reasonText(sim, r))].filter(Boolean).map(text => `<li>${text}</li>`).join('') || `<li>${tr('fightSim.no_reason')}</li>`}</ul>`}<p class="d">${tr('fightSim.reasons_note')}</p>`}`;
}
function paintSim() { paintChart(); paintAssumptions(); paintCompare(); explainSim(); }

/* em lotes pequenos, para as outras telas usarem o motor no meio */
async function explainSim() {
  const turn = ++SIM.turn, now = FIGHT.now, sim = now?.simulation, args = sim && fightArgs(state.fight); if (!sim) return;
  const current = () => turn === SIM.turn && now === FIGHT.now && ROUTE.id === 'fight', waiting = sim.assumptions.filter(a => a.kind !== 'fight' && !a.explained && a.timing.up !== 0).map(a => a.id);
  SIM.busy = waiting.length > 0;
  try {
    while (waiting.length && current()) {
      const ids = waiting.splice(0, EXPLAINED_AT_ONCE), { simulation } = await api.tool('fight_damage', { ...args, explain: ids });
      if (!current()) return;
      for (const fresh of simulation.assumptions) if (ids.includes(fresh.id)) Object.assign(sim.assumptions.find(a => a.id === fresh.id), { alternatives: fresh.alternatives, explained: true });
      SIM.busy = waiting.length > 0; paintAssumptions();
    }
    // tudo já foi medido: a última conta só junta as causas possíveis
    if (sim.compared && current()) { const { simulation } = await api.tool('fight_damage', { ...args, explain: true }); if (current()) sim.compared = simulation.compared; }
  } catch (e) { if (current()) complain(e); }
  if (current()) { SIM.busy = false; paintAssumptions(); paintCompare(); }
}
let simAgain = () => {};
const simRow = () => FIGHT.now.simulation.assumptions.find(a => a.id === SIM.open);
function simMode(mode) {
  const a = simRow(), before = timingOf(a), next = { ...before, mode };
  state.fight.timing = { ...state.fight.timing, [a.id]: next }; save(); paintAssumptions(); simAgain();
}
function runSim(again) {
  simAgain = again; const f = state.fight, list = $('#sim-list');
  onSlide('len', v => { f.seconds = v; $('#len-n').textContent = seconds(v); save(); again(); });
  const number = (id, key) => { const box = $(id); if (box) box.oninput = () => { if (!markNumber(box)) return; f[key] = box.value; save(); $('#sim-length').hidden = !!typed(f.life); again(); }; };
  number('#sim-life', 'life'); number('#sim-took', 'took'); number('#sim-rate', 'rate');
  list.addEventListener('click', e => {
    const row = e.target.closest('[data-sim]');
    if (row) { SIM.open = SIM.open === row.dataset.sim ? '' : row.dataset.sim; paintAssumptions(); }
    else if (e.target.closest('[data-sim-clear]')) { const { [SIM.open]: _, ...rest } = f.timing; f.timing = rest; save(); paintAssumptions(); again(); $(`[data-sim="${CSS.escape(SIM.open)}"]`)?.focus(); }
  });
  onSteps(list, (key, n) => { const a = simRow(), field = key.slice(4); f.timing = { ...f.timing, [a.id]: { ...timingOf(a), [field]: Math.min(LONGEST_FIGHT, n) } }; save(); again(); });
  paintSim();
}
