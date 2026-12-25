/* avisos por tipo: na ilha com a janela na frente; atrás do jogo, pelo Windows e na lista dos não vistos */
const NOTICE_JOIN_MS = 60e3;
const priceNotice = names => () => { if (names.length === 1) return go('market', encodeURIComponent(names[0])); state.marketKind = FAVORITES; save(); go('market'); };
/* `text` e `open` recebem os detalhes de cada aviso juntado; nenhum deles leva nome de jogador nem conversa */
const NOTICE_KINDS = {
  offer: { name: 'Pedido de compra', note: 'Quando alguém manda a mensagem de compra no jogo', log: true, on: true, icon: glyph('tag'), tones: [784, 1175], text: n => n === 1 ? 'Alguém quer comprar um item seu' : `${fmt(n)} pedidos de compra`, open: () => () => go('stash') },
  trade: { name: 'Troca aceita', note: 'Quando uma troca direta termina', log: true, on: false, icon: glyph('swap'), tones: [523, 784], text: n => n === 1 ? 'Troca aceita' : `${fmt(n)} trocas aceitas`, open: () => () => go('ledger') },
  price: { name: 'Preço alvo', note: 'Quando um favorito do Mercado cruza o preço que você definiu', on: false, icon: glyph('star'), tones: [659, 988, 1319], text: (n, details) => n === 1 ? details[0].text : `${fmt(n)} favoritos cruzaram o preço alvo`, open: details => priceNotice(details.map(d => d.name)) },
  version: { name: 'Versão nova', note: 'Quando há uma versão do app para instalar', on: true, icon: glyph('down'), tones: [587, 880], text: (_, details) => `Versão ${details.at(-1)} pronta`, open: () => () => go('settings') }
};
const FIRST_VOLUME = 60, QUIET_MS = 3600e3;
state.notices = Object.fromEntries(Object.entries(NOTICE_KINDS).map(([kind, { on }]) => [kind, { on, volume: FIRST_VOLUME, ...state.notices?.[kind] }]));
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
  const msg = { kind, icon, count: total, details, since: old?.since ?? now, unseen: !front, text: text(total, details), value: 'Ver', run: open(details) };
  if (old) ISLAND.log = ISLAND.log.filter(m => m !== old);
  if (front) return say(msg);
  keepLog(msg);
  if (now - (NOTICE_RANG[kind] || 0) >= NOTICE_JOIN_MS) { NOTICE_RANG[kind] = now; playNotice(kind); }
  // se o Windows recusar, o aviso continua na lista dos não vistos
  api.systemNotice(kind, msg.text).catch(() => {});
}
listen('game-news', ({ payload }) => ['offer', 'trade'].forEach(kind => notify(kind, payload[kind])));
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
    target.day = day; notify('price', 1, { name, text: `${name} no alvo: ${exact(targetPrice(q, target.coin))} ${target.coin}${thin(q) ? ', pouca negociação' : ''}` });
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
  box.innerHTML = `<h3>Preço alvo</h3><div class="acts"><div class="field" style="flex:1 0 200px">${amount('target-price', { value: target ? String(target.price).replace('.', ',') : '', placeholder: 'sem alvo', label: 'Preço alvo', data: 'aria-describedby="target-note"', end: select('target-coin', BUDGET_COINS, coin, { label: 'Moeda do preço alvo' }) })}</div>${button(target ? 'Trocar' : 'Avisar', { data: 'id="target-save"' })}${target ? button('', { icon: 'trash', kind: 'gh', name: 'Tirar o preço alvo', data: 'id="target-drop"' }) : ''}</div><p class="m" id="target-note" role="status" style="margin-top:8px">${!target ? 'O app avisa quando o preço cruzar esse valor, para cima ou para baixo.' : state.notices.price.on ? 'Um aviso por dia, no primeiro cruzamento.' : 'Os avisos de preço alvo estão desligados em Configurações.'}</p>`;
  const field = $('#target-price'); onSelect('target-coin', BUDGET_COINS); field.oninput = () => markNumber(field);
  const keep = () => {
    const price = readNumber(field.value); if (!(price > 0)) { field.setAttribute('aria-invalid', true); $('#target-note').textContent = 'Digite um preço maior que zero.'; field.focus(); return; }
    const fresh = { price, coin: chosen('target-coin') }, off = !state.notices.price.on; state.notices.price.on = true;
    setTarget(name, { ...fresh, side: targetSide(q, fresh) }, league); $('#target-save').focus();
    say({ icon: glyph('star'), text: off ? 'Alvo guardado, e os avisos de preço foram ligados' : 'Alvo guardado', value: `${exact(price)} ${fresh.coin}` });
  };
  $('#target-save').onclick = keep; field.onkeydown = e => { if (e.key === 'Enter') keep(); };
  $('#target-drop')?.addEventListener('click', () => { setTarget(name, null, league); $('#target-price').focus(); say({ icon: glyph('trash'), text: `${name} ficou sem preço alvo`, value: 'Desfazer', run: () => setTarget(name, target, league) }); });
}

/* em Configurações */
const noticeSection = () => section_('bell', 'Avisos', `Com o app na frente, na ilha do topo e sem som. Com o app atrás do jogo, com som e ${CHOICES.presence ? 'pelo Windows' : 'na lista da ilha'}.`, '<div id="notice-box"></div>');
const soundText = volume => volume ? `Som ${volume}%` : 'Sem som';
function paintNotices() {
  const box = $('#notice-box'); if (!box) return;
  const quiet = isQuiet(), deaf = ['ask', 'off'].includes(GAME.state);
  box.innerHTML = Object.entries(NOTICE_KINDS).map(([kind, { name, note, log, icon }]) => {
    const { on, volume } = state.notices[kind];
    return `<div class="krow">${icon}<span><b>${name}</b><small class="${on && log && deaf ? 'wa' : 'm'}">${on && log && deaf ? 'Falta ligar o log do jogo, em “Log do jogo”' : note}</small></span>${on ? `<div class="nvol"><small class="m" id="volume-${kind}-text">${soundText(volume)}</small>${slider(`volume-${kind}`, { min: 0, max: 100, value: volume, label: `Volume de ${name.toLowerCase()}` })}</div>` : '<span></span>'}<button type="button" role="switch" aria-checked="${on}" aria-label="${name}" data-notice="${kind}"><span class="swt" style="display:block"><i></i></span></button></div>`;
  }).join('') + `<div class="acts" style="margin-top:8px">${button(quiet ? 'Voltar a tocar' : 'Silenciar por uma hora', { data: 'id="notice-quiet"' })}<span class="m" role="status">${quiet ? `Sem som até ${new Date(state.quietUntil).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Os avisos continuam na lista.` : ''}</span></div>`;
  $$('[data-notice]', box).forEach(b => { b.onclick = () => { const kind = b.dataset.notice; state.notices[kind].on = !state.notices[kind].on; save(); paintNotices(); $(`[data-notice="${kind}"]`).focus({ preventScroll: true }); }; });
  let sample = 0;
  Object.keys(NOTICE_KINDS).filter(kind => state.notices[kind].on).forEach(kind => onSlide(`volume-${kind}`, volume => { state.notices[kind].volume = volume; save(); $(`#volume-${kind}-text`).textContent = soundText(volume); clearTimeout(sample); sample = setTimeout(() => playNotice(kind), 250); }));
  $('#notice-quiet').onclick = () => { state.quietUntil = quiet ? 0 : Date.now() + QUIET_MS; save(); paintNotices(); $('#notice-quiet').focus({ preventScroll: true }); };
}
