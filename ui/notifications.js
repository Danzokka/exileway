/* avisos por tipo: na ilha com a janela na frente; atrás do jogo, pelo Windows e na lista dos não vistos */
const NOTICE_JOIN_MS = 60e3;
const priceNotice = names => () => { if (names.length === 1) return go('market', encodeURIComponent(names[0])); state.marketKind = FAVORITES; save(); go('market'); };
/* `text` e `open` recebem os detalhes de cada aviso juntado; nenhum deles leva nome de jogador nem conversa. A morte começa sem som: é só um lembrete para depois */
const NOTICE_KINDS = {
  death: { log: true, on: true, volume: 0, icon: navIcon('death').replace('class="nv"', 'class="g"'), tones: [392, 330], text: (n, details) => tr('notifications.text_death', { n, area: details.at(-1)?.area || tr('session.unknown_area').toLowerCase() }), open: details => () => go('death', encodeURIComponent(details.at(-1)?.at || '')) },
  offer: { log: true, on: true, icon: glyph('tag'), tones: [784, 1175], text: n => tr('notifications.text_offer', { n }), open: () => () => go('stash') },
  trade: { log: true, on: false, icon: glyph('swap'), tones: [523, 784], text: n => tr('notifications.text_trade', { n }), open: () => () => go('ledger') },
  price: { on: false, icon: glyph('star'), tones: [659, 988, 1319], text: (n, details) => n === 1 ? details[0].text : tr('notifications.text_price', { count: n }), open: details => priceNotice(details.map(d => d.name)) },
  version: { on: true, icon: glyph('down'), tones: [587, 880], text: (_, details) => tr('notifications.text_version', { version: details.at(-1) }), open: () => () => go('settings') },
  patch: { on: true, icon: navIcon('patch').replace('class="nv"', 'class="g"'), tones: [440, 659], text: (n, details) => n === 1 ? details[0].text : tr('notifications.text_patch', { count: n }), open: details => () => openPatch(details.at(-1)?.id) },
  sold: { on: true, icon: navIcon('sales').replace('class="nv"', 'class="g"'), tones: [784, 988, 1568], text: (n, details) => n === 1 ? details[0] : tr('notifications.text_sold', { count: n }), open: () => () => go('sales') }
};
const FIRST_VOLUME = 60, QUIET_MS = 3600e3;
state.notices = Object.fromEntries(Object.entries(NOTICE_KINDS).map(([kind, { on, volume = FIRST_VOLUME }]) => [kind, { on, volume, ...state.notices?.[kind] }]));
state.targets = state.targets || {};

const isQuiet = () => Date.now() < (state.quietUntil || 0);
/* o som nasce aqui, sem arquivo; o contexto fecha no fim para não gastar processador parado */
function playNotice(kind) {
  const volume = state.notices[kind].volume / 100; if (!volume || isQuiet()) return;
  const audio = new AudioContext(), last = NOTICE_KINDS[kind].tones.map((hz, i) => {
    const tone = audio.createOscillator(), gain = audio.createGain(), at = audio.currentTime + .02 + i * .13;
    tone.frequency.value = hz; gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(volume ** 2 * .5, at + .01); gain.gain.exponentialRampToValueAtTime(.0001, at + .35);
    tone.connect(gain).connect(audio.destination); tone.start(at); tone.stop(at + .36); return tone;
  }).at(-1);
  last.onended = () => audio.close();
}
const NOTICE_RANG = {};
function notify(kind, count = 1, detail) {
  const { icon, text, open } = NOTICE_KINDS[kind], now = Date.now(); if (!count || !state.notices[kind].on) return;
  const front = document.hasFocus(), old = ISLAND.log.find(m => m.kind === kind && m.run && (m.unseen || now - m.since < NOTICE_JOIN_MS));
  const total = count + (old?.count || 0), details = [...old?.details || [], ...detail === undefined ? [] : [detail]];
  const msg = { kind, icon, count: total, details, since: old?.since ?? now, unseen: !front, text: text(total, details), value: tr('common.see'), run: open(details) };
  if (old) ISLAND.log = ISLAND.log.filter(m => m !== old);
  if (front) return say(msg);
  keepLog(msg);
  if (now - (NOTICE_RANG[kind] || 0) >= NOTICE_JOIN_MS) { NOTICE_RANG[kind] = now; playNotice(kind); }
  // se o Windows recusar, o aviso continua na lista dos não vistos
  api.systemNotice(kind, msg.text).catch(() => {});
}
listen('game-news', ({ payload }) => { ['offer', 'trade'].forEach(kind => notify(kind, payload[kind])); notify('death', payload.deaths || 0, payload.death); });
listen('notice-opened', ({ payload: kind }) => { const msg = ISLAND.log.find(m => m.kind === kind && m.run); if (msg) takeOffer(msg); else NOTICE_KINDS[kind].open([])(); });

/* preço alvo por liga e favorito; `side` é de que lado do alvo o preço estava na última leitura e `day`, o dia do último aviso */
const targetPrice = (q, coin) => coin === 'divine' ? q.divine : q.divine * MARKET.data.exalted;
const targetSide = (q, target) => Math.sign(targetPrice(q, target.coin) - target.price);
const targetOf = name => state.targets[MARKET.data.league]?.[name];
function checkTargets() {
  const day = marketDay();
  for (const [name, target] of Object.entries(state.targets[MARKET.data.league] || {})) {
    const q = MARKET.byName.get(name); if (!(q?.divine > 0) || !state.favorites.includes(name)) continue;
    const side = targetSide(q, target), crossed = target.side && side !== target.side; target.side = side;
    if (!crossed || target.day === day) continue;
    target.day = day; notify('price', 1, { name, text: tr(thin(q) ? 'notifications.on_target_thin' : 'notifications.on_target', { name, price: exact(targetPrice(q, target.coin)), coin: target.coin }) });
  }
  save();
}
function setTarget(name, target, league = MARKET.data.league) {
  const all = state.targets[league] ??= {}; if (target) all[name] = target; else delete all[name];
  save(); if (MARKET.data?.league === league) paintTarget(name);
}
function paintTarget(name) {
  const box = $('#quote-target'); if (box?.dataset.name !== name) return;
  box.hidden = !state.favorites.includes(name); if (box.hidden) { box.innerHTML = ''; return; }
  const q = MARKET.byName.get(name), target = targetOf(name), league = MARKET.data.league, coin = target?.coin || (q.divine >= 1 ? 'divine' : 'exalted');
  box.innerHTML = `<h3>${tr('notifications.target')}</h3><div class="acts"><div class="field" style="flex:1 0 200px">${amount('target-price', { value: target ? plainNumber(target.price) : '', placeholder: tr('notifications.no_target'), label: tr('notifications.target'), data: 'aria-describedby="target-note"', end: select('target-coin', BUDGET_COINS, coin, { label: tr('notifications.target_coin') }) })}</div>${button(tr(target ? 'common.change' : 'notifications.warn_me'), { data: 'id="target-save"' })}${target ? button('', { icon: 'trash', kind: 'gh', name: tr('notifications.drop_target'), data: 'id="target-drop"' }) : ''}</div><p class="m" id="target-note" role="status" style="margin-top:8px">${tr(!target ? 'notifications.target_about' : state.notices.price.on ? 'notifications.target_once' : 'notifications.target_off')}</p>`;
  const field = $('#target-price'); onSelect('target-coin', BUDGET_COINS); field.oninput = () => markNumber(field);
  const keep = () => {
    const price = readNumber(field.value); if (!(price > 0)) { field.setAttribute('aria-invalid', true); $('#target-note').textContent = tr('notifications.above_zero'); field.focus(); return; }
    const fresh = { price, coin: chosen('target-coin') }, off = !state.notices.price.on; state.notices.price.on = true;
    setTarget(name, { ...fresh, side: targetSide(q, fresh) }, league); $('#target-save').focus();
    say({ icon: glyph('star'), text: tr(off ? 'notifications.target_kept_on' : 'notifications.target_kept'), value: `${exact(price)} ${fresh.coin}` });
  };
  $('#target-save').onclick = keep; field.onkeydown = e => { if (e.key === 'Enter') keep(); };
  $('#target-drop')?.addEventListener('click', () => { setTarget(name, null, league); $('#target-price').focus(); say({ icon: glyph('trash'), text: tr('notifications.target_gone', { name }), value: tr('common.undo'), run: () => setTarget(name, target, league) }); });
}

/* em Configurações */
const noticeSection = () => section_('bell', tr('notifications.title'), tr(CHOICES.presence ? 'notifications.about_windows' : 'notifications.about_island'), '<div id="notice-box"></div>');
const soundText = volume => volume ? tr('notifications.sound', { volume }) : tr('notifications.no_sound');
function paintNotices() {
  const box = $('#notice-box'); if (!box) return;
  const quiet = isQuiet(), deaf = ['ask', 'off'].includes(GAME.state);
  box.innerHTML = Object.entries(NOTICE_KINDS).map(([kind, { log, icon }]) => {
    const { on, volume } = state.notices[kind], name = tr(`notifications.name_${kind}`);
    return `<div class="krow">${icon}<span><b>${name}</b><small class="${on && log && deaf ? 'wa' : 'm'}">${on && log && deaf ? tr('notifications.needs_log') : tr(`notifications.note_${kind}`)}</small></span>${on ? `<div class="nvol"><small class="m" id="volume-${kind}-text">${soundText(volume)}</small>${slider(`volume-${kind}`, { min: 0, max: 100, value: volume, label: tr('notifications.volume_of', { name: name.toLowerCase() }) })}</div>` : '<span></span>'}<button type="button" role="switch" aria-checked="${on}" aria-label="${name}" data-notice="${kind}"><span class="swt" style="display:block"><i></i></span></button></div>`;
  }).join('') + `<div class="acts" style="margin-top:8px">${button(tr(quiet ? 'notifications.quiet_end' : 'notifications.quiet_hour'), { data: 'id="notice-quiet"' })}<span class="m" role="status">${quiet ? tr('notifications.quiet_until', { time: new Date(state.quietUntil).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }) }) : ''}</span></div>`;
  $$('[data-notice]', box).forEach(b => { b.onclick = () => { const kind = b.dataset.notice; state.notices[kind].on = !state.notices[kind].on; save(); paintNotices(); $(`[data-notice="${kind}"]`).focus({ preventScroll: true }); }; });
  let sample = 0;
  Object.keys(NOTICE_KINDS).filter(kind => state.notices[kind].on).forEach(kind => onSlide(`volume-${kind}`, volume => { state.notices[kind].volume = volume; save(); $(`#volume-${kind}-text`).textContent = soundText(volume); clearTimeout(sample); sample = setTimeout(() => playNotice(kind), 250); }));
  $('#notice-quiet').onclick = () => { state.quietUntil = quiet ? 0 : Date.now() + QUIET_MS; save(); paintNotices(); $('#notice-quiet').focus({ preventScroll: true }); };
}
