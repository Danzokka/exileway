/* sessões de jogo montadas com os eventos do log, os mapas de todas elas e o app junto com o jogo */
const SESSIONS = { told: null, list: [], error: '', at: 0, mark: '' };
/* quem volta depois de uma queda continua a mesma sessão; o silêncio longo só decide quando o log não diz que o jogo fechou */
const BACK_SOON = 10 * 6e4, LONG_SILENCE = 3 * 36e5, HOUR = 36e5;
const logTime = text => text ? new Date(text).getTime() : NaN;

function sessionsIn({ events, areas, names, levels = {}, last }) {
  const list = [], reached = {}; let now = null, place = null, shut = false;
  const mine = new Set(names), start = at => { now = { start: at, end: at, away: 0, hideout: 0, other: 0, maps: new Map(), deaths: [], levels: [] }; list.push(now); place = null; };
  /* o tempo até `at` é de onde a pessoa estava */
  const stay = at => {
    const spent = Math.max(0, at - now.end); now.end = Math.max(now.end, at);
    if (place) place.time += spent;
    if (place?.map) place.map.time += spent; else now[place?.kind === 'hideout' ? 'hideout' : 'other'] += spent;
  };
  const step = at => {
    if (!now || at - now.end >= (shut ? BACK_SOON : LONG_SILENCE)) start(at);
    else if (shut) { now.away += Math.max(0, at - now.end); now.end = Math.max(now.end, at); } else stay(at);
    shut = false;
  };
  for (const e of events) {
    const at = logTime(e.at);
    if (e.kind === 'opened') {
      const closed = logTime(e.closed); if (now && closed - now.end < LONG_SILENCE) stay(closed);
      place = null; shut = true; step(at); continue;
    }
    step(at);
    if (e.kind === 'area') {
      const { name, kind } = areas[e.id], key = `${e.id}|${e.level}|${e.seed}`; place = { name, kind, level: e.level, time: 0 };
      if (kind === 'map') { if (!now.maps.has(key)) now.maps.set(key, { id: e.id, name, level: e.level, at, time: 0, deaths: 0 }); place.map = now.maps.get(key); }
    } else if (e.kind === 'death' && mine.has(e.name)) { now.deaths.push({ at, id: e.at, who: e.name, name: place?.name, level: place?.level, stayed: place && (place.map || place).time, reached: reached[e.name] ?? (logTime(levels[e.name]?.at) <= at ? levels[e.name].level : undefined) }); if (place?.map) place.map.deaths++; }
    else if (e.kind === 'level' && mine.has(e.name)) { reached[e.name] = e.level; now.levels.push({ at, who: e.name, level: e.level }); }
  }
  const end = logTime(last); if (now && end > now.end && end - now.end < LONG_SILENCE) stay(end);
  return list.map(s => ({ ...s, maps: [...s.maps.values()], time: s.end - s.start - s.away })).filter(s => s.time > 0);
}
const mapTime = s => s.maps.reduce((n, m) => n + m.time, 0);
/* um mapa por linha, somando todas as sessões, o que mais mata primeiro */
function mapsIn(list) {
  const all = new Map();
  list.flatMap(s => s.maps).forEach(m => { const row = all.get(m.name) || { name: m.name, runs: 0, time: 0, deaths: 0, low: m.level, high: m.level }; all.set(m.name, { ...row, runs: row.runs + 1, time: row.time + m.time, deaths: row.deaths + m.deaths, low: Math.min(row.low, m.level), high: Math.max(row.high, m.level) }); });
  return [...all.values()].sort((a, b) => b.deaths - a.deaths || b.runs - a.runs);
}
function lasted(ms) {
  const s = Math.round(ms / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60);
  return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : m ? `${m} min${s % 60 && m < 10 ? ` ${s % 60} s` : ''}` : `${s} s`;
}
const hourOf = at => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
const sessionName = s => `${new Date(s.start).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' })}, ${hourOf(s.start)}`;

async function needSessions() {
  if (!TAURI) return;
  try { SESSIONS.told = await api.gameEvents(); SESSIONS.error = ''; } catch (e) { SESSIONS.told = null; SESSIONS.list = []; SESSIONS.error = errorText(e); }
  const t = SESSIONS.told; if (t) SESSIONS.list = sessionsIn(t).reverse();
  if (!SESSIONS.list.some(s => s.start === SESSIONS.at)) SESSIONS.at = 0;
  SESSIONS.mark = JSON.stringify([SESSIONS.error, t && [t.state, t.playing, t.names, t.events.length, t.events.at(-1)]]);
}
const sessionShown = () => SESSIONS.list.find(s => s.start === SESSIONS.at) || SESSIONS.list[0];
const NO_SESSIONS = {
  ask: () => empty(tr('session.ask'), LOG_READS(), button(tr('common.allow'), { kind: 'pri', data: 'data-game="allow"' })),
  off: () => empty(tr('session.off'), tr('session.off_note'), button(tr('session.open_settings'), { data: 'data-go="settings"' })),
  missing: () => empty(tr('session.missing'), tr('session.missing_note'), button(tr('session.open_settings'), { data: 'data-go="settings"' })),
  on: () => empty(tr('session.none'), tr('session.none_note'))
};
const sessionsMissing = () => !TAURI ? empty(tr('common.open_app'), tr('session.only_app'))
  : SESSIONS.error ? empty(tr('session.cannot_open'), `${esc(SESSIONS.error)} ${tr('ledger.kept_safe')}`)
  : SESSIONS.list.length ? '' : NO_SESSIONS[SESSIONS.told.state]();
const runSessions = () => { $('#page').onclick = async e => { if (!['session', 'maps', 'death'].includes(ROUTE.id) || !e.target.closest('[data-game],[data-claim]')) return; await onGame(e); route(); }; };
const sessionNotes = () => {
  const { names, state: reading } = SESSIONS.told;
  return `${reading === 'on' ? '' : `<p class="m">${tr('session.stopped')}</p>`}${names.length ? '' : `<section class="gnote">${navIcon('character')}<span><b>${tr('session.whose')}</b><small>${tr('session.whose_note')}</small></span><div class="acts">${button(tr('session.choose'), { data: 'data-go="settings"' })}</div></section>`}`;
};

/* o maior golpe de cada tipo que o personagem em uso aguenta, do mais fraco para o mais forte */
function weakest() {
  const now = D.maxhit[D.char.level] || D.base;
  return ranks(DAMAGES().map(([k, l, c]) => ({ icon: tinted(`m_${c}`, c), label: k === 'Physical' ? l : tr('session.kind_resist', { kind: l, resist: fmt(D.base[`${k}Resist`]) }), value: now[`${k}MaximumHitTaken`], color: color(c) })).sort((a, b) => a.value - b.value));
}
const deathRow = d => `<div class="li sesr"><span><b class="b">${esc(d.name || tr('session.unknown_area'))}</b>${d.level ? ` <span class="m">${tr('session.area_level', { level: d.level })}</span>` : ''}</span><span class="r m">${esc(d.who)}, ${hourOf(d.at)}</span></div>`;
function deathsHtml(s) {
  if (!SESSIONS.told.names.length) return `<p class="m">${tr('session.no_names')}</p>`;
  if (!s.deaths.length) return `<p class="m">${tr('session.no_deaths_here')}</p>`;
  const other = GAME.name && !s.deaths.some(d => d.who === GAME.name);
  return `<div class="note">${tag('warn', tr('session.log_silent'), 'wa')}</div><div class="sesl">${[...s.deaths].reverse().map(deathRow).join('')}</div>
    <h3 class="sesh">${tr('session.weakest')}</h3><p class="m">${tr('session.biggest_hit', { build: esc(D.build) })}${other ? ` ${tr('session.other_died')}` : ''}</p>${weakest()}<div class="acts">${button(tr('session.explain'), { data: 'data-go="death"' })}</div>`;
}
function sessionHtml(s) {
  const n = s.maps.length, inMaps = mapTime(s), known = SESSIONS.told.names.length, rest_ = s.time - inMaps - s.hideout;
  const fact = (label, value) => `<div><span class="m">${label}</span><b>${value}</b></div>`;
  const parts = [{ label: tr('nav.maps'), value: inMaps, color: 'var(--ac)' }, { label: tr('session.hideout'), value: s.hideout, color: 'var(--gold)' }, { label: tr('session.elsewhere'), value: rest_, color: 'var(--ink3)' }].filter(p => p.value > 0).map(p => ({ ...p, text: lasted(p.value) }));
  const levels = s.levels.map(l => `<div class="li sesr"><span><b class="b">${tr('session.reached', { level: l.level })}</b></span><span class="r m">${esc(l.who)}, ${hourOf(l.at)}</span></div>`).join('');
  return `${sessionNotes()}<section class="pan"><div class="in"><div class="sesf">${fact(tr('nav.maps'), fmt(n))}${fact(tr('session.maps_per_hour'), n ? fmt(n / (s.time / HOUR), 1) : '—')}${fact(tr('session.time_per_map'), n ? lasted(inMaps / n) : '—')}${fact(tr('session.in_hideout'), lasted(s.hideout))}${fact(tr('session.deaths'), known ? fmt(s.deaths.length) : '—')}${fact(tr('session.levels'), known ? fmt(s.levels.length) : '—')}</div>${share(parts)}${legend(parts)}</div></section>
    ${earningsHtml(s)}
    <div class="row sess">${panel(tr('session.maps_here'), n ? [...s.maps].reverse().map(m => `<div class="li sesr"><span><b class="b">${esc(m.name)}</b> <span class="m">${tr('common.level_n', { level: m.level })}</span></span><span class="r">${m.deaths ? `<span class="no">${tr('session.n_deaths', { n: m.deaths })}</span> ` : ''}${lasted(m.time)} <span class="m">${tr('ledger.at', { time: hourOf(m.at) })}</span></span></div>`).join('') : `<div class="in"><p class="m">${tr('session.no_maps_here')}</p></div>`, { flush: true })}
    <div class="stack">${panel(tr('session.deaths'), deathsHtml(s))}${levels ? panel(tr('session.levels'), levels, { flush: true }) : ''}</div></div>`;
}
PAGES.session = {
  need: () => Promise.all([needSessions(), needLedger()]),
  top() {
    const s = sessionShown(); if (!s) return '<span class="sp"></span>';
    const live = SESSIONS.told.playing && s === SESSIONS.list[0];
    return `<span class="m t2">${tr(live ? 'session.top_live' : 'session.top', { time: lasted(s.time), end: hourOf(s.end) })}</span><span class="sp"></span>${select('session-at', sessionOptions(), String(s.start), { label: tr('nav.session') })}`;
  },
  html: () => sessionsMissing() || sessionHtml(sessionShown()),
  run() { runSessions(); runEarnings(); if (SESSIONS.list.length) onSelect('session-at', sessionOptions(), at => { SESSIONS.at = +at; route(); }); }
};
const sessionOptions = () => SESSIONS.list.map(s => [String(s.start), sessionName(s), { end: tr('session.n_maps', { n: s.maps.length }) }]);

/* uma sessão ao lado da outra, para ver se o ritmo e as mortes mudaram */
function sessionLine(s) {
  const n = s.maps.length, known = SESSIONS.told.names.length;
  return `<button type="button" class="li sesr" data-at="${s.start}"><span><b class="b">${sessionName(s)}</b> <span class="m">${tr('session.played', { time: lasted(s.time) })}</span></span><span class="r">${n ? tr('session.rate', { rate: fmt(n / (s.time / HOUR), 1) }) : `<span class="m">${tr('session.no_maps')}</span>`}${known ? `, ${s.deaths.length ? `<span class="no">${tr('session.n_deaths', { n: s.deaths.length })}</span>` : `<span class="m">${tr('session.no_deaths')}</span>`}` : ''}</span></button>`;
}
PAGES.maps = {
  need: needSessions,
  top: () => `<span class="m t2">${SESSIONS.list.length ? tr('session.maps_top', { n: SESSIONS.list.length }) : ''}</span><span class="sp"></span>`,
  html() {
    const missing = sessionsMissing(), rows = missing ? [] : mapsIn(SESSIONS.list), known = SESSIONS.told?.names.length;
    if (missing) return missing;
    if (!rows.length) return empty(tr('session.no_maps_yet'), tr('session.no_maps_yet_note'));
    return `${sessionNotes()}${panel(tr('session.all_maps'), `<table class="pastn"><thead><tr>${['session.map', 'common.level', 'session.runs', 'session.average_time', 'session.deaths'].map(key => `<th scope="col">${tr(key)}</th>`).join('')}</tr></thead><tbody>${rows.map(m => `<tr><th scope="row">${esc(m.name)}</th><td>${m.low === m.high ? m.low : tr('session.level_range', { low: m.low, high: m.high })}</td><td>${fmt(m.runs)}</td><td>${lasted(m.time / m.runs)}</td><td>${known ? fmt(m.deaths) : '—'}</td></tr>`).join('')}</tbody></table>`)}${panel(tr('session.by_session'), `<div id="by-session">${SESSIONS.list.slice(0, 20).map(sessionLine).join('')}</div>`, { flush: true })}`;
  },
  run() { runSessions(); $('#by-session')?.addEventListener('click', e => { const b = e.target.closest('[data-at]'); if (b) { SESSIONS.at = +b.dataset.at; go('session'); } }); }
};

/* com a tela aberta, uma morte ou um mapa novo aparece sozinho */
setInterval(async () => {
  if (!D || !TAURI || document.hidden || !['session', 'maps'].includes(ROUTE.id)) return;
  const was = SESSIONS.mark; await needSessions(); if (SESSIONS.mark !== was && ['session', 'maps'].includes(ROUTE.id)) route();
}, 5000);
listen('game-closed', async () => {
  if (!D) return; await needSessions(); const s = SESSIONS.list[0]; if (['session', 'maps'].includes(ROUTE.id)) route();
  if (s && SESSIONS.told.state === 'on') say({ icon: navIcon('session'), text: tr('session.ended', { time: lasted(s.time), n: s.maps.length }), value: tr('session.see_summary'), run: () => { SESSIONS.at = 0; go('session'); } });
});

/* o app junto com o jogo, em Configurações; só no Windows */
const ON_GAME = () => ['off', 'window', 'overlay'].map(k => [k, tr(`session.on_game_${k}`)]);
const presenceSection = () => CHOICES.presence ? section_('computer', tr('session.presence'), tr('session.presence_note'), '<div class="stack" style="gap:8px" id="presence-box"></div>') : '';
function paintPresence() {
  const box = $('#presence-box'); if (!box) return;
  const { onGame: act, startWithSystem: auto } = CHOICES.settings, tray = act !== 'off';
  box.innerHTML = `<div class="field"><span class="m">${tr('session.on_game')}</span>${select('set-on-game', ON_GAME(), act, { label: tr('session.on_game'), full: true })}</div><p class="m">${tr(tray ? 'session.close_to_tray' : 'session.close_quits')}</p>
    <div class="krow gamerow">${glyph('computer')}<span><b>${tr('session.autostart')}</b><small class="m">${tr(tray ? 'session.autostart_tray' : 'session.autostart_window')}</small></span><button type="button" role="switch" aria-checked="${auto}" aria-label="${tr('session.autostart')}" id="set-auto"><span class="swt" style="display:block"><i></i></span></button></div>`;
  const put = async (change, id) => { try { await api.choose(change); Object.assign(CHOICES.settings, change); } catch (e) { complain(e); } paintPresence(); $(id)?.focus({ preventScroll: true }); };
  onSelect('set-on-game', ON_GAME(), k => put({ onGame: k }, '#set-on-game')); $('#set-auto').onclick = () => put({ startWithSystem: !auto }, '#set-auto');
}
