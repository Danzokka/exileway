/* as mortes do log e o ponto fraco do personagem, que o app mede sozinho; o golpe só entra quando a pessoa copia o Death Recap */
/* `error` é uma função que escreve o erro, para ele seguir a troca de idioma; `by` é o personagem que fez a conta */
const DEATH = { found: null, by: null, effects: null, busy: '', error: null, turn: 0 };
const forgetDeath = () => Object.assign(DEATH, { found: null, by: null, effects: null, busy: '', error: null, turn: DEATH.turn + 1 });
FORGET.push(forgetDeath);
/* `saved` vem do arquivo, pela hora da morte; `at` é a que a pessoa abriu, e vazio é a mais nova */
const DEATHS = { saved: {}, at: '', typing: false, measuring: '', tried: '', failed: null, error: null };
const deathList = () => SESSIONS.list.flatMap(s => [...s.deaths].reverse());
const shownDeath = () => { const list = deathList(); return list.find(d => d.id === DEATHS.at) || list[0]; };
/* o golpe digitado é de uma morte; outro personagem não herda os efeitos ligados, só o golpe */
function deathState() {
  const of = shownDeath()?.id || '', kept = DEATHS.saved[of]?.recap, old = state.death, same = (old?.of || '') === of;
  if (old?.key !== labKey() || !same) {
    if (!same) forgetDeath();
    state.death = { key: labKey(), of, hit: {}, after: old?.after ?? true, active: {}, marked: [], ...kept && !(same && old?.dirty) ? fromRecap(kept) : same && old ? { hit: old.hit, dirty: old.dirty } : {} };
  }
  if (kept && !state.death.dirty && !DEATH.found && !DEATH.busy && !DEATH.error) Object.assign(DEATH, { found: kept.found, by: kept });
  return state.death;
}
const fromRecap = ({ hit, after, active, marked }) => ({ hit: Object.fromEntries(Object.entries(hit).map(([k, n]) => [k, plainNumber(n)])), after, active, marked });
const HIT_MOST = 1e7;
const kindName = kind => DAMAGES().find(([k]) => k === kind);
/* nulo quando falta um valor ou um deles não serve */
function hitArgs({ hit, after, active }) {
  const typed = DAMAGES().map(([k]) => [k, readNumber(hit[k])]).filter(([, n]) => n !== 0);
  return typed.length && typed.every(([, n]) => n >= 1 && n <= HIT_MOST) ? { hit: Object.fromEntries(typed), after, active } : null;
}
const HIT_STEPS = ['resistance', 'armour', 'reduction', 'taken'];
const stepName = (id, { resist }) => id === 'resistance' && resist != null ? tr('death.step_resistance_of', { resist: fmt(resist) }) : tr(`death.step_${id}`);
/* resistência e armadura aparecem mesmo quando não seguraram nada, porque isso também explica a morte */
const hitSteps = t => HIT_STEPS.map(id => ({ id, name: stepName(id, t), by: t.steps[id] })).filter(s => Math.abs(s.by) >= 1 || s.id === 'armour' || s.id === 'resistance' && t.type !== 'Physical');
const hitChange = (c, n) => tr(`death.change_${c.id}`, { amount: fmt(n), kind: c.kind && kindName(c.kind)[1].toLowerCase() });
const POOLS = [['life', 'var(--life)'], ['energyShield', 'var(--es)'], ['mana', 'var(--mana)'], ['runicWard', 'var(--plain)']];

function hitTypeHtml(t) {
  const [, label, tone] = kindName(t.type), all = t.raw - t.taken;
  const row = (name, value, kind = '') => `<div class="mrow simv ${kind}"><span>${name}</span><b>${value}</b></div>`;
  const became = Object.entries(t.becomes || {}).map(([k, n]) => tr('death.becomes', { part: n, kind: kindName(k)[1].toLowerCase() }));
  return `<section class="dhit"><h3>${tinted(`m_${tone}`, tone)}${label}</h3>${row(tr('death.before'), fmt(t.raw))}
    ${hitSteps(t).map(s => row(s.name, s.by >= 1 ? tr('death.took_off', { amount: s.by, part: fmt(s.by / t.raw * 100, 1) }) : s.by <= -1 ? `<span class="no">${tr('death.added', { amount: -s.by })}</span>` : `<span class="m">${tr('death.took_nothing')}</span>`)).join('')}
    ${row(tr('death.got_through'), `${fmt(t.taken)} <span class="m">(${fmt((1 - all / t.raw) * 100, 1)}%)</span>`, 'dsum')}${became.length ? `<p class="m">${tr('death.converted', { list: LIST.format(became) })}</p>` : ''}</section>`;
}
function changesHtml(r) {
  if (r.alive) return '';
  const enough = r.changes.filter(c => c.amount), short = r.changes.filter(c => !c.amount).sort((a, b) => a.missing - b.missing);
  const row = (c, text, note) => `<div class="li simr"><span class="simn"><b>${text}</b><small>${note}</small></span></div>`;
  return `${enough.length ? `<p class="m din">${tr('death.enough')}</p>${enough.map(c => row(c, hitChange(c, c.amount), tr('death.least'))).join('')}`
    : `<p class="din">${tr('death.none_enough', { amount: -r.margin })}</p>`}
    ${short.length ? `<p class="m din">${tr(enough.length ? 'death.not_enough' : 'death.each_short')}</p>${short.map(c => row(c, hitChange(c, c.limit), tr(c.id === 'resistance' ? 'death.short_at_cap' : 'death.short_at_mod', { missing: c.missing }))).join('')}` : ''}`;
}
const chanceList = ({ evade, block, deflect, deflected }) => [evade >= 1 && tr('death.evade', { chance: evade }), block >= 1 && tr('death.block', { chance: block }), deflect >= 1 && deflect < 100 && tr('death.deflect', { chance: deflect, part: deflected })].filter(Boolean);
function verdictHtml(r) {
  const parts = POOLS.map(([k, color]) => ({ label: tr(`death.pool_${k}`), color, value: r.lost[k] || 0 })).filter(p => p.value >= 1);
  const other = Object.entries(r.lost).filter(([k, n]) => n >= 1 && k !== 'overkill' && !POOLS.some(p => p[0] === k)).reduce((sum, [, n]) => sum + n, 0);
  if (other) parts.push({ label: tr('death.pool_other'), color: 'var(--ink3)', value: other });
  const chaos = r.types.some(t => t.type === 'Chaos') && r.lost.energyShield >= 1;
  const chance = chanceList(r.chances);
  return `<div><b class="bign ${r.alive ? '' : 'no'}">${fmt(Math.abs(r.margin))}</b><p class="was">${tr(r.alive ? 'death.left_over' : 'death.too_much')}</p></div>
    ${r.alive ? `<p class="m">${tr('death.already_hurt')}</p>` : ''}
    <div><p class="m">${tr('death.spent')}</p>${share(parts)}${legend(parts)}${chaos ? `<p class="m">${tr('death.chaos_shield')}</p>` : ''}</div>
    <p class="m">${chance.length ? tr('death.chances', { list: LIST.format(chance) }) : tr('death.no_chances')}</p>`;
}
const deathAssumptions = (after, by) => [
  tr(after ? 'death.assumes_after' : 'death.assumes_before'), tr('death.assumes_save', { build: esc(by.build), level: by.level }),
  tr('death.assumes_full'), tr('death.assumes_one_hit'), tr('death.assumes_monster'), tr('death.assumes_order')
];

function paintDeath() {
  const box = $('#death-out'), r = DEATH.found, f = state.death; if (!box) return;
  box.classList.toggle('stale', DEATH.busy === 'hit' && !!r);
  box.innerHTML = DEATH.error ? panel(tr('death.result'), `<p class="no" role="alert">${esc(DEATH.error())}</p>`)
    : r ? `${panel(tr('death.result'), `<div class="dres">${verdictHtml(r)}</div>`)}${panel(tr('death.stopped'), `<div class="dhits">${r.types.map(hitTypeHtml).join('')}</div>`)}${r.alive ? '' : panel(tr('death.would_save'), changesHtml(r), { flush: true })}`
    : panel(tr('death.result'), DEATH.busy === 'hit' ? `<p class="m" role="status">${busyMark} ${tr('death.calculating')}</p>` : empty(tr('death.type_hit'), tr('death.type_hit_note')));
  $('#death-supposed').innerHTML = deathAssumptions(f.after, DEATH.by || { build: D.build, level: D.char.level }).map(text => `<li>${text}</li>`).join('');
  paintEffects();
}
function paintEffects() {
  const box = $('#death-effects'), f = state.death, held = document.activeElement?.dataset?.effect;
  const isOn = o => f.active[o.id] ?? o.on, found = DEATH.effects || [];
  /* o que a pessoa já mexeu vale na conta, então aparece mesmo antes de procurar de novo */
  const shown = [...found, ...f.marked.filter(o => !found.some(x => x.id === o.id))];
  const row = o => o.kind === 'count' ? `<div class="li cond"><span>${esc(conditionName(o))}</span>${stepper(o.id, Number(isOn(o)) || 0, conditionName(o))}</div>`
    : `<button type="button" class="li cond" role="switch" aria-checked="${!!isOn(o)}" data-effect="${esc(o.id)}"><span>${esc(conditionName(o))}</span><span></span><span class="swt"><i></i></span></button>`;
  box.innerHTML = shown.map(row).join('') + (DEATH.busy === 'effects' ? `<p class="m din" role="status">${busyMark} ${tr('death.finding')}</p>`
    : DEATH.effects ? shown.length ? '' : `<p class="m din">${tr('death.no_effects')}</p>`
    : `<div class="din"><p class="m">${tr('death.effects_note')}</p>${button(tr('death.find'), { icon: 'search', id: 'death-find' })}</div>`);
  if (held) $(`[data-effect="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
}
/* o resultado fica com a morte, com o personagem que fez a conta */
async function keepRecap(args, found) {
  const f = state.death, by = { build: D.build, level: D.char.level }; Object.assign(DEATH, { found, by }); f.dirty = false; save();
  if (f.of) try { DEATHS.saved = await api.deaths({ at: f.of, value: { ...args, marked: f.marked, found, ...by } }); } catch (e) { complain(e); }
}
async function askDeath(what) {
  const args = hitArgs(state.death);
  if (!args) { DEATH.error = () => tr('death.needs_value', { most: HIT_MOST }); DEATH.found = null; return paintDeath(); }
  const turn = ++DEATH.turn; DEATH.busy = what; DEATH.error = null; paintDeath();
  try {
    const answer = await api.tool('explain_hit', { ...args, effects: what === 'effects' });
    if (turn !== DEATH.turn) return;
    if (what === 'effects') DEATH.effects = answer.effects; else await keepRecap(args, answer);
  } catch (e) { if (turn !== DEATH.turn) return; DEATH.error = () => errorText(e); DEATH.found = null; }
  DEATH.busy = ''; if (ROUTE.id === 'death') paintDeath();
}

/* o que falta para as mortes chegarem sozinhas */
function deathsMissing() {
  if (!TAURI) return empty(tr('common.open_app'), tr('death.only_app'));
  if (SESSIONS.error) return empty(tr('death.cannot_open'), `${esc(SESSIONS.error)} ${tr('ledger.kept_safe')}`);
  const { state: reading, names } = SESSIONS.told, allow = button(tr('common.allow'), { kind: 'pri', data: 'data-game="allow"' });
  if (reading === 'ask') return empty(tr('death.ask'), LOG_READS(), allow);
  if (reading === 'off') return empty(tr('session.off'), tr('death.off_note'), allow);
  if (reading === 'missing') return NO_SESSIONS.missing();
  if (names.length) return empty(tr('death.none'), tr('death.none_note'));
  return GAME.state === 'pick' ? empty(tr('game.pick', { build: esc(D.build) }), tr('death.whose_note'), `<div class="acts">${GAME_NOTES.pick()[2]}</div>`)
    : empty(tr('session.whose'), tr('death.whose_note'), button(tr('session.choose'), { data: 'data-go="settings"' }));
}
const deathItem = (d, shown) => `<button type="button" class="li sesr" data-death="${esc(d.id)}" aria-pressed="${d === shown}"><span><b class="b">${esc(d.name || tr('session.unknown_area'))}</b>${d.level ? ` <span class="m">${tr('session.area_level', { level: d.level })}</span>` : ''}</span><span class="r m">${sessionName({ start: d.at })}</span></button>`;
function deathFacts(d, list) {
  const fact = (label, value) => `<div><span class="m">${label}</span><b>${value}</b></div>`;
  return panel(esc(d.name || tr('session.unknown_area')), `<p class="m">${sessionName({ start: d.at })}${d.level ? `, ${tr('session.area_level', { level: d.level })}` : ''}</p><div class="sesf">${fact(tr('death.your_level'), d.reached ?? '—')}${fact(tr('death.time_there'), d.name ? lasted(d.stayed) : '—')}${fact(tr('death.deaths_there'), d.name ? fmt(list.filter(x => x.name === d.name && x.who === d.who).length) : '—')}</div>`);
}
const weakKind = kind => kindName(kind)[1].toLowerCase();
function weakHtml(d, newest) {
  const m = DEATHS.saved[d.id]?.measured, title = tr('death.weak_point'), waits = newest && SESSIONS.told.state === 'on';
  if (!m && DEATHS.failed?.id === d.id) return panel(title, `<p class="no" role="alert">${esc(errorText(DEATHS.failed.error))}</p><div class="acts">${button(tr('death.try_again'), { icon: 'refresh', id: 'death-again' })}</div>`);
  if (!m) return panel(title, waits && DEATHS.tried !== d.id ? `<p class="m" role="status">${busyMark} ${tr('death.measuring')}</p>` : empty(tr('death.not_measured'), tr('death.not_measured_note')));
  const { hits, weakest, resists, chances, changes } = m.found, least = hits[weakest], kind = weakest && weakKind(weakest);
  const low = ELEMENTS().filter(([k]) => resists[k].missing >= 1).map(([k, l]) => tr('death.low_resist', { kind: l.toLowerCase(), now: resists[k].now, missing: resists[k].missing })), chance = chanceList(chances);
  const rows = DAMAGES().filter(([k]) => hits[k]).map(([k, l, c]) => ({ icon: tinted(`m_${c}`, c), label: l, value: hits[k], color: color(c) })).sort((a, b) => a.value - b.value);
  const old = d.reached && d.reached !== m.level ? `<div class="note">${tag('warn', tr('death.other_level', { game: d.reached, save: m.level }), 'wa')}</div>` : '';
  const from = `<p class="m">${tr('death.measured_with', { build: esc(m.build), level: m.level, ago: ago(m.modified) })}</p>`;
  if (!weakest) return panel(title, `${old}<p>${tr('death.no_weak_point')}</p>${from}`);
  return `${panel(title, `<div class="dres">${old}<div><b class="bign">${fmt(least)}</b><p class="was">${tr('death.weak_hit', { kind })}</p></div>
      <p><b>${tr('death.not_proof')}</b> ${tr('death.not_proof_note')}</p><div><h3 class="b">${tr('death.each_kind')}</h3>${ranks(rows)}</div>
      ${m.monster ? `<p>${tr('death.monster', { level: d.level, damage: m.monster, times: fmt(least / m.monster, 1) })} <span class="m">${tr('death.monster_note')}</span></p>` : ''}
      <p>${low.length ? tr('death.low_resists', { list: LIST.format(low) }) : tr('death.resists_full')}</p><p>${chance.length ? tr('death.has_chances', { list: LIST.format(chance) }) : tr('death.no_chances')}</p>${from}</div>`)}
    ${changes.length ? panel(tr('death.raises'), `<p class="m din">${tr('death.raises_note')}</p>${changes.map(c => `<div class="li simr"><span class="simn"><b>${hitChange(c, c.amount)}</b><small>${tr('death.goes_from', { kind, from: least, to: c.most, gain: fmt(pct(c.most, least)) })}</small></span></div>`).join('')}`, { flush: true }) : ''}`;
}
function paintWeak() {
  const box = $('#death-weak'), list = deathList(), d = shownDeath(); if (!box || !d) return;
  box.innerHTML = weakHtml(d, d === list[0]);
  if ($('#death-again')) $('#death-again').onclick = () => { DEATHS.failed = null; DEATHS.tried = ''; paintWeak(); measureNewest(); };
}
/* quase sempre o app já mediu depois da morte; aqui entra a que aconteceu com ele fechado */
async function measureNewest() {
  const newest = deathList()[0]; if (!newest || SESSIONS.told.state !== 'on' || DEATHS.saved[newest.id]?.measured || DEATHS.measuring || DEATHS.tried === newest.id) return;
  DEATHS.measuring = newest.id;
  try { await api.measureDeath(); DEATHS.saved = await api.deaths(); } catch (error) { DEATHS.failed = { id: newest.id, error }; }
  DEATHS.tried = newest.id; DEATHS.measuring = ''; if (ROUTE.id === 'death') paintWeak();
}
const recapForm = f => `<div class="row dth"><div class="stack">${panel(tr('death.hit'), `<div class="stack"><div class="dfs">${DAMAGES().map(([k, l, c]) => `<div class="field"><span class="m"><span class="dkind">${tinted(`m_${c}`, c)}${l}</span></span>${amount(`hit-${k}`, { value: f.hit[k] || '', placeholder: '0', label: tr(`death.damage_${k}`), data: `data-hit-kind="${k}"` })}</div>`).join('')}</div>
      <div class="field"><span class="m">${tr('death.value_is')}</span>${seg('hit-after', [['after', tr('death.value_after')], ['before', tr('death.value_before')]], f.after ? 'after' : 'before')}</div>
      <div class="acts">${button(tr('death.calculate'), { kind: 'pri', id: 'death-run' })}</div></div>`)}
    ${panel(tr('death.active'), '<div id="death-effects"></div>', { flush: true })}
    ${panel(tr('death.assumes'), '<ul class="how2" id="death-supposed" style="margin:0"></ul>')}</div>
    <div class="stack" id="death-out" aria-live="polite"></div></div>`;

PAGES.death = {
  async need() {
    const part = location.hash.split('/')[1];
    if (part || ROUTE.id !== 'death') Object.assign(DEATHS, { at: part ? decodeURIComponent(part) : '', typing: false });
    await needSessions(); if (!TAURI) return;
    try { DEATHS.saved = await api.deaths(); DEATHS.error = null; } catch (error) { DEATHS.saved = {}; DEATHS.error = error; }
  },
  top: () => `<span class="m t2">${tr('death.top', { build: esc(D.build), level: D.char.level, ago: ago(D.modified) })}</span><span class="sp"></span>${button(tr('death.session_deaths'), { icon: 'k_clock', kind: 'gh', data: 'data-go="session"' })}`,
  html() {
    const f = deathState(), list = deathList(), d = shownDeath(), open = DEATHS.typing || !!DEATH.found || !!f.dirty;
    const auto = d ? `${sessionNotes()}<div class="row dls">${panel(tr('session.deaths'), `<div class="dlist">${list.map(x => deathItem(x, d)).join('')}</div>`, { flush: true })}<div class="stack">${deathFacts(d, list)}${DEATHS.error ? empty(tr('death.cannot_open'), `${esc(errorText(DEATHS.error))} ${tr('ledger.kept_safe')}`) : '<div class="stack" id="death-weak" aria-live="polite"></div>'}</div></div>` : deathsMissing();
    return `${auto}<section class="pan"><button type="button" class="li simr" id="death-fold" aria-expanded="${open}" aria-controls="death-form"><span class="simn"><b>${tr('death.has_recap')}</b><small>${tr(d ? 'death.has_recap_note' : 'death.has_recap_alone')}</small></span>${glyph('down')}</button></section><div id="death-form"${open ? '' : ' hidden'}>${recapForm(f)}</div>`;
  },
  run() {
    const f = state.death, page = $('.dth');
    runSessions(); paintWeak(); measureNewest();
    $$('[data-death]').forEach(b => { b.onclick = () => { DEATHS.at = b.dataset.death; DEATHS.typing = false; route(); }; });
    $('#death-fold').onclick = e => { const on = DEATHS.typing = e.currentTarget.getAttribute('aria-expanded') !== 'true'; e.currentTarget.setAttribute('aria-expanded', on); $('#death-form').hidden = !on; if (on) $('[data-hit-kind]').focus(); };
    /* outro golpe pode ter outros efeitos que importam; uma resposta a caminho também deixa de valer */
    const forget = () => { forgetDeath(); paintDeath(); };
    $$('[data-hit-kind]').forEach(box => { box.oninput = () => { markNumber(box); f.hit = { ...f.hit, [box.dataset.hitKind]: box.value }; f.dirty = true; save(); if (DEATH.found || DEATH.effects || DEATH.error || DEATH.busy) forget(); }; box.onkeydown = e => { if (e.key === 'Enter') askDeath('hit'); }; });
    onSeg('hit-after', k => { const asked = DEATH.found; f.after = k === 'after'; f.dirty = true; save(); forget(); if (asked) askDeath('hit'); });
    $('#death-run').onclick = () => askDeath('hit');
    const put = (id, value) => {
      const effect = DEATH.effects?.find(o => o.id === id); if (effect && !f.marked.some(o => o.id === id)) f.marked = [...f.marked, effect];
      f.active = { ...f.active, [id]: value }; f.dirty = true; save(); paintEffects(); askDeath('hit');
    };
    page.addEventListener('click', e => {
      if (e.target.closest('#death-find')) return askDeath('effects');
      const b = e.target.closest('[data-effect]'); if (b) put(b.dataset.effect, b.getAttribute('aria-checked') !== 'true');
    });
    onSteps($('#death-effects'), (id, n) => put(id, n || false));
    paintDeath();
  }
};
/* com a tela aberta, a morte nova aparece sozinha, mas não troca a que a pessoa está completando */
listen('game-news', ({ payload }) => { if (!payload.deaths || ROUTE.id !== 'death') return; if (DEATHS.typing || state.death.dirty) DEATHS.at = shownDeath()?.id || ''; route(); });
