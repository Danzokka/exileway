/* versões do personagem em uso: os números ao longo do tempo e o que mudou entre duas datas */
const PAST = { list: null, error: null, from: 0, to: 0, failed: new Set(), busy: false };
const PAST_LENSES = () => [['CombinedDPS', 'DPS'], ['TotalEHP', tr('common.ehp')], ['level', tr('common.level')]];
const PAST_STATS = () => [['CombinedDPS', 'DPS'], ['TotalEHP', tr('common.ehp')], ['Life', tr('common.life')], ['EnergyShield', tr('common.es')], ['Armour', tr('common.armour')], ['Evasion', tr('common.evasion')], ...ELEMENTS().map(([k]) => [`${k}Resist`, tr(`history.resist_${k}`), '%'])];
const pastAt = at => PAST.list?.find(v => v.at === at);
const hasStats = v => Object.keys(v.stats).length > 0;
const pastTag = v => v.comparable ? '' : PAST.failed.has(v.at) ? tag('warn', tr(hasStats(v) ? 'history.old_number' : 'history.not_measured'), 'wa') : tag('k_clock', tr(hasStats(v) ? 'history.old_number' : 'history.waiting'));

/* o nível vem do save; os outros números só entram no gráfico quando são do motor de hoje */
const pastPoints = (list, lens) => list.filter(v => lens === 'level' || v.comparable && v.stats[lens] != null).map(v => ({ at: v.at, level: v.level, value: lens === 'level' ? v.level : v.stats[lens] }));

function pastNumbers({ from, to }) {
  const same = from.comparable && to.comparable, value = (v, k, unit = '') => v.stats[k] == null ? '—' : `${fmt(v.stats[k])}${unit}`;
  const change = (k, unit) => { const a = from.stats[k], b = to.stats[k]; return a == null || b == null ? '' : Math.round(a) === Math.round(b) ? `<span class="d">${tr('history.same')}</span>` : unit || !a ? signed(b - a, 0, unit) : signed(pct(b, a), 1, '%'); };
  const rows = PAST_STATS().filter(([k]) => from.stats[k] || to.stats[k]).map(([k, l, unit]) => `<tr><th scope="row">${l}</th><td>${value(from, k, unit)}</td><td>${value(to, k, unit)}</td>${same ? `<td>${change(k, unit)}</td>` : ''}</tr>`).join('');
  return `${same ? '' : `<div class="note">${tag('warn', tr('history.engine_note'), 'wa')}</div>`}<table class="pastn"><thead><tr><th scope="col">${tr('history.number')}</th><th scope="col">${tr('history.before')}</th><th scope="col">${tr('history.after')}</th>${same ? `<th scope="col">${tr('history.difference')}</th>` : ''}</tr></thead><tbody><tr><th scope="row">${tr('common.level')}</th><td>${from.level}</td><td>${to.level}</td>${same ? `<td>${from.level === to.level ? `<span class="d">${tr('history.same')}</span>` : signed(to.level - from.level)}</td>` : ''}</tr>${rows}</tbody></table>`;
}

const gemPower = ([level, quality]) => quality ? tr('history.power', { level, quality }) : level;
const pastItem = ({ slot, item }, came) => changeRow(came, itemPic(item.name, item.base), item.name, esc([slotName(slot), ...item.implicits, ...item.mods].join(', ')));
function pastChanges(c) {
  const levels = c.levels.map(g => `<div class="vch">${gemPic(g.name)}<span><p>${esc(g.name)}</p><small>${tr('history.level_change', { from: gemPower(g.from), to: gemPower(g.to) })}</small></span>${tag('swap', tr('history.changed'))}</div>`);
  const rows = stageChanges({ ...c, state: 'kept', items: { gone: [], came: [] } }, changeGroup(tr('library.items'), bothSides(c.items, pastItem)) + changeGroup(tr('history.gem_levels'), levels));
  const notes = [c.main && tr('history.main_changed', { from: esc(c.main[0] || tr('history.none')), to: esc(c.main[1] || tr('history.none')) }), c.setup && tr('history.setup_changed')].filter(Boolean);
  const any = [c.items, c.gems, c.passives].some(x => x.gone.length || x.came.length) || c.supports.length || c.levels.length;
  return `${notes.map(n => `<p class="m">${n}</p>`).join('')}${any ? rows : `<p class="m">${tr('history.all_same')}</p>`}`;
}

const pastOptions = () => [...PAST.list].reverse().map(v => [String(v.at), tr('history.option', { date: savedAt(v.at), level: v.level })]);
let pastTurn = 0;
async function paintCompared() {
  const box = $('#past-diff'), turn = ++pastTurn; if (!box) return;
  if (PAST.from === PAST.to) { box.innerHTML = `<p class="m">${tr('history.pick_two')}</p>`; return; }
  box.innerHTML = `<p class="acts">${busyMark}<span>${tr('history.comparing')}</span></p>`;
  let html; try {
    const found = await api.historyCompare(PAST.from, PAST.to);
    [found.from, found.to].forEach(v => Object.assign(pastAt(v.at) || {}, v));
    html = `${pastNumbers(found)}<div class="stack" style="gap:12px;margin-top:16px">${pastChanges(found.changes)}</div>`;
  } catch (e) { html = `<p class="no">${esc(errorText(e))}</p>`; }
  if (turn !== pastTurn || !box.isConnected) return;
  box.innerHTML = html; paintNodeArt(box); paintPastList(); measurePast();
}

const pastRow = (v, last) => `<button type="button" class="li pastr" data-i="${v.at}" aria-pressed="false"><span><b class="b">${savedAt(v.at)}</b><small class="m">${tr('common.level_n', { level: v.level })}</small></span><span class="acts">${last ? tag('check', tr('history.current'), 'ok') : ''}${pastTag(v)}</span><span class="r">${hasStats(v) ? `${tr('history.row_dps', { amount: fmt(v.stats.CombinedDPS) })}<br>${tr('history.row_ehp', { amount: fmt(v.stats.TotalEHP) })}` : `<span class="m">${tr('history.no_numbers')}</span>`}</span></button>`;
let pastChart;
function paintPastList() {
  const list = $('#past-list'); if (!list || !PAST.list) return;
  const open = $('[aria-pressed=true]', list)?.dataset.i, held = list.contains(document.activeElement) && document.activeElement.dataset.i;
  list.innerHTML = [...PAST.list].reverse().map((v, i) => pastRow(v, !i)).join('');
  if (open) $(`[data-i="${open}"]`, list)?.setAttribute('aria-pressed', 'true');
  if (held) $(`[data-i="${held}"]`, list)?.focus({ preventScroll: true });
  const lens = PAST_LENSES().some(l => l[0] === state.pastLens) ? state.pastLens : 'CombinedDPS', points = pastPoints(PAST.list, lens), away = PAST.list.length - points.length, name = PAST_LENSES().find(l => l[0] === lens)[1];
  $('#past-note').textContent = away ? tr('history.left_out', { n: away }) : '';
  if (pastChart) { dropCharts(); pastChart = null; }
  const plot = $('#past-plot'); plot.innerHTML = ''; plot.setAttribute('aria-label', tr('history.chart_of', { name, n: points.length }));
  if (points.length) pastChart = lineChart('past-plot', { labels: points.map(p => new Date(p.at).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit' })), values: points.map(p => p.value), on: points.length - 1, pick: i => $(`#past-list [data-i="${points[i].at}"]`)?.click(), tip: i => [savedAt(points[i].at), [...(lens === 'level' ? [] : [tr(lens === 'TotalEHP' ? 'character.of_ehp' : 'common.of_dps', { amount: fmt(points[i].value) })]), tr('common.level_n', { level: points[i].level })]] });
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

const PAST_HITS = () => DAMAGES().map(([k]) => [`${k}MaximumHitTaken`, tr(`character.hit_${k}`)]);
let openedPast = 0;
async function openPast(key) {
  const at = +key, v = pastAt(at), title = tr('history.version_of', { date: savedAt(at) }); if (!v) return; openedPast = at;
  openSide(title, `<section class="sec"><p class="acts" role="status">${busyMark}<span>${tr('history.measuring')}</span></p></section>`);
  let seen; try { seen = await api.historyVersion(at); } catch (e) { PAST.failed.add(at); if (openedPast === at && ROUTE.id === 'history') { openSide(title, `<section class="sec"><p class="no">${esc(errorText(e))}</p></section>`); paintPastList(); } return; }
  Object.assign(pastAt(at) || {}, seen.version); if (openedPast !== at || ROUTE.id !== 'history' || $('#side').classList.contains('shut')) return;
  const { now } = seen, fact = (l, n, unit = '') => n == null ? '' : `<div class="mrow" style="grid-template-columns:1fr auto"><span class="m">${l}</span><b>${fmt(n)}${unit}</b></div>`;
  openSide(title, `<section class="sec"><p>${tr('history.summary', { name: esc(seen.ascendancy && seen.ascendancy !== 'None' ? seen.ascendancy : seen.class), level: seen.version.level, n: seen.passives })}</p>${seen.main ? `<p class="m">${tr('history.main', { name: esc(seen.main) })}</p>` : ''}</section>
    <section class="sec"><h3>${tr('history.numbers')}</h3>${PAST_STATS().map(([k, l, unit]) => fact(l, now[k], unit)).join('')}${fact(tr('effects.SpiritUnreserved'), now.SpiritUnreserved)}${PAST_HITS().map(([k, l]) => fact(l, now[k])).join('')}</section>
    ${section(tr('nav.gear'), seen.gear.map(({ slot, item }) => `<div class="vch">${itemPic(item.name, item.base)}<span><p class="${esc(item.rarity)}">${esc(item.name)}</p><small>${esc([slotName(slot), ...item.implicits, ...item.mods].join(', '))}</small></span></div>`))}
    ${section(tr('nav.gems'), seen.groups.filter(g => g.gems.length).map(({ gems: [skill, ...supports] }) => `<div class="vch">${gemPic(skill.name)}<span><p>${esc(skill.name)}</p><small>${tr(supports.length ? 'history.gem_with' : 'common.level_n', { level: gemPower([skill.level, skill.quality]), supports: esc(LIST.format(supports.map(s => s.name))) })}</small></span></div>`))}`);
  paintPastList();
}

PAGES.history = {
  async need() {
    PAST.list = null; PAST.error = null; PAST.failed.clear(); if (!TAURI) return;
    try { PAST.list = await api.historyList(); } catch (e) { PAST.error = e; return; }
    await needTree();
    const [last, before] = [PAST.list.at(-1), PAST.list.at(-2)];
    if (!pastAt(PAST.from) || !pastAt(PAST.to)) { PAST.from = (before || last).at; PAST.to = last.at; }
  },
  top: () => `<span class="m t2">${PAST.list ? tr('history.top', { build: esc(D.build), n: PAST.list.length }) : esc(D.build)}</span><span class="sp"></span>`,
  html() {
    if (PAST.error) return empty(tr('history.cannot_open'), `${esc(errorText(PAST.error))} ${tr('history.kept_safe')}`);
    if (!PAST.list) return empty(tr('common.open_app'), tr('history.only_app'));
    const two = PAST.list.length > 1;
    return `${panel(tr('history.timeline'), '<div class="plot" id="past-plot" role="img" style="height:220px;flex:none"></div><p class="m" id="past-note" role="status"></p>', { action: seg('past-lens', PAST_LENSES(), state.pastLens || 'CombinedDPS') })}
      <div class="row pasts">${panel(tr('history.versions'), '<div id="past-list"></div>', { flush: true })}
      ${panel(tr('nav.changes'), two ? `<div class="pastc"><div class="field"><span class="m">${tr('history.before')}</span>${select('past-from', pastOptions(), String(PAST.from), { label: tr('history.version_before'), full: true })}</div><div class="field"><span class="m">${tr('history.after')}</span>${select('past-to', pastOptions(), String(PAST.to), { label: tr('history.version_after'), full: true })}</div></div><div id="past-diff" role="status"></div>` : empty(tr('history.only_one'), tr('history.only_one_note')))}</div>`;
  },
  run() {
    pastChart = null; if (!PAST.list) return;
    onSeg('past-lens', k => { state.pastLens = k; save(); paintPastList(); });
    paintPastList(); onPick('past-list', openPast);
    if (PAST.list.length > 1) { ['from', 'to'].forEach(side => onSelect(`past-${side}`, pastOptions(), at => { PAST[side] = +at; paintCompared(); })); paintCompared(); }
    else measurePast();
  }
};
