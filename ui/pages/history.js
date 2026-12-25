/* versões do personagem em uso: os números ao longo do tempo e o que mudou entre duas datas */
const PAST = { list: null, error: '', from: 0, to: 0, failed: new Set(), busy: false };
const PAST_LENSES = [['CombinedDPS', 'DPS'], ['TotalEHP', 'Vida efetiva'], ['level', 'Nível']];
const PAST_STATS = [['CombinedDPS', 'DPS'], ['TotalEHP', 'Vida efetiva'], ['Life', 'Vida'], ['EnergyShield', 'Escudo'], ['Armour', 'Armadura'], ['Evasion', 'Evasão'], ...ELEMENTS.map(([k, l]) => [`${k}Resist`, `Resistência a ${l.toLowerCase()}`, '%'])];
const ENGINE_NOTE = 'Medidos por versões diferentes do motor do Path of Building ou com outra skill principal. A diferença não é só do personagem, por isso não aparece.';
const pastAt = at => PAST.list?.find(v => v.at === at);
const hasStats = v => Object.keys(v.stats).length > 0;
const pastTag = v => v.comparable ? '' : PAST.failed.has(v.at) ? tag('warn', hasStats(v) ? 'número antigo' : 'não deu para medir', 'wa') : tag('k_clock', hasStats(v) ? 'número antigo' : 'esperando medição');

/* o nível vem do save; os outros números só entram no gráfico quando são do motor de hoje */
const pastPoints = (list, lens) => list.filter(v => lens === 'level' || v.comparable && v.stats[lens] != null).map(v => ({ at: v.at, level: v.level, value: lens === 'level' ? v.level : v.stats[lens] }));

function pastNumbers({ from, to }) {
  const same = from.comparable && to.comparable, value = (v, k, unit = '') => v.stats[k] == null ? '—' : `${fmt(v.stats[k])}${unit}`;
  const change = (k, unit) => { const a = from.stats[k], b = to.stats[k]; return a == null || b == null ? '' : Math.round(a) === Math.round(b) ? '<span class="d">igual</span>' : unit || !a ? signed(b - a, 0, unit) : signed(pct(b, a), 1, '%'); };
  const rows = PAST_STATS.filter(([k]) => from.stats[k] || to.stats[k]).map(([k, l, unit]) => `<tr><th scope="row">${l}</th><td>${value(from, k, unit)}</td><td>${value(to, k, unit)}</td>${same ? `<td>${change(k, unit)}</td>` : ''}</tr>`).join('');
  return `${same ? '' : `<div class="note">${tag('warn', ENGINE_NOTE, 'wa')}</div>`}<table class="pastn"><thead><tr><th scope="col">Número</th><th scope="col">Antes</th><th scope="col">Depois</th>${same ? '<th scope="col">Diferença</th>' : ''}</tr></thead><tbody><tr><th scope="row">Nível</th><td>${from.level}</td><td>${to.level}</td>${same ? `<td>${from.level === to.level ? '<span class="d">igual</span>' : signed(to.level - from.level)}</td>` : ''}</tr>${rows}</tbody></table>`;
}

const gemPower = ([level, quality]) => `${level}${quality ? ` (${quality}% de qualidade)` : ''}`;
const pastItem = ({ slot, item }, came) => changeRow(came, itemPic(item.name, item.base), item.name, esc([slotName(slot), ...item.implicits, ...item.mods].join(', ')));
function pastChanges(c) {
  const levels = c.levels.map(g => `<div class="vch">${gemPic(g.name)}<span><p>${esc(g.name)}</p><small>nível ${gemPower(g.from)} → ${gemPower(g.to)}</small></span>${tag('swap', 'mudou')}</div>`);
  const rows = stageChanges({ ...c, state: 'kept', items: { gone: [], came: [] } }, changeGroup('Itens', bothSides(c.items, pastItem)) + changeGroup('Nível das gemas', levels));
  const notes = [c.main && `A skill principal passou de ${esc(c.main[0] || 'nenhuma')} para ${esc(c.main[1] || 'nenhuma')}.`, c.setup && 'Mudaram também opções do Path of Building que afetam a conta, como a aba Config, gemas desligadas ou atributos da árvore.'].filter(Boolean);
  const any = [c.items, c.gems, c.passives].some(x => x.gone.length || x.came.length) || c.supports.length || c.levels.length;
  return `${notes.map(n => `<p class="m">${n}</p>`).join('')}${any ? rows : '<p class="m">Itens, gemas e passivas iguais.</p>'}`;
}

const pastOptions = () => [...PAST.list].reverse().map(v => [String(v.at), `${savedAt(v.at)}, nível ${v.level}`]);
let pastTurn = 0;
async function paintCompared() {
  const box = $('#past-diff'), turn = ++pastTurn; if (!box) return;
  if (PAST.from === PAST.to) { box.innerHTML = '<p class="m">Escolha duas datas diferentes.</p>'; return; }
  box.innerHTML = `<p class="acts">${busyMark}<span>Comparando</span></p>`;
  let html; try {
    const found = await api.historyCompare(PAST.from, PAST.to);
    [found.from, found.to].forEach(v => Object.assign(pastAt(v.at) || {}, v));
    html = `${pastNumbers(found)}<div class="stack" style="gap:12px;margin-top:16px">${pastChanges(found.changes)}</div>`;
  } catch (e) { html = `<p class="no">${esc(errorText(e))}</p>`; }
  if (turn !== pastTurn || !box.isConnected) return;
  box.innerHTML = html; paintNodeArt(box); paintPastList(); measurePast();
}

const pastRow = (v, last) => `<button type="button" class="li pastr" data-i="${v.at}" aria-pressed="false"><span><b class="b">${savedAt(v.at)}</b><small class="m">nível ${v.level}</small></span><span class="acts">${last ? tag('check', 'atual', 'ok') : ''}${pastTag(v)}</span><span class="r">${hasStats(v) ? `<b class="b">${fmt(v.stats.CombinedDPS)}</b> <small class="m">de DPS</small><br>${fmt(v.stats.TotalEHP)} <small class="m">de vida efetiva</small>` : '<span class="m">sem números</span>'}</span></button>`;
let pastChart;
function paintPastList() {
  const list = $('#past-list'); if (!list) return;
  const open = $('[aria-pressed=true]', list)?.dataset.i, held = list.contains(document.activeElement) && document.activeElement.dataset.i;
  list.innerHTML = [...PAST.list].reverse().map((v, i) => pastRow(v, !i)).join('');
  if (open) $(`[data-i="${open}"]`, list)?.setAttribute('aria-pressed', 'true');
  if (held) $(`[data-i="${held}"]`, list)?.focus({ preventScroll: true });
  const lens = PAST_LENSES.some(l => l[0] === state.pastLens) ? state.pastLens : 'CombinedDPS', points = pastPoints(PAST.list, lens), away = PAST.list.length - points.length, name = PAST_LENSES.find(l => l[0] === lens)[1];
  $('#past-note').textContent = away ? `${plural(away, 'versão', 'versões')} fora do gráfico, sem número atual.` : '';
  if (pastChart) { dropCharts(); pastChart = null; }
  const plot = $('#past-plot'); plot.innerHTML = ''; plot.setAttribute('aria-label', `${name} em ${plural(points.length, 'versão', 'versões')}`);
  if (points.length) pastChart = lineChart('past-plot', { labels: points.map(p => new Date(p.at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })), values: points.map(p => p.value), on: points.length - 1, pick: i => $(`#past-list [data-i="${points[i].at}"]`)?.click(), tip: i => [savedAt(points[i].at), [lens === 'level' ? `nível ${points[i].level}` : `${fmt(points[i].value)} de ${lens === 'TotalEHP' ? 'vida efetiva' : 'DPS'}`, ...(lens === 'level' ? [] : [`nível ${points[i].level}`])]] });
}

/* uma por vez, só com esta tela aberta e sem outra medição em andamento, para não ocupar o motor de quem está usando o app */
async function measurePast() {
  if (PAST.busy) return; PAST.busy = true;
  try {
    while (ROUTE.id === 'history' && !LIVE_ENGINE.collecting) {
      const next = PAST.list?.findLast(v => !v.comparable && !PAST.failed.has(v.at)); if (!next) break;
      try { const { version } = await api.historyVersion(next.at); Object.assign(pastAt(next.at) || {}, version); } catch { PAST.failed.add(next.at); }
      paintPastList();
    }
  } finally { PAST.busy = false; }
}

const PAST_HITS = DAMAGES.map(([k, l]) => [`${k}MaximumHitTaken`, `Maior golpe de ${l.toLowerCase()}`]);
let openedPast = 0;
async function openPast(key) {
  const at = +key, v = pastAt(at), title = `Versão de ${savedAt(at)}`; if (!v) return; openedPast = at;
  openSide(title, `<section class="sec"><p class="acts" role="status">${busyMark}<span>Medindo esta versão</span></p></section>`);
  let seen; try { seen = await api.historyVersion(at); } catch (e) { PAST.failed.add(at); if (openedPast === at && ROUTE.id === 'history') { openSide(title, `<section class="sec"><p class="no">${esc(errorText(e))}</p></section>`); paintPastList(); } return; }
  Object.assign(pastAt(at) || {}, seen.version); if (openedPast !== at || ROUTE.id !== 'history' || $('#side').classList.contains('shut')) return;
  const { now } = seen, fact = (l, n, unit = '') => n == null ? '' : `<div class="mrow" style="grid-template-columns:1fr auto"><span class="m">${l}</span><b>${fmt(n)}${unit}</b></div>`;
  openSide(title, `<section class="sec"><p>${esc(seen.ascendancy && seen.ascendancy !== 'None' ? seen.ascendancy : seen.class)}, nível ${seen.version.level}, ${plural(seen.passives, 'passiva')}</p>${seen.main ? `<p class="m">Skill principal: ${esc(seen.main)}</p>` : ''}</section>
    <section class="sec"><h3>Números</h3>${PAST_STATS.map(([k, l, unit]) => fact(l, now[k], unit)).join('')}${fact('Spirit livre', now.SpiritUnreserved)}${PAST_HITS.map(([k, l]) => fact(l, now[k])).join('')}</section>
    ${section('Equipamento', seen.gear.map(({ slot, item }) => `<div class="vch">${itemPic(item.name, item.base)}<span><p class="${esc(item.rarity)}">${esc(item.name)}</p><small>${esc([slotName(slot), ...item.implicits, ...item.mods].join(', '))}</small></span></div>`))}
    ${section('Gemas', seen.groups.filter(g => g.gems.length).map(({ gems: [skill, ...supports] }) => `<div class="vch">${gemPic(skill.name)}<span><p>${esc(skill.name)}</p><small>nível ${gemPower([skill.level, skill.quality])}${supports.length ? `, com ${esc(LIST.format(supports.map(s => s.name)))}` : ''}</small></span></div>`))}`);
  paintPastList();
}

PAGES.history = {
  title: 'Histórico',
  async need() {
    PAST.list = null; PAST.error = ''; PAST.failed.clear(); if (!TAURI) return;
    try { PAST.list = await api.historyList(); } catch (e) { PAST.error = errorText(e); return; }
    await needTree();
    const [last, before] = [PAST.list.at(-1), PAST.list.at(-2)];
    if (!pastAt(PAST.from) || !pastAt(PAST.to)) { PAST.from = (before || last).at; PAST.to = last.at; }
  },
  top: () => `<span class="m t2">${esc(D.build)}${PAST.list ? `, ${plural(PAST.list.length, 'versão guardada', 'versões guardadas')} neste computador` : ''}</span><span class="sp"></span>`,
  html() {
    if (PAST.error) return empty('Não deu para abrir o histórico', `${esc(PAST.error)} O app não apaga nem troca o que está guardado.`);
    if (!PAST.list) return empty('Abra pelo aplicativo', 'O histórico só existe no app instalado.');
    const two = PAST.list.length > 1;
    return `${panel('Linha do tempo', '<div class="plot" id="past-plot" role="img" style="height:220px;flex:none"></div><p class="m" id="past-note" role="status"></p>', { action: seg('past-lens', PAST_LENSES, state.pastLens || 'CombinedDPS') })}
      <div class="row pasts">${panel('Versões', '<div id="past-list"></div>', { flush: true })}
      ${panel('O que mudou', two ? `<div class="pastc"><div class="field"><span class="m">Antes</span>${select('past-from', pastOptions(), String(PAST.from), { label: 'Versão de antes', full: true })}</div><div class="field"><span class="m">Depois</span>${select('past-to', pastOptions(), String(PAST.to), { label: 'Versão de depois', full: true })}</div></div><div id="past-diff" role="status"></div>` : empty('Só há uma versão', 'A próxima entra quando você mudar o personagem e salvar no Path of Building com o app aberto.'))}</div>`;
  },
  run() {
    pastChart = null; if (!PAST.list) return;
    onSeg('past-lens', k => { state.pastLens = k; save(); paintPastList(); });
    paintPastList(); onPick('past-list', openPast);
    if (PAST.list.length > 1) { ['from', 'to'].forEach(side => onSelect(`past-${side}`, pastOptions(), at => { PAST[side] = +at; paintCompared(); })); paintCompared(); }
    else measurePast();
  }
};
