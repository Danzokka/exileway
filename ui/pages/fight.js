/* damage of a whole fight: the engine of Path of Building with the conditions that the person really keeps up */
const ENEMIES = [['map', 'Monstro de mapa', 'sem resistência extra'], ['map_boss', 'Chefe de mapa', 'resistências de chefe'], ['pinnacle', 'Pináculo', 'o alvo padrão do PoB'], ['uber', 'Uber', 'o mais resistente']];
const NOT_CONDITIONS = ['ignoreJewelLimits', 'enemyMaxResist'];
const OPPOSITES = { conditionFullLife: 'conditionLowLife', conditionLowLife: 'conditionFullLife' };
const MAX_METRES = 10, MOST_HITS = 10, MEASURED_AT_ONCE = 6, SMALLEST_GAIN = .05;
const FIGHT = { now: null, busy: false, measuring: false, error: '', turn: 0, timer: 0 };
const freshFight = () => ({ key: labKey(), enemy: 'pinnacle', distance: 20, uptime: 100, hits: 1, active: null, options: null, result: null });
function fightState() { if (state.fight?.key !== labKey()) { state.fight = freshFight(); FIGHT.now = null; } return state.fight; }
const conditions = () => (state.fight.options || []).filter(o => !NOT_CONDITIONS.includes(o.id));
const conditionName = o => CONDITION_NAMES[o.id] || o.label.replace(/\?$/, '');
/* what really lands: time attacking and hits of one use on the same target */
const landed = dps => dps * state.fight.uptime / 100 * state.fight.hits;
const metres = units => fmt(units / 10, units % 10 ? 1 : 0);

async function runFight() {
  const f = fightState(), turn = ++FIGHT.turn; FIGHT.busy = true; FIGHT.error = '';
  try {
    const now = await api.tool('fight_damage', { enemy: f.enemy, distance: f.distance, active: f.active || undefined });
    if (turn !== FIGHT.turn || f !== state.fight) return false;
    FIGHT.now = now; f.active ??= Object.fromEntries(now.options.filter(o => o.on).map(o => [o.id, o.on]));
    f.options ??= now.options;
    f.result = now.average; save();
  } catch (e) { if (turn === FIGHT.turn) FIGHT.error = errorText(e); }
  if (turn === FIGHT.turn) FIGHT.busy = false;
  return turn === FIGHT.turn;
}
const conditionRow = o => {
  const on = state.fight.active?.[o.id], gain = o.gain > SMALLEST_GAIN ? gainCell('CombinedDPS', o.gain, { text: `${sgn(o.gain, 1)}%` }) : '<span></span>';
  return o.kind === 'count' ? `<div class="li cond"><span>${esc(conditionName(o))}</span>${stepper(o.id, Number(on) || 0, conditionName(o))}</div>`
    : `<button type="button" class="li cond" role="switch" aria-checked="${!!on}" data-cond="${esc(o.id)}"><span>${esc(conditionName(o))}</span>${gain}<span class="swt"><i></i></span></button>`;
};
function conditionLists() {
  const useful = conditions().filter(o => state.fight.active?.[o.id] || o.gain > SMALLEST_GAIN).sort((a, b) => (b.gain || 0) - (a.gain || 0)), mine = useful.filter(o => o.used), others = useful.filter(o => !o.used);
  return [mine, others];
}
function paintConditions() {
  const [mine, others] = conditionLists(), box = $('#cond-mine'); if (!box) return;
  const held = document.activeElement?.dataset?.cond;
  box.innerHTML = mine.map(conditionRow).join('') || (FIGHT.measuring ? '' : '<p class="m" style="padding:0 14px 14px">Nenhum mod da sua build depende de uma condição que mude o dano.</p>');
  if (FIGHT.measuring) box.insertAdjacentHTML('beforeend', `<p class="m li" role="status" style="grid-template-columns:14px 1fr">${busyMark}Medindo quanto cada condição vale</p>`);
  $('#cond-others').innerHTML = others.map(conditionRow).join(''); $('#cond-others').closest('section').hidden = !others.length;
  if (held) $(`[data-cond="${CSS.escape(held)}"]`)?.focus();
}
function paintFight() {
  const box = $('#fight-out'), now = FIGHT.now, f = state.fight; if (!box) return;
  if (FIGHT.error) { box.innerHTML = `<p class="no" role="alert">${esc(FIGHT.error)}</p>`; return; }
  if (!now) { box.innerHTML = `<div class="skel" style="display:grid;gap:14px">${[60, 90, 75].map(w => `<i style="width:${w}%;justify-self:start"></i>`).join('')}</div>`; return; }
  const total = landed(now.average), top = Math.max(total, now.standard), cut = now.threshold, open_ = landed(now.opening), end = landed(now.finish);
  const drain = now.mana.cost * f.uptime / 100 - now.mana.gain, lasts = drain > 0 ? now.mana.pool / drain : 0, slow = open_ ? (1 - cut) / open_ : 0, fast = end ? cut / end : 0, whole = slow + fast || 1;
  const versus = (label, value, c) => `<div><p><span>${label}</span><b>${fmt(value)}</b></p>${meter(value / (top || 1), { color: c })}</div>`;
  box.innerHTML = `<b class="bign" style="font-size:48px;line-height:52px">${fmt(total)}</b><p class="was">${Math.abs(total - now.standard) >= 1 ? `${signed(pct(total, now.standard), 1, '%')} <span class="m">sobre o DPS do Path of Building</span>` : 'igual ao DPS do Path of Building'}</p>
    <div class="vs">${versus('Dano real, por segundo', total, 'var(--ac)')}${versus('DPS do Path of Building', now.standard, 'var(--ink3)')}</div>
    <p class="m" style="margin-bottom:6px">Ao longo da vida do alvo</p>
    <div class="life"><span style="--w:${slow / whole * 100}" data-tip="${esc(tip(`De 100% a ${fmt(cut * 100)}% da vida`, `${fmt(open_)} por segundo`))}">${fmt(open_)}<small>até sobrar ${fmt(cut * 100)}%</small></span><span style="--w:${fast / whole * 100}" data-tip="${esc(tip(`Últimos ${fmt(cut * 100)}% da vida`, `${fmt(end)} por segundo`, 'Conta os mods contra alvo com pouca vida'))}">${fmt(end)}<small>no fim</small></span></div>
    <p class="d" style="font-size:12px;margin-top:5px">A largura é o tempo que cada parte leva.</p>
    <div style="margin-top:14px">${[['k_dps', 'ac', 'Por acerto', fmt(now.hit)], ['m_speed', 'plain', mainGem().kind === 'spell' ? 'Usos por segundo' : 'Ataques por segundo', fmt(now.speed, 2)], ['m_mana', 'mana', 'Mana por segundo', `${sgn(-drain)}`]].map(([icon, c, l, v]) => `<div class="mrow" style="grid-template-columns:18px 1fr auto">${tinted(icon, c)}<span>${l}</span><b>${v}</b></div>`).join('')}</div>
    <div class="note">${lasts ? tag('m_mana', lasts < 60 ? `Sem frasco, a mana acaba em ${fmt(lasts, lasts < 10 ? 1 : 0)} s batendo sem parar` : 'A mana aguenta mais de um minuto', lasts < 60 ? 'wa' : 'ok') : tag('m_mana', 'A mana se paga sozinha', 'ok')}</div>`;
}

PAGES.fight = {
  title: 'Dano real',
  top: () => `<span class="m t2">${esc(mainGem().name)}</span><span class="sp"></span>${button('Voltar ao padrão do PoB', { icon: 'refresh', kind: 'gh', data: 'id="fight-reset"' })}`,
  html() {
    const f = fightState(), shots = Math.min(MOST_HITS, Math.max(FIGHT.now?.projectiles || 1, f.hits));
    return `<div class="row fgt"><div class="stack">${panel('A luta', `<div class="fset"><div class="field"><span class="m">Alvo</span><div class="foe" id="foe" role="group" aria-label="Alvo">${ENEMIES.map(([k, l, note]) => `<button type="button" data-foe="${k}" aria-pressed="${k === f.enemy}"><b>${l}</b><small>${note}</small></button>`).join('')}</div></div>
        <div class="field"><span class="m">Distância do alvo<b class="b"><span id="far-n">${metres(f.distance)}</span> m</b></span>${slider('far', { min: 0, max: MAX_METRES * 10, value: f.distance, label: 'Distância do alvo em decímetros' })}</div>
        <div class="field"><span class="m">Tempo batendo<b class="b"><span id="up-n">${f.uptime}</span>%</b></span>${slider('up', { min: 10, max: 100, value: f.uptime, label: 'Tempo batendo, em porcentagem' })}</div>
        <div class="field" id="hits-row"${shots > 1 ? '' : ' hidden'}><span class="m" data-tip="Acertos por uso no mesmo alvo|O Path of Building conta 1|Aumente se mais de um projétil acerta o mesmo alvo">Acertos por uso no mesmo alvo<b class="b" id="hits-n">${f.hits}</b></span>${slider('hits', { min: 1, max: Math.max(2, shots), value: f.hits, label: 'Acertos por uso no mesmo alvo' })}</div></div>`)}
        ${panel('Condições que a sua build usa', '<div id="cond-mine"></div>', { flush: true })}
        ${panel('Efeitos que alguém pode te dar', '<div id="cond-others"></div>', { flush: true })}
        <p class="m">A conta é do motor do Path of Building. Ele mostra um retrato: pináculo a 2 m, com estas condições desligadas. Aqui você liga o que acontece na sua luta.</p></div>
      <section class="pan out"><header><h2>Dano por segundo na luta</h2></header><div class="in" id="fight-out" aria-live="polite"></div></section></div>`;
  },
  run() {
    const f = state.fight;
    const again = () => { clearTimeout(FIGHT.timer); $('#fight-out').classList.add('stale'); FIGHT.timer = setTimeout(async () => { if (await runFight()) { $('#fight-out')?.classList.remove('stale'); paintFight(); } }, 250); };
    const light = () => { save(); paintFight(); };
    paintFight(); paintConditions();
    $('#foe').onclick = e => { const b = e.target.closest('[data-foe]'); if (!b) return; $$('#foe button').forEach(x => x.setAttribute('aria-pressed', x === b)); f.enemy = b.dataset.foe; again(); };
    onSlide('far', v => { f.distance = v; $('#far-n').textContent = metres(v); again(); });
    onSlide('up', v => { f.uptime = v; $('#up-n').textContent = v; light(); });
    onSlide('hits', v => { f.hits = v; $('#hits-n').textContent = v; light(); });
    const lists = $('.fgt');
    lists.addEventListener('click', e => { const b = e.target.closest('[data-cond]'); if (!b) return; const id = b.dataset.cond, on = !f.active?.[id]; f.active = { ...f.active, [id]: on }; if (!on) delete f.active[id]; else delete f.active[OPPOSITES[id]]; paintConditions(); again(); });
    onSteps(lists, (id, n) => { f.active = { ...f.active, [id]: n }; if (!n) delete f.active[id]; again(); });
    $('#fight-reset').onclick = () => { state.fight = { ...freshFight(), options: f.options }; FIGHT.now = null; save(); go('fight'); };
    (async () => {
      if (!FIGHT.now) { const shots = $('#hits-row').hidden; if (!await runFight()) return; if (shots && FIGHT.now?.projectiles > 1 && ROUTE.id === 'fight') return route(); paintFight(); paintConditions(); }
      if (FIGHT.measuring || FIGHT.error) return;
      // small batches, so other screens can use the engine in between
      const waiting = () => conditions().filter(o => o.gain == null).slice(0, MEASURED_AT_ONCE).map(o => o.id);
      FIGHT.measuring = true;
      try {
        for (let ids = waiting(); ids.length && ROUTE.id === 'fight' && f === state.fight; ids = waiting()) {
          paintConditions();
          const { options } = await api.tool('fight_damage', { measure: ids }), gains = new Map(options.map(o => [o.id, o.gain]));
          f.options = f.options.map(o => ids.includes(o.id) ? { ...o, gain: gains.get(o.id) ?? 0 } : o); save();
        }
      } catch (e) { complain(e); }
      FIGHT.measuring = false; paintConditions();
    })();
  }
};
/* what the header of the character shows */
const fightLine = () => { const f = state.fight?.key === labKey() && state.fight.result ? state.fight : null; return `<button type="button" class="fightgo" data-go="fight">${navIcon('fight').replace('class="nv"', 'class="g"')}${f ? `<span>Na luta <b>${fmt(landed(f.result))}</b></span>` : '<span>Ver o dano real</span>'}${glyph('right')}</button>`; };
