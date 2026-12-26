/* um golpe recebido: a pessoa digita o que o Death Recap mostrou, e o motor diz o que cada defesa segurou */
/* `error` é uma função que escreve o erro, para ele seguir a troca de idioma */
const DEATH = { found: null, effects: null, busy: '', error: null, turn: 0 };
const deathState = () => { if (state.death?.key !== labKey()) { state.death = { key: labKey(), hit: {}, after: true, ...pickHit(state.death), active: {}, marked: [] }; Object.assign(DEATH, { found: null, effects: null, error: null }); } return state.death; };
/* outro personagem não herda os efeitos ligados, só o golpe digitado */
const pickHit = old => old ? { hit: old.hit, after: old.after } : {};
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
function verdictHtml(r) {
  const parts = POOLS.map(([k, color]) => ({ label: tr(`death.pool_${k}`), color, value: r.lost[k] || 0 })).filter(p => p.value >= 1);
  const other = Object.entries(r.lost).filter(([k, n]) => n >= 1 && k !== 'overkill' && !POOLS.some(p => p[0] === k)).reduce((sum, [, n]) => sum + n, 0);
  if (other) parts.push({ label: tr('death.pool_other'), color: 'var(--ink3)', value: other });
  const chaos = r.types.some(t => t.type === 'Chaos') && r.lost.energyShield >= 1;
  const { evade, block, deflect, deflected } = r.chances, chance = [evade >= 1 && tr('death.evade', { chance: evade }), block >= 1 && tr('death.block', { chance: block }), deflect >= 1 && deflect < 100 && tr('death.deflect', { chance: deflect, part: deflected })].filter(Boolean);
  return `<div><b class="bign ${r.alive ? '' : 'no'}">${fmt(Math.abs(r.margin))}</b><p class="was">${tr(r.alive ? 'death.left_over' : 'death.too_much')}</p></div>
    ${r.alive ? `<p class="m">${tr('death.already_hurt')}</p>` : ''}
    <div><p class="m">${tr('death.spent')}</p>${share(parts)}${legend(parts)}${chaos ? `<p class="m">${tr('death.chaos_shield')}</p>` : ''}</div>
    <p class="m">${chance.length ? tr('death.chances', { list: LIST.format(chance) }) : tr('death.no_chances')}</p>`;
}
const deathAssumptions = after => [
  tr(after ? 'death.assumes_after' : 'death.assumes_before'), tr('death.assumes_save', { build: esc(D.build), level: D.char.level }),
  tr('death.assumes_full'), tr('death.assumes_one_hit'), tr('death.assumes_monster'), tr('death.assumes_order')
];

function paintDeath() {
  const box = $('#death-out'), r = DEATH.found, f = state.death; if (!box) return;
  box.classList.toggle('stale', DEATH.busy === 'hit' && !!r);
  box.innerHTML = DEATH.error ? panel(tr('death.result'), `<p class="no" role="alert">${esc(DEATH.error())}</p>`)
    : r ? `${panel(tr('death.result'), `<div class="dres">${verdictHtml(r)}</div>`)}${panel(tr('death.stopped'), `<div class="dhits">${r.types.map(hitTypeHtml).join('')}</div>`)}${r.alive ? '' : panel(tr('death.would_save'), changesHtml(r), { flush: true })}`
    : panel(tr('death.result'), DEATH.busy === 'hit' ? `<p class="m" role="status">${busyMark} ${tr('death.calculating')}</p>` : empty(tr('death.type_hit'), tr('death.type_hit_note')));
  $('#death-supposed').innerHTML = deathAssumptions(f.after).map(text => `<li>${text}</li>`).join('');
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
async function askDeath(what) {
  const f = state.death, args = hitArgs(f);
  if (!args) { DEATH.error = () => tr('death.needs_value', { most: HIT_MOST }); DEATH.found = null; return paintDeath(); }
  const turn = ++DEATH.turn; DEATH.busy = what; DEATH.error = null; paintDeath();
  try {
    const answer = await api.tool('explain_hit', { ...args, effects: what === 'effects' });
    if (turn !== DEATH.turn || f !== state.death) return;
    if (what === 'effects') DEATH.effects = answer.effects; else DEATH.found = answer;
  } catch (e) { if (turn !== DEATH.turn) return; DEATH.error = () => errorText(e); DEATH.found = null; }
  DEATH.busy = ''; if (ROUTE.id === 'death') paintDeath();
}

PAGES.death = {
  top: () => `<span class="m t2">${tr('death.top', { build: esc(D.build), level: D.char.level, ago: ago(D.modified) })}</span><span class="sp"></span>${button(tr('death.session_deaths'), { icon: 'k_clock', kind: 'gh', data: 'data-go="session"' })}`,
  html() {
    const f = deathState();
    return `<div class="row dth"><div class="stack">${panel(tr('death.hit'), `<div class="stack"><div class="dfs">${DAMAGES().map(([k, l, c]) => `<div class="field"><span class="m"><span class="dkind">${tinted(`m_${c}`, c)}${l}</span></span>${amount(`hit-${k}`, { value: f.hit[k] || '', placeholder: '0', label: tr(`death.damage_${k}`), data: `data-hit-kind="${k}"` })}</div>`).join('')}</div>
        <div class="field"><span class="m">${tr('death.value_is')}</span>${seg('hit-after', [['after', tr('death.value_after')], ['before', tr('death.value_before')]], f.after ? 'after' : 'before')}</div>
        <div class="acts">${button(tr('death.calculate'), { kind: 'pri', id: 'death-run' })}</div></div>`)}
      ${panel(tr('death.active'), '<div id="death-effects"></div>', { flush: true })}
      ${panel(tr('death.assumes'), '<ul class="how2" id="death-supposed" style="margin:0"></ul>')}</div>
      <div class="stack" id="death-out" aria-live="polite"></div></div>`;
  },
  run() {
    const f = state.death, page = $('.dth');
    /* outro golpe pode ter outros efeitos que importam; uma resposta a caminho também deixa de valer */
    const forget = () => { DEATH.turn++; DEATH.busy = ''; DEATH.effects = null; DEATH.found = null; DEATH.error = null; paintDeath(); };
    $$('[data-hit-kind]').forEach(box => { box.oninput = () => { markNumber(box); f.hit = { ...f.hit, [box.dataset.hitKind]: box.value }; save(); if (DEATH.found || DEATH.effects || DEATH.error || DEATH.busy) forget(); }; box.onkeydown = e => { if (e.key === 'Enter') askDeath('hit'); }; });
    onSeg('hit-after', k => { const asked = DEATH.found; f.after = k === 'after'; save(); forget(); if (asked) askDeath('hit'); });
    $('#death-run').onclick = () => askDeath('hit');
    const put = (id, value) => {
      const effect = DEATH.effects?.find(o => o.id === id); if (effect && !f.marked.some(o => o.id === id)) f.marked = [...f.marked, effect];
      f.active = { ...f.active, [id]: value }; save(); paintEffects(); askDeath('hit');
    };
    page.addEventListener('click', e => {
      if (e.target.closest('#death-find')) return askDeath('effects');
      const b = e.target.closest('[data-effect]'); if (b) put(b.dataset.effect, b.getAttribute('aria-checked') !== 'true');
    });
    onSteps($('#death-effects'), (id, n) => put(id, n || false));
    paintDeath();
  }
};
