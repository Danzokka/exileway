/* a luta no tempo: gráfico, suposições com o efeito de cada uma e comparação com o jogo */
const SIM = { open: '', turn: 0, busy: false };
const SAMPLES = 150, LONGEST_FIGHT = 600, EXPLAINED_AT_ONCE = 2, TOP_REASONS = 3, SAME_TIME = .02;
const PHASE_NAMES = { opening: 'Abertura', middle: 'Meio', end: 'Fim' };
const SIM_NAMES = { mana: 'Mana', low_life: 'Alvo com pouca vida no fim', uptime: 'Tempo batendo' };
const SIM_NOTES = { mana: 'Quando acaba, só a recuperação paga a skill', low_life: 'Contam os mods contra alvo com pouca vida', uptime: 'O que você marcou em A luta' };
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
const assumptionName = a => SIM_NAMES[a.id] || conditionName(a);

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
  const gain = pct(average, sim.average), text = { never: 'Sem isto', always: 'Sempre ativo', endless: 'Com mana sem fim', full: 'Batendo o tempo todo' }[kind];
  return { text, gain, same: Math.abs(gain) < SMALLEST_GAIN };
}
function knownText(a) {
  if (a.kind === 'fight') return SIM_NOTES[a.id];
  const k = a.known, t = a.timing, parts = [k.duration && `dura ${seconds(k.duration)}`, k.cooldown && `recarrega em ${seconds(k.cooldown)}`, k.uses && `tem carga para ${plural(k.uses, 'uso')}`].filter(Boolean);
  const engine = parts.length ? `O Path of Building diz que ${LIST.format(parts)}` : 'O Path of Building não diz quanto dura';
  if (a.limited) return `Ficou sempre ativo: só ${FIGHT.now.simulation.most_changing} efeitos podem ir e voltar na mesma conta`;
  const mode = modeOf(t), late = t.start ? `, a partir de ${seconds(t.start)}` : '';
  const how = a.kind === 'mana_flask' ? mode === 'never' ? 'sem usar' : 'usado quando a recuperação inteira cabe' : mode === 'never' ? 'nunca ativo' : mode === 'always' ? `sempre ativo${late}` : t.every ? t.every <= t.up && !t.uses ? `renovado antes de acabar${late}` : `${seconds(t.up)} a cada ${seconds(Math.max(t.every, t.up))}${late}` : `${seconds(t.up)}, uma vez só${late}`;
  return `${engine}. Na conta: ${how}`;
}
function timingEditor(a) {
  const t = timingOf(a), flask = a.kind === 'mana_flask', modes = flask ? [['always', 'Usar'], ['never', 'Não usar']] : [['always', 'Sempre'], ['cycle', 'Vai e volta'], ...a.kind === 'condition' ? [] : [['never', 'Nunca']]];
  const field = (key, label, value) => `<div class="field"><span class="m">${label}</span>${stepper(`sim-${key}`, value, `${label}, em segundos`)}</div>`;
  return `<div class="simed">${seg('sim-mode', modes, flask && t.mode !== 'never' ? 'always' : t.mode)}${flask || t.mode === 'never' ? '' : `<div class="simf">${field('start', 'Começa em', t.start)}${t.mode === 'cycle' ? field('up', 'Dura', t.up) + field('every', 'Volta a cada', t.every) : ''}</div>
    <p class="d">${t.mode === 'cycle' ? t.up > 0 ? 'Em segundos. A volta conta a partir do uso; 0 é uma vez só.' : 'Diga quantos segundos ele dura. Até lá, a conta segue como estava.' : 'Em segundos. Use para o que demora a subir, como cargas.'}</p>`}${state.fight.timing[a.id] ? button('Voltar ao que o app supôs', { icon: 'refresh', kind: 'gh', data: 'data-sim-clear' }) : ''}</div>`;
}
function assumptionRow(sim, a) {
  const still = a.kind === 'fight', open = SIM.open === a.id;
  const effects = (a.alternatives || []).map(o => effectOf(sim, o.kind, o.average)), told = effects.filter(e => !e.same);
  const worth = effects.length ? told.map(e => `<span>${e.text} ${signed(e.gain, 1, '%')}</span>`).join('') || '<span class="d">Não muda o dano</span>' : SIM.busy ? `<span class="d">${busyMark}</span>` : a.timing?.up === 0 ? '<span class="d">Fora da conta</span>' : '';
  const face = `<span class="simn"><b>${esc(assumptionName(a))}</b><small>${esc(knownText(a))}</small></span><span class="simw">${worth}</span>`;
  return still ? `<div class="li simr">${face}</div>` : `<div class="simr-box"><button type="button" class="li simr" data-sim="${esc(a.id)}" aria-expanded="${open}">${face}${glyph(open ? 'up' : 'down')}</button>${open ? timingEditor(a) : ''}</div>`;
}
/* o motor já conta estes pela média, e a pessoa não os muda aqui */
const MEASURE_NOTES = { dot: 'O dano por tempo conta como sempre no alvo. ', minion: 'A mana de invocar não entra na conta. ', totem: 'A mana de pôr o totem não entra na conta. ' };
function averagesText({ averages: v, measure }) {
  const ailments = [['ignite', 'Ignite'], ['bleed', 'sangramento'], ['poison', 'veneno']].filter(([k]) => v[k] > 0).map(([k, name]) => `${name} (${fmt(v[k])} por segundo)`);
  const parts = [v.crit > 0 && `crítico (${fmt(v.crit, 1)}%)`, v.hit > 0 && v.hit < 100 && `chance de acertar (${fmt(v.hit)}%)`, ...ailments].filter(Boolean);
  return `${parts.length ? `O Path of Building já conta pela média, sem sorteio: ${LIST.format(parts)}. ` : ''}${MEASURE_NOTES[measure] || ''}Lançar buffs e se mover não tomam tempo na conta: para isso, baixe o tempo batendo.`;
}
function reasonText(sim, reason) {
  const a = sim.assumptions.find(x => x.id === reason.id), name = `<b>${esc(assumptionName(a))}</b>`;
  const how = { never: `sem ${name}`, always: `com ${name} sempre ativo`, endless: 'com mana sem fim', full: 'batendo o tempo todo' }[reason.kind];
  return `${how}, o alvo ${reason.seconds == null ? `não cairia em ${LONGEST_FIGHT / 60} minutos` : `cairia em ${seconds(reason.seconds)}`}`;
}

const simLength = f => `<div class="field" id="sim-length"${typed(f.life) ? ' hidden' : ''}><span class="m">Duração da luta<b class="b" id="len-n">${seconds(f.seconds)}</b></span>${slider('len', { min: 5, max: 120, value: f.seconds, label: 'Duração da luta em segundos' })}</div>${D.base.measure === 'use' ? `<div class="field"><span class="m">Usos por segundo</span>${amount('sim-rate', { value: f.rate, placeholder: FIGHT.now?.speed ? fmt(FIGHT.now.speed, 2) : 'quantos você faz', label: 'Usos por segundo' })}</div>` : ''}`;
const simPanels = f => `<div class="row simg">${panel('Simulação da luta', '<div id="sim-chart"></div>')}
  ${panel('Comparar com o jogo', `<div class="simc"><div class="field"><span class="m">Vida do alvo</span>${amount('sim-life', { value: f.life, placeholder: 'ex.: 250.000', label: 'Vida do alvo' })}</div><div class="field"><span class="m">Tempo que você levou</span>${amount('sim-took', { value: f.took, placeholder: 'segundos', label: 'Tempo que você levou para matar, em segundos', end: '<span class="d" style="padding-right:10px">s</span>' })}</div></div><div id="sim-compare" aria-live="polite"></div>`)}
  ${panel('O que esta conta supõe', '<div id="sim-list"></div>', { flush: true })}</div>`;

function paintChart() {
  const box = $('#sim-chart'), sim = FIGHT.now?.simulation; if (!box) return;
  if (!sim) { box.innerHTML = FIGHT.now ? `<p class="m">${D.base.measure === 'use' ? 'O Path of Building não diz quantas vezes por segundo esta skill sai. Informe em Usos por segundo.' : 'Esta skill não causa dano no Path of Building, então não há luta para simular.'}</p>` : ''; return; }
  const points = samplesOf(sim), marks = [sim.killed && ['check', `O alvo cai em ${seconds(sim.seconds)}`, 'ok'], sim.life && !sim.killed && ['warn', `O alvo não cai em ${LONGEST_FIGHT / 60} minutos`, 'wa'],
    sim.mana_out != null && ['m_mana', `A mana acaba em ${seconds(sim.mana_out)}`, 'wa'], sim.low_life_at != null && ['m_life', `O alvo fica com pouca vida em ${seconds(sim.low_life_at)}`, '']].filter(Boolean);
  box.innerHTML = `<div class="plot" id="sim-plot"></div><div class="simp">${sim.phases.map(p => `<div><span class="m">${PHASE_NAMES[p.name]}, de ${fmt(p.from, 0)} a ${seconds(Math.round(p.to))}</span><b class="big2">${fmt(p.dps)}</b><small class="d">por segundo</small></div>`).join('')}</div>
    <div class="note simm">${marks.map(([icon, text, tone]) => tag(icon, text, tone)).join('')}</div>`;
  const activeText = s => sim.assumptions.filter(a => s.active.includes(a.id)).map(assumptionName);
  lineChart('sim-plot', {
    labels: points.map(p => seconds(p.at)), values: points.map(p => p.dps), zero: true, every: labelStep(sim.seconds, points[0].step),
    tip: i => { const { at, dps, segment: s } = points[i], on = activeText(s); return [seconds(at), [`${fmt(dps)} por segundo`, on.length ? `Ativo: ${LIST.format(on)}` : 'Nenhum efeito ativo', s.no_mana && 'Sem mana', s.low_life && 'Alvo com pouca vida'].filter(Boolean)]; }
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
  if (!c) { box.innerHTML = `<p class="m">Informe a vida do alvo e quanto tempo você levou. O Path of Building não traz a vida de bosses nem de monstros raros, então o app não preenche esse número.</p>`; return; }
  const same = c.difference != null && Math.abs(c.difference) <= c.took * SAME_TIME, reasons = c.explained_by.slice(0, TOP_REASONS);
  const gap = c.difference == null ? `Na simulação, o alvo não cai em ${LONGEST_FIGHT / 60} minutos.` : same ? 'A simulação e o jogo deram quase o mesmo tempo.' : `Você levou <b>${seconds(Math.abs(c.difference))} ${c.difference > 0 ? 'a mais' : 'a menos'}</b> que na simulação.`;
  box.innerHTML = `<div class="mrow simv"><span>Na simulação</span><b>${sim.killed ? seconds(sim.seconds) : 'não cai'}</b><span class="m">${fmt(sim.average)} por segundo</span></div><div class="mrow simv"><span>No jogo, com o que você informou</span><b>${seconds(c.took)}</b><span class="m">${fmt(c.real_dps)} por segundo</span></div><p>${gap}</p>
    ${same ? '' : `<p class="m">Suposições que mais aproximam a conta do seu tempo:</p>${SIM.busy ? `<p class="m" role="status">${busyMark} Simulando sem cada uma</p>` : `<ul class="how2">${[c.uptime_needed && `batendo <b>${fmt(c.uptime_needed)}%</b> do tempo, daria o mesmo resultado`, ...reasons.map(r => reasonText(sim, r))].filter(Boolean).map(text => `<li>${text}</li>`).join('') || '<li>nenhuma sozinha; confira a vida informada, o alvo e a distância</li>'}</ul>`}<p class="d">São candidatas, e não a causa: o app não vê a luta.</p>`}`;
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
