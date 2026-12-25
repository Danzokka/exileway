/* um golpe recebido: a pessoa digita o que o Death Recap mostrou, e o motor diz o que cada defesa segurou */
const DEATH = { found: null, effects: null, busy: '', error: '', turn: 0 };
const deathState = () => { if (state.death?.key !== labKey()) { state.death = { key: labKey(), hit: {}, after: true, ...pickHit(state.death), active: {}, marked: [] }; Object.assign(DEATH, { found: null, effects: null, error: '' }); } return state.death; };
/* outro personagem não herda os efeitos ligados, só o golpe digitado */
const pickHit = old => old ? { hit: old.hit, after: old.after } : {};
const HIT_MOST = 1e7;
const kindName = kind => DAMAGES.find(([k]) => k === kind);
/* nulo quando falta um valor ou um deles não serve */
function hitArgs({ hit, after, active }) {
  const typed = DAMAGES.map(([k]) => [k, readNumber(hit[k])]).filter(([, n]) => n !== 0);
  return typed.length && typed.every(([, n]) => n >= 1 && n <= HIT_MOST) ? { hit: Object.fromEntries(typed), after, active } : null;
}
const STEP_NAMES = {
  resistance: t => `Resistência${t.resist == null ? '' : ` (${fmt(t.resist)}%)`}`, armour: () => 'Armadura',
  reduction: () => 'Redução de dano', taken: () => 'Outros efeitos no dano que você recebe'
};
/* resistência e armadura aparecem mesmo quando não seguraram nada, porque isso também explica a morte */
const hitSteps = t => Object.keys(STEP_NAMES).map(id => ({ id, name: STEP_NAMES[id](t), by: t.steps[id] })).filter(s => Math.abs(s.by) >= 1 || s.id === 'armour' || s.id === 'resistance' && t.type !== 'Physical');
const CHANGE_NAMES = {
  resistance: c => `% de resistência a ${kindName(c.kind)[1].toLowerCase()}`, max_resistance: c => `% de resistência máxima a ${kindName(c.kind)[1].toLowerCase()}`,
  armour: () => ' de armadura', life: () => ' de vida máxima', energy_shield: () => ' de escudo de energia máximo', mana: () => ' de mana máxima'
};
const hitChange = (c, n) => `+${fmt(n)}${CHANGE_NAMES[c.id](c)}`;
const LIMIT_NOTES = { resistance: 'chega ao seu máximo' };
const limitNote = c => LIMIT_NOTES[c.id] || 'o maior mod que um item dá';
const POOLS = [['life', 'vida', 'var(--life)', 'Vida'], ['energyShield', 'escudo', 'var(--es)', 'Escudo de energia'], ['mana', 'mana', 'var(--mana)', 'Mana'], ['runicWard', 'ward', 'var(--plain)', 'Runic Ward']];

function hitTypeHtml(t) {
  const [, label, tone] = kindName(t.type), all = t.raw - t.taken;
  const row = (name, value, kind = '') => `<div class="mrow simv ${kind}"><span>${name}</span><b>${value}</b></div>`;
  const became = Object.entries(t.becomes || {}).map(([k, n]) => `${fmt(n)}% vira ${kindName(k)[1].toLowerCase()}`);
  return `<section class="dhit"><h3>${tinted(`m_${tone}`, tone)}${label}</h3>${row('Golpe antes das defesas', fmt(t.raw))}
    ${hitSteps(t).map(s => row(s.name, s.by >= 1 ? `tirou ${fmt(s.by)} <span class="m">(${fmt(s.by / t.raw * 100, 1)}%)</span>` : s.by <= -1 ? `<span class="no">somou ${fmt(-s.by)}</span>` : '<span class="m">não tirou nada</span>')).join('')}
    ${row('Passou pelas defesas', `${fmt(t.taken)} <span class="m">(${fmt((1 - all / t.raw) * 100, 1)}%)</span>`, 'dsum')}${became.length ? `<p class="m">Do golpe, ${LIST.format(became)} antes das defesas.</p>` : ''}</section>`;
}
function changesHtml(r) {
  if (r.alive) return '';
  const enough = r.changes.filter(c => c.amount), short = r.changes.filter(c => !c.amount).sort((a, b) => a.missing - b.missing);
  const row = (c, text, note) => `<div class="li simr"><span class="simn"><b>${text}</b><small>${note}</small></span></div>`;
  return `${enough.length ? `<p class="m din">Qualquer uma destas, sozinha, deixaria você de pé:</p>${enough.map(c => row(c, hitChange(c, c.amount), 'o menor valor que basta')).join('')}`
    : `<p class="din"><b>Nenhuma mudança sozinha evitaria esta morte.</b> <span class="m">Faltou segurar ${fmt(-r.margin)}.</span></p>`}
    ${short.length ? `<p class="m din">${enough.length ? 'Estas não bastam sozinhas' : 'O que cada uma ainda deixaria faltando'}:</p>${short.map(c => row(c, hitChange(c, c.limit), `${limitNote(c)}; ainda faltaria ${fmt(c.missing)}`)).join('')}` : ''}`;
}
function verdictHtml(r) {
  const parts = POOLS.map(([k, label, color]) => ({ label, color, value: r.lost[k] || 0 })).filter(p => p.value >= 1);
  const other = Object.entries(r.lost).filter(([k, n]) => n >= 1 && k !== 'overkill' && !POOLS.some(p => p[0] === k)).reduce((sum, [, n]) => sum + n, 0);
  if (other) parts.push({ label: 'outras proteções', color: 'var(--ink3)', value: other });
  const chaos = r.types.some(t => t.type === 'Chaos') && r.lost.energyShield >= 1;
  const { evade, block, deflect, deflected } = r.chances, chance = [evade >= 1 && `evadir (${fmt(evade)}%)`, block >= 1 && `bloquear (${fmt(block)}%)`, deflect >= 1 && deflect < 100 && `desviar (${fmt(deflect)}%, que tira ${fmt(deflected)}% do golpe)`].filter(Boolean);
  return `<div><b class="bign ${r.alive ? '' : 'no'}">${fmt(Math.abs(r.margin))}</b><p class="was">${r.alive ? 'é o que ainda sobraria. Com tudo cheio, este golpe sozinho não mata você' : 'a mais do que você aguenta com tudo cheio'}</p></div>
    ${r.alive ? '<p class="m">Você já devia estar ferido, ou levou mais de um golpe ou dano por tempo. Confira os valores digitados.</p>' : ''}
    <div><p class="m">O que o golpe gastou</p>${share(parts)}${legend(parts)}${chaos ? '<p class="m">Dano de caos gasta o escudo em dobro.</p>' : ''}</div>
    <p class="m">${chance.length ? `Você tinha chance de ${LIST.format(chance)}. É sorte, não redução: neste golpe não valeu, e por isso fica fora da conta.` : 'Evasão e bloqueio são chances, não redução, e o seu personagem não tem nenhuma das duas.'}</p>`;
}
const deathAssumptions = after => [
  after ? '<b>O valor digitado já passou pelas defesas.</b> O jogo não diz se é antes ou depois; troque acima se achar que é antes.' : '<b>O valor digitado é o golpe antes das defesas.</b> O jogo não diz se é antes ou depois; troque acima se achar que é depois.',
  `<b>A conta usa ${esc(D.build)}, nível ${D.char.level}, como está no save.</b> Se quem morreu foi outro personagem, ou se você trocou algo desde então, o resultado muda.`,
  'Vida, escudo e mana estavam cheios.',
  'Tudo veio num golpe só, por acerto. O recap soma o dano da janela: se foram vários golpes, a armadura segurou mais do que aqui, e dano por tempo ela não segura.',
  'O app não sabe quem bateu. Ele supõe um monstro comum, sem penetração; a tela Personagem usa o alvo do Path of Building, que no padrão é um boss de pináculo, e por isso o maior golpe de lá pode ser um pouco menor.',
  'As defesas entram nesta ordem: resistência, armadura, redução de dano e o resto. A soma é a mesma em outra ordem, mas a parte de cada uma muda.'
];

function paintDeath() {
  const box = $('#death-out'), r = DEATH.found, f = state.death; if (!box) return;
  box.classList.toggle('stale', DEATH.busy === 'hit' && !!r);
  box.innerHTML = DEATH.error ? panel('Resultado', `<p class="no" role="alert">${esc(DEATH.error)}</p>`)
    : r ? `${panel('Resultado', `<div class="dres">${verdictHtml(r)}</div>`)}${panel('Quanto cada defesa segurou', `<div class="dhits">${r.types.map(hitTypeHtml).join('')}</div>`)}${r.alive ? '' : panel('O que evitaria a morte', changesHtml(r), { flush: true })}`
    : panel('Resultado', DEATH.busy === 'hit' ? `<p class="m" role="status">${busyMark} Calculando o golpe</p>` : empty('Digite o golpe', 'Copie do Death Recap o dano de cada tipo e clique em Calcular.'));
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
  box.innerHTML = shown.map(row).join('') + (DEATH.busy === 'effects' ? `<p class="m din" role="status">${busyMark} Procurando o que mudaria este golpe</p>`
    : DEATH.effects ? shown.length ? '' : '<p class="m din">Nenhum efeito que o Path of Building conhece neste build muda este golpe.</p>'
    : `<div class="din"><p class="m">Charm, frasco, buff ou carga que estava ativo quando você morreu. O app procura os que mudariam este golpe.</p>${button('Procurar efeitos', { icon: 'search', id: 'death-find' })}</div>`);
  if (held) $(`[data-effect="${CSS.escape(held)}"]`)?.focus({ preventScroll: true });
}
async function askDeath(what) {
  const f = state.death, args = hitArgs(f);
  if (!args) { DEATH.error = `Digite o dano de pelo menos um tipo, de 1 a ${fmt(HIT_MOST)}.`; DEATH.found = null; return paintDeath(); }
  const turn = ++DEATH.turn; DEATH.busy = what; DEATH.error = ''; paintDeath();
  try {
    const answer = await api.tool('explain_hit', { ...args, effects: what === 'effects' });
    if (turn !== DEATH.turn || f !== state.death) return;
    if (what === 'effects') DEATH.effects = answer.effects; else DEATH.found = answer;
  } catch (e) { if (turn !== DEATH.turn) return; DEATH.error = errorText(e); DEATH.found = null; }
  DEATH.busy = ''; if (ROUTE.id === 'death') paintDeath();
}

PAGES.death = {
  title: 'Entender a morte',
  top: () => `<span class="m t2">${esc(D.build)}, nível ${D.char.level}, salvo ${ago(D.modified)}</span><span class="sp"></span>${button('Mortes da sessão', { icon: 'k_clock', kind: 'gh', data: 'data-go="session"' })}`,
  html() {
    const f = deathState();
    return `<div class="row dth"><div class="stack">${panel('O golpe', `<div class="stack"><div class="dfs">${DAMAGES.map(([k, l, c]) => `<div class="field"><span class="m"><span class="dkind">${tinted(`m_${c}`, c)}${l}</span></span>${amount(`hit-${k}`, { value: f.hit[k] || '', placeholder: '0', label: `Dano ${k === 'Physical' ? 'físico' : `de ${l.toLowerCase()}`}`, data: `data-hit-kind="${k}"` })}</div>`).join('')}</div>
        <div class="field"><span class="m">O valor do recap é</span>${seg('hit-after', [['after', 'Depois das defesas'], ['before', 'Antes das defesas']], f.after ? 'after' : 'before')}</div>
        <div class="acts">${button('Calcular', { kind: 'pri', id: 'death-run' })}</div></div>`)}
      ${panel('O que estava ativo', '<div id="death-effects"></div>', { flush: true })}
      ${panel('O que esta conta supõe', '<ul class="how2" id="death-supposed" style="margin:0"></ul>')}</div>
      <div class="stack" id="death-out" aria-live="polite"></div></div>`;
  },
  run() {
    const f = state.death, page = $('.dth');
    /* outro golpe pode ter outros efeitos que importam; uma resposta a caminho também deixa de valer */
    const forget = () => { DEATH.turn++; DEATH.busy = ''; DEATH.effects = null; DEATH.found = null; DEATH.error = ''; paintDeath(); };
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
