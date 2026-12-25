const RATED_ROWS = [['Life', 'Vida', 'k_life', '#ee5d73'], ['EnergyShield', 'Escudo', 'k_es', '#7fdcf0'], ['FireResist', 'Fogo', 'm_fire', '#f0835a'], ['ColdResist', 'Frio', 'm_cold', '#74a9f7'], ['LightningResist', 'Raio', 'm_light', '#e5c74f'], ['ChaosResist', 'Caos', 'm_chaos', '#d07fd0']];
const SHOWN_MS = 12000, CRAFT_MS = 45000, AFTER_HOVER_MS = 2000, ROLL_MS = 420, IN_DIVINE = 1, RESIST_CAP = 75;
const { core, event } = window.__TAURI__, card = $('#card');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let timer = 0, shown = null;
const hide = () => core.invoke('hide_overlay');
const isResist = key => key.endsWith('Resist');
const tone = v => v > 0 ? 'up' : 'down';
const art = src => src ? `<img src="${esc(core.convertFileSrc(src, 'art'))}" alt="">` : '';
const CLOSE = `<button type="button" class="x" aria-label="Fechar">${glyph('x')}</button>`;
const head = (picture, name, sub, rarity = '') => `<header class="top"><div class="pic">${picture}</div><div><h1 class="${esc(rarity)}">${esc(name)}</h1><p>${sub}</p></div>${CLOSE}</header>`;

const changes = ({ delta, now }) => RATED_ROWS.filter(([k]) => Math.abs(delta[k]) >= .5).map(([k, label, icon, color]) => {
  const after = now[k] + delta[k], unit = isResist(k) ? '%' : '', wasted = isResist(k) && delta[k] > 0 && now[k] >= RESIST_CAP;
  return `<li style="--k:${color}">${glyph(icon)}<span>${label}</span><span class="d">${fmt(now[k])}${unit} →</span><b class="${wasted ? 'd' : isResist(k) && after < RESIST_CAP && delta[k] < 0 ? 'down' : tone(delta[k])}">${fmt(after)}${unit}</b></li>`;
}).join('');
const big = (part, label, id = '') => `<div><b class="${Math.abs(part) < .05 ? 'd' : tone(part)}" ${id && `id="${id}" data-to="${part}"`}>${Math.abs(part) < .05 ? 'igual' : `${sgn(part, 1)}%`}</b><span>${label}</span></div>`;
/* better only when nothing gets clearly worse */
const verdictOf = (dps, ehp) => dps > .5 && ehp < -.5 ? ['mid', 'Mais dano, menos defesa'] : dps < -.5 && ehp > .5 ? ['mid', 'Mais defesa, menos dano'] : dps + ehp > .5 ? ['up', 'Melhor que a sua'] : dps + ehp < -.5 ? ['down', 'Pior que a sua'] : ['', 'Dá no mesmo'];
function rated({ item, icons }) {
  if (item.error) return failed(item);
  const short = Object.entries(ATTRIBUTE_NAMES).filter(([k]) => item.missing[k] > 0).map(([k, l]) => `${fmt(item.missing[k])} de ${l}`);
  const dps = item.dps ? item.delta.CombinedDPS / item.dps * 100 : 0, ehp = item.now.TotalEHP ? item.delta.TotalEHP / item.now.TotalEHP * 100 : 0, rows = changes(item), [look, verdict] = verdictOf(dps, ehp);
  return `${head(art(icons.item), item.title, item.worn ? `no lugar de ${esc(item.worn.title)}` : `${esc(slotName(item.slot))}, hoje vazio`, item.rarity)}
    <p class="ver ${look}">${verdict}</p><div class="two">${big(dps, 'DPS', Math.abs(dps) < .05 ? '' : 'share')}${big(ehp, 'vida efetiva')}</div>
    ${rows ? `<ul class="chg">${rows}</ul>` : '<p class="still">Vida, escudo e resistências não mudam.</p>'}${short.length ? `<p class="note">${glyph('warn')}Falta ${LIST.format(short)} para equipar</p>` : ''}`;
}

/* craft */
const VERDICTS = { craft: ['up', 'Vale craftar'], wear: ['up', 'Já pode usar'], gamble: ['mid', 'Só com sorte'], skip: ['down', 'Não compensa para você'] };
const SIDES = { Prefix: 'prefixo', Suffix: 'sufixo' };
const gains = ({ dps, ehp }) => [[dps, 'DPS'], [ehp, 'vida ef.']].filter(([v]) => Math.abs(v) >= .05).map(([v, l]) => `<span class="${tone(v)}">${sgn(v, 1)}%</span> ${l}`).join(', ');
const HOW = {
  rune: () => 'Entra no soquete livre.', transmute: () => 'Deixa o item mágico, com 1 mod.', augment: s => `Põe o segundo mod${s.side ? `, um ${SIDES[s.side]}` : ''}.`,
  regal: () => 'Deixa o item raro e soma 1 mod.', essence: () => 'Deixa o item raro com este mod garantido.',
  exalt: s => s.side ? `Soma ${s.times > 1 ? `até ${s.times} ${SIDES[s.side]}s` : `1 ${SIDES[s.side]}`}${s.omen ? `, com ${s.omen} ativo` : ''}.` : 'Preenche as vagas que sobrarem.',
  swap: s => `Troca um ${SIDES[s.side]} por este mod, com ${s.omen} ativo.`, chaos: s => `Troca um ${SIDES[s.side] || 'mod'} ao acaso${s.omen ? `, com ${s.omen} ativo` : ''}. Pode levar um mod bom.`
};
function priceText(divine, { exalted } = {}) {
  if (divine == null) return '';
  const [value, unit] = divine >= IN_DIVINE ? [divine, 'div'] : [divine * exalted, 'ex'];
  return `${fmt(value, value < 10 ? 1 : 0)} ${unit}`;
}
const aim = a => { const line = a.line.split('\n').join(', '); return `<li style="--k:${MOD_COLORS[modKind(line)] || '#a6abb5'}">${glyph(`m_${modKind(line)}`)}<span class="t2 Mexplicit">${esc(line)}</span>${a.tier ? `<span class="t${a.tier === 1 ? ' best' : ''}">T${a.tier}</span>` : '<span></span>'}<b>${gains(a.gain)}</b></li>`; };
const coin = (src, n) => art(src) || `<span class="n">${n}</span>`;
const room = (item, side, label) => `<span>${label}<i>${Array.from({ length: item.rarity === 'MAGIC' ? 1 : item.limit }, (_, i) => `<u class="${i < item.count[side] ? '' : 'free'}"></u>`).join('')}</i></span>`;
const minutes = at => Math.max(0, Math.round((Date.now() / 1000 - at) / 60));
function crafted({ item, icons }) {
  const now = gains(item.now), why = item.corrupted ? 'O item não aceita mais moeda.' : !item.route.length ? 'Nenhum mod que ainda cabe muda o seu personagem.' : '';
  const age = item.prices && minutes(item.prices.at), priced = item.route.filter(s => s.price != null), total = priced.reduce((n, s) => n + s.price, 0);
  return `${head(art(icons[item.base]), item.title, `${item.base !== item.title ? `${esc(item.base)}, ` : ''}nível ${esc(item.level ?? '?')}`, item.rarity)}
    <p class="ver ${VERDICTS[item.verdict][0]}">${VERDICTS[item.verdict][1]}</p><div class="say"><p>${now ? `Como está: ${now}` : 'Como está, não muda nada'}${item.worn ? ` contra ${esc(item.worn.title)}` : ''}. ${why}</p></div>
    ${item.count && item.rarity !== 'NORMAL' ? `<div class="room">${room(item, 'Prefix', 'Prefixos')}${room(item, 'Suffix', 'Sufixos')}</div>` : ''}
    ${item.route.length ? `<ol class="steps">${item.route.map((s, i) => `<li><span class="coin" data-coin="${esc(s.currency)}" data-n="${i + 1}">${coin(icons[s.currency], i + 1)}</span><div><h2>${esc(s.currency)}</h2><p class="how">${esc(HOW[s.action](s))}</p></div><span class="price">${priceText(s.price, item.prices)}</span>${s.aims.length ? `<ul class="aims">${s.aims.map(aim).join('')}</ul>` : ''}</li>`).join('')}</ol>` : ''}
    ${priced.length > 1 ? `<p class="total"><span>${priced.length < item.route.length ? 'Moedas com preço' : 'Uma tentativa de cada passo'}</span><b>${priceText(total, item.prices)}</b></p>` : ''}
    <footer class="foot"><span>${item.route.length ? `Chance de cada mod: o jogo não publica.${item.prices ? ` Preço de ${age < 60 ? `${age} min` : `${Math.round(age / 60)} h`} atrás, poe.ninja.` : ' Sem preço agora.'}` : ''}</span><button type="button" class="btn" id="buy">${glyph('ext')}Comprar pronto</button></footer>`;
}
async function buy(slot) {
  const b = $('#buy'); b.disabled = true; clearTimeout(timer);
  try { const { link } = await core.invoke('tool', { name: 'find_upgrades', args: { slot } }); await core.invoke('open_link', { url: link }); hide(); }
  catch (e) { b.replaceWith(errorText(e)); }
}

const failed = ({ error }) => `<div class="say"><p>${esc(errorText(error))}</p>${CLOSE}</div>`;
const busy = () => head('', 'Medindo no seu personagem', '').replace('<div class="pic"></div>', '<i class="spin"></i>');
function counted({ pile: { stack, quote, exalted } }) {
  const week = quote.trend.at(-1) || 0;
  return `${head(quote.icon ? `<img src="${esc(quote.icon)}" alt="">` : '', quote.name, `${priceText(quote.divine, { exalted })} cada`)}<p class="ver up">${priceText(quote.divine * stack.count, { exalted })}</p>
    <div class="say"><p>${stack.piled ? `${fmt(stack.count)} na pilha, anotado no seu stash.` : 'Somei 1 no seu stash.'} ${Math.abs(week) < 1 ? 'Preço estável em 7 dias.' : `<span class="${tone(week)}">${sgn(week)}%</span> em 7 dias.`}</p></div>`;
}
const reading = () => busy().replace('Medindo no seu personagem', 'Lendo a aba do stash');
const tab = ({ items, doubts }) => `${head('', `${items} ${items === 1 ? 'item lido' : 'itens lidos'}`, doubts ? `${doubts} para conferir` : 'Todos com leitura clara').replace('<div class="pic"></div>', '')}<div class="say"><p>Confira e guarde no ExileWay.</p></div>`;
const VIEWS = { busy, failed, rated, crafted, counted, reading, tab };

function roll(el) {
  if (!el || calm.matches) return;
  const to = +el.dataset.to, start = performance.now();
  const frame = t => {
    if (!el.isConnected) return;
    const k = Math.min(1, Math.max(0, (t - start) / ROLL_MS));
    el.textContent = `${sgn(to * (1 - (1 - k) ** 4), 1)}%`;
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
const fit = () => core.invoke('fit_overlay', { height: Math.ceil(card.getBoundingClientRect().height + parseFloat(getComputedStyle(card).marginTop) * 2) });

event.listen('measurement', ({ payload }) => {
  shown = payload.item ?? null;
  card.className = `card ${payload.status}`;
  card.innerHTML = VIEWS[payload.status](payload);
  $('.x', card).onclick = hide;
  $('#buy')?.addEventListener('click', () => buy(payload.item.slot));
  roll($('#share', card));
  clearTimeout(timer);
  if (!['busy', 'reading'].includes(payload.status)) timer = setTimeout(hide, payload.status === 'crafted' ? CRAFT_MS : SHOWN_MS);
  fit();
});
event.listen('icons', ({ payload: { title, icons } }) => {
  if (!shown || title !== shown.title) return;
  const picture = $('.pic', card), src = shown.route ? icons[shown.base] : icons.item;
  if (picture && !picture.firstChild) picture.innerHTML = art(src);
  $$('[data-coin]', card).forEach(c => { c.innerHTML = coin(icons[c.dataset.coin], c.dataset.n); });
  fit();
});
card.onmouseenter = () => clearTimeout(timer);
card.onmouseleave = () => { timer = setTimeout(hide, AFTER_HOVER_MS); };
