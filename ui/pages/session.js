/* sessões de jogo montadas com os eventos do log, os mapas de todas elas e o app junto com o jogo */
const SESSIONS = { told: null, list: [], error: '', at: 0, mark: '' };
/* quem volta depois de uma queda continua a mesma sessão; o silêncio longo só decide quando o log não diz que o jogo fechou */
const BACK_SOON = 10 * 6e4, LONG_SILENCE = 3 * 36e5, HOUR = 36e5;
const logTime = text => text ? new Date(text).getTime() : NaN;

function sessionsIn({ events, areas, names, last }) {
  const list = []; let now = null, place = null, shut = false;
  const mine = new Set(names), start = at => { now = { start: at, end: at, away: 0, hideout: 0, other: 0, maps: new Map(), deaths: [], levels: [] }; list.push(now); place = null; };
  /* o tempo até `at` é de onde a pessoa estava */
  const stay = at => {
    const spent = Math.max(0, at - now.end); now.end = Math.max(now.end, at);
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
      const { name, kind } = areas[e.id], key = `${e.id}|${e.level}|${e.seed}`; place = { name, kind, level: e.level };
      if (kind === 'map') { if (!now.maps.has(key)) now.maps.set(key, { id: e.id, name, level: e.level, at, time: 0, deaths: 0 }); place.map = now.maps.get(key); }
    } else if (e.kind === 'death' && mine.has(e.name)) { now.deaths.push({ at, who: e.name, name: place?.name, level: place?.level }); if (place?.map) place.map.deaths++; }
    else if (e.kind === 'level' && mine.has(e.name)) now.levels.push({ at, who: e.name, level: e.level });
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
const hourOf = at => new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const sessionName = s => `${new Date(s.start).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })}, ${hourOf(s.start)}`;

async function needSessions() {
  if (!TAURI) return;
  try { SESSIONS.told = await api.gameEvents(); SESSIONS.error = ''; } catch (e) { SESSIONS.told = null; SESSIONS.list = []; SESSIONS.error = errorText(e); }
  const t = SESSIONS.told; if (t) SESSIONS.list = sessionsIn(t).reverse();
  if (!SESSIONS.list.some(s => s.start === SESSIONS.at)) SESSIONS.at = 0;
  SESSIONS.mark = JSON.stringify([SESSIONS.error, t && [t.state, t.playing, t.names, t.events.length, t.events.at(-1)]]);
}
const sessionShown = () => SESSIONS.list.find(s => s.start === SESSIONS.at) || SESSIONS.list[0];
const NO_SESSIONS = {
  ask: () => empty('Quer um resumo de cada sessão?', LOG_READS, button('Permitir', { kind: 'pri', data: 'data-game="allow"' })),
  off: () => empty('A leitura do log está desligada', 'Sem ela o app não sabe quais mapas você fez.', button('Abrir Configurações', { data: 'data-go="settings"' })),
  missing: () => empty('Não achei o log do jogo', 'Diga em Configurações onde fica a pasta do Path of Exile 2.', button('Abrir Configurações', { data: 'data-go="settings"' })),
  on: () => empty('Nenhuma sessão ainda', 'Jogue um pouco e volte aqui. Por enquanto só reconheço o jogo em inglês.')
};
const sessionsMissing = () => !TAURI ? empty('Abra pelo aplicativo', 'As sessões só existem no app instalado.')
  : SESSIONS.error ? empty('Não deu para abrir as sessões', `${esc(SESSIONS.error)} O app não troca o que está guardado.`)
  : SESSIONS.list.length ? '' : NO_SESSIONS[SESSIONS.told.state]();
const runSessions = () => { $('#page').onclick = async e => { if (!['session', 'maps'].includes(ROUTE.id) || !e.target.closest('[data-game]')) return; await onGame(e); route(); }; };
const sessionNotes = () => {
  const { names, state: reading } = SESSIONS.told;
  return `${reading === 'on' ? '' : `<p class="m">A leitura do log parou. Aqui está só o que já tinha sido lido.</p>`}${names.length ? '' : `<section class="gnote">${navIcon('character')}<span><b>De quem são as mortes e os níveis?</b><small>O log mostra o grupo todo. Ligue o personagem do jogo ao seu build para contar só os seus.</small></span><div class="acts">${button('Escolher', { data: 'data-go="settings"' })}</div></section>`}`;
};

/* o maior golpe de cada tipo que o personagem em uso aguenta, do mais fraco para o mais forte */
function weakest() {
  const now = D.maxhit[D.char.level] || D.base;
  return ranks(DAMAGES.map(([k, l, c]) => ({ icon: tinted(`m_${c}`, c), label: `${l}${k === 'Physical' ? '' : ` <span class="m">resistência ${fmt(D.base[`${k}Resist`])}%</span>`}`, value: now[`${k}MaximumHitTaken`], color: color(c) })).sort((a, b) => a.value - b.value));
}
const deathRow = d => `<div class="li sesr"><span><b class="b">${esc(d.name || 'Área desconhecida')}</b>${d.level ? ` <span class="m">área de nível ${d.level}</span>` : ''}</span><span class="r m">${esc(d.who)}, ${hourOf(d.at)}</span></div>`;
function deathsHtml(s) {
  if (!SESSIONS.told.names.length) return '<p class="m">Sem saber qual personagem é o seu, o app não conta mortes.</p>';
  if (!s.deaths.length) return '<p class="m">Nenhuma morte nesta sessão.</p>';
  const other = GAME.name && !s.deaths.some(d => d.who === GAME.name);
  return `<div class="note">${tag('warn', 'O log não diz o que matou você.', 'wa')}</div><div class="sesl">${[...s.deaths].reverse().map(deathRow).join('')}</div>
    <h3 class="sesh">Defesas mais fracas</h3><p class="m">O maior golpe que ${esc(D.build)} aguenta hoje, pelo save${other ? '. Quem morreu foi outro personagem' : ''}.</p>${weakest()}<div class="acts">${button('Entender o golpe que matou', { data: 'data-go="death"' })}</div>`;
}
function sessionHtml(s) {
  const n = s.maps.length, inMaps = mapTime(s), known = SESSIONS.told.names.length, rest_ = s.time - inMaps - s.hideout;
  const fact = (label, value) => `<div><span class="m">${label}</span><b>${value}</b></div>`;
  const parts = [{ label: 'Mapas', value: inMaps, color: 'var(--ac)' }, { label: 'Hideout', value: s.hideout, color: 'var(--gold)' }, { label: 'Cidade, campanha e outras áreas', value: rest_, color: 'var(--ink3)' }].filter(p => p.value > 0).map(p => ({ ...p, text: lasted(p.value) }));
  const levels = s.levels.map(l => `<div class="li sesr"><span><b class="b">Nível ${l.level}</b></span><span class="r m">${esc(l.who)}, ${hourOf(l.at)}</span></div>`).join('');
  return `${sessionNotes()}<section class="pan"><div class="in"><div class="sesf">${fact('Mapas', fmt(n))}${fact('Mapas por hora', n ? fmt(n / (s.time / HOUR), 1) : '—')}${fact('Tempo por mapa', n ? lasted(inMaps / n) : '—')}${fact('No hideout', lasted(s.hideout))}${fact('Mortes', known ? fmt(s.deaths.length) : '—')}${fact('Níveis', known ? fmt(s.levels.length) : '—')}</div>${share(parts)}${legend(parts)}</div></section>
    ${earningsHtml(s)}
    <div class="row sess">${panel('Mapas desta sessão', n ? [...s.maps].reverse().map(m => `<div class="li sesr"><span><b class="b">${esc(m.name)}</b> <span class="m">nível ${m.level}</span></span><span class="r">${m.deaths ? `<span class="no">${plural(m.deaths, 'morte')}</span> ` : ''}${lasted(m.time)} <span class="m">às ${hourOf(m.at)}</span></span></div>`).join('') : '<div class="in"><p class="m">Nenhum mapa nesta sessão.</p></div>', { flush: true })}
    <div class="stack">${panel('Mortes', deathsHtml(s))}${levels ? panel('Níveis', levels, { flush: true }) : ''}</div></div>`;
}
PAGES.session = {
  title: 'Sessão', need: () => Promise.all([needSessions(), needLedger()]),
  top() {
    const s = sessionShown(); if (!s) return '<span class="sp"></span>';
    const live = SESSIONS.told.playing && s === SESSIONS.list[0];
    return `<span class="m t2">${lasted(s.time)} de jogo${live ? ', em andamento' : `, até ${hourOf(s.end)}`}</span><span class="sp"></span>${select('session-at', sessionOptions(), String(s.start), { label: 'Sessão' })}`;
  },
  html: () => sessionsMissing() || sessionHtml(sessionShown()),
  run() { runSessions(); runEarnings(); if (SESSIONS.list.length) onSelect('session-at', sessionOptions(), at => { SESSIONS.at = +at; route(); }); }
};
const sessionOptions = () => SESSIONS.list.map(s => [String(s.start), sessionName(s), { end: plural(s.maps.length, 'mapa') }]);

/* uma sessão ao lado da outra, para ver se o ritmo e as mortes mudaram */
function sessionLine(s) {
  const n = s.maps.length, known = SESSIONS.told.names.length;
  return `<button type="button" class="li sesr" data-at="${s.start}"><span><b class="b">${sessionName(s)}</b> <span class="m">${lasted(s.time)} de jogo</span></span><span class="r">${n ? `${fmt(n / (s.time / HOUR), 1)} <span class="m">mapas por hora</span>` : '<span class="m">nenhum mapa</span>'}${known ? `, ${s.deaths.length ? `<span class="no">${plural(s.deaths.length, 'morte')}</span>` : '<span class="m">sem mortes</span>'}` : ''}</span></button>`;
}
PAGES.maps = {
  title: 'Mapas', need: needSessions,
  top: () => `<span class="m t2">${SESSIONS.list.length ? `${plural(SESSIONS.list.length, 'sessão', 'sessões')}, os que mais matam primeiro` : ''}</span><span class="sp"></span>`,
  html() {
    const missing = sessionsMissing(), rows = missing ? [] : mapsIn(SESSIONS.list), known = SESSIONS.told?.names.length;
    if (missing) return missing;
    if (!rows.length) return empty('Nenhum mapa ainda', 'Os mapas que você fizer aparecem aqui.');
    return `${sessionNotes()}${panel('Todos os mapas', `<table class="pastn"><thead><tr><th scope="col">Mapa</th><th scope="col">Nível</th><th scope="col">Vezes</th><th scope="col">Tempo médio</th><th scope="col">Mortes</th></tr></thead><tbody>${rows.map(m => `<tr><th scope="row">${esc(m.name)}</th><td>${m.low === m.high ? m.low : `${m.low} a ${m.high}`}</td><td>${fmt(m.runs)}</td><td>${lasted(m.time / m.runs)}</td><td>${known ? fmt(m.deaths) : '—'}</td></tr>`).join('')}</tbody></table>`)}${panel('Sessão por sessão', `<div id="by-session">${SESSIONS.list.slice(0, 20).map(sessionLine).join('')}</div>`, { flush: true })}`;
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
  if (s && SESSIONS.told.state === 'on') say({ icon: navIcon('session'), text: `Sessão de ${lasted(s.time)}, ${plural(s.maps.length, 'mapa')}`, value: 'Ver resumo', run: () => { SESSIONS.at = 0; go('session'); } });
});

/* o app junto com o jogo, em Configurações; só no Windows */
const ON_GAME = [['off', 'Não fazer nada'], ['window', 'Mostrar a janela'], ['overlay', 'Deixar só os atalhos prontos']];
const presenceSection = () => CHOICES.presence ? section_('computer', 'Junto com o jogo', 'O app olha só o nome dos programas abertos. Ele não abre nem lê o jogo.', '<div class="stack" style="gap:8px" id="presence-box"></div>') : '';
function paintPresence() {
  const box = $('#presence-box'); if (!box) return;
  const { onGame: act, startWithSystem: auto } = CHOICES.settings, tray = act !== 'off';
  box.innerHTML = `<div class="field"><span class="m">Quando o jogo abrir</span>${select('set-on-game', ON_GAME, act, { label: 'Quando o jogo abrir', full: true })}</div><p class="m">${tray ? 'Fechar a janela deixa o app na bandeja, ao lado do relógio. Para sair, clique com o botão direito no ícone e escolha Sair.' : 'Fechar a janela encerra o app.'}</p>
    <div class="krow gamerow">${glyph('computer')}<span><b>Abrir com o Windows</b><small class="m">${tray ? 'Começa na bandeja, sem mostrar a janela' : 'Abre a janela quando você entra no Windows'}</small></span><button type="button" role="switch" aria-checked="${auto}" aria-label="Abrir com o Windows" id="set-auto"><span class="swt" style="display:block"><i></i></span></button></div>`;
  const put = async (change, id) => { try { await api.choose({ ...CHOICES.settings, ...change }); Object.assign(CHOICES.settings, change); } catch (e) { complain(e); } paintPresence(); $(id)?.focus({ preventScroll: true }); };
  onSelect('set-on-game', ON_GAME, k => put({ onGame: k }, '#set-on-game')); $('#set-auto').onclick = () => put({ startWithSystem: !auto }, '#set-auto');
}
