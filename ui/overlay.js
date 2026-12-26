const RATED_ROWS = [['Life', 'Vida', 'k_life', '#ee5d73'], ['EnergyShield', 'Escudo', 'k_es', '#7fdcf0'], ['FireResist', 'Fogo', 'm_fire', '#f0835a'], ['ColdResist', 'Frio', 'm_cold', '#74a9f7'], ['LightningResist', 'Raio', 'm_light', '#e5c74f'], ['ChaosResist', 'Caos', 'm_chaos', '#d07fd0']];
const SHOWN_MS = 12000, CRAFT_MS = 45000, AFTER_HOVER_MS = 2000, ROLL_MS = 420, IN_DIVINE = 1, RESIST_CAP = 75;
const { core, event } = window.__TAURI__, card = $('#card');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let timer = 0, shown = null, seen = {};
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
const lacking = item => { const short = Object.entries(ATTRIBUTE_NAMES()).filter(([k]) => item.missing[k] > 0).map(([k, l]) => `${fmt(item.missing[k])} de ${l}`); return short.length ? `Falta ${LIST.format(short)} para equipar` : ''; };
const partsOf = item => ({ dps: item.dps ? item.delta.CombinedDPS / item.dps * 100 : 0, ehp: item.now.TotalEHP ? item.delta.TotalEHP / item.now.TotalEHP * 100 : 0 });
const otherText = item => !item ? '<span class="d">Medindo…</span>' : item.error ? `<span class="d">${esc(errorText(item.error))}</span>` : `<b>${gains(partsOf(item)) || '<span class="d">Não muda</span>'}</b>${lacking(item) && `<small>${lacking(item)}</small>`}`;
const otherRows = ({ others, results }) => others.map(name => `<li><span class="t2">${esc(name)}</span><span>${otherText(results[name])}</span></li>`).join('');
const tagLine = (tags = []) => tags.length ? `<p class="still">Etiquetas: ${esc(LIST.format(tags.map(tagName)))}</p>` : '';
const extras = view => `${view.others.length ? `<section class="oth"><h2>Outros personagens</h2><ul id="others">${otherRows(view)}</ul></section>` : ''}<footer class="foot"><span>Leva o item ao assistente. Você envia.</span><button type="button" class="btn" id="ask">${glyph('spark')}Perguntar</button></footer>`;
function rated(view) {
  const { item, icons } = view;
  if (item.error) return failed(item) + extras(view);
  const { dps, ehp } = partsOf(item), short = lacking(item), rows = changes(item), [look, verdict] = verdictOf(dps, ehp);
  return `${head(art(icons.item), item.title, item.worn ? `no lugar de ${esc(item.worn.title)}` : `${esc(slotName(item.slot))}, hoje vazio`, item.rarity)}
    <p class="ver ${look}">${verdict}</p><div class="two">${big(dps, 'DPS', Math.abs(dps) < .05 ? '' : 'share')}${big(ehp, 'vida efetiva')}</div>
    ${rows ? `<ul class="chg">${rows}</ul>` : '<p class="still">Vida, escudo e resistências não mudam.</p>'}${short && `<p class="note">${glyph('warn')}${short}</p>`}${item.skipped ? `<p class="note">${glyph('warn')}${ignoredText(item)}: ${esc(LIST.format(item.skipped))}</p>` : ''}${tagLine(view.tags)}${extras(view)}`;
}

/* craft */
const VERDICTS = { craft: ['up', 'Vale craftar'], wear: ['up', 'Já pode usar'], gamble: ['mid', 'Só com sorte'], skip: ['down', 'Não compensa para você'] };
const SIDES = { Prefix: 'prefixo', Suffix: 'sufixo' };
const gains = ({ dps, ehp }) => [[dps, 'DPS'], [ehp, 'vida ef.']].filter(([v]) => Math.abs(v) >= .05).map(([v, l]) => `<span class="${tone(v)}">${sgn(v, 1)}%</span> ${l}`).join(', ');
const HOW = {
  rune: () => 'Entra no soquete livre.', transmute: () => 'Deixa o item mágico, com 1 mod.', augment: s => `Põe o segundo mod${s.side ? `, um ${SIDES[s.side]}` : ''}.`,
  regal: () => 'Deixa o item raro e soma 1 mod.', essence: () => 'Deixa o item raro com este mod garantido.',
  exalt: s => s.side ? `Soma ${s.times > 1 ? `até ${s.times} ${SIDES[s.side]}s` : `1 ${SIDES[s.side]}`}${s.omen ? `, com ${s.omen} ativo` : ''}.` : 'Preenche as vagas que sobrarem.',
  swap: s => `Troca um ${SIDES[s.side]} por este mod, com ${s.omen} ativo.`, chaos: s => `Troca um ${SIDES[s.side] || 'mod'} ao acaso${s.omen ? `, com ${s.omen} ativo` : ''}`
};
const usesText = (step, prices) => `${step.times > 1 && step.price != null ? `${fmt(step.times)} × ` : ''}${priceText(step.price, prices)}`;
function priceText(divine, { exalted } = {}) {
  if (divine == null) return '';
  const [value, unit] = divine >= IN_DIVINE ? [divine, 'div'] : [divine * exalted, 'ex'];
  return `${fmt(value, value < 10 ? 1 : 0)} ${unit}`;
}
const aim = a => { const line = a.line.split('\n').join(', '); return `<li style="--k:${MOD_COLORS[modKind(line)] || '#a6abb5'}">${glyph(`m_${modKind(line)}`)}<span class="t2 Mexplicit">${esc(line)}</span>${a.tier ? `<span class="t${a.tier === 1 ? ' best' : ''}">T${a.tier}</span>` : '<span></span>'}<b>${gains(a.gain)}</b></li>`; };
const coin = (src, n) => art(src) || `<span class="n">${n}</span>`;
const room = (item, side, label) => `<span>${label}<i>${Array.from({ length: item.rarity === 'MAGIC' ? 1 : item.limit }, (_, i) => `<u class="${i < item.count[side] ? '' : 'free'}"></u>`).join('')}</i></span>`;
const minutes = at => Math.max(0, Math.round((Date.now() / 1000 - at) / 60));
const stepRow = (s, i, { icons, prices, done, at }) => `<li class="${done?.[i] ? 'past' : ''}"${i === at ? ' aria-current="step"' : ''}><span class="coin" data-coin="${esc(s.currency)}" data-n="${i + 1}">${coin(icons[s.currency], i + 1)}</span><div><h2>${esc(s.currency)}${done?.[i] ? ' <small>feito</small>' : i === at ? ' <small>agora</small>' : ''}</h2>${done?.[i] ? '' : lossText(s)}<p class="how">${esc(HOW[s.action](s))}</p></div><span class="price">${done?.[i] ? glyph('check') : usesText(s, prices)}</span>${s.aims.length && !done?.[i] ? `<ul class="aims">${s.aims.map(aim).join('')}</ul>` : ''}</li>`;
function crafted(view) {
  const { item, icons, pad } = view, route = shownRoute(view), progress = followed(view), folded = !progress && !view.routes && !!route && !!cardRecipe();
  const now = gains(item.now), why = item.corrupted ? 'O item não aceita mais moeda.' : !item.routes.length ? 'Nenhum mod que ainda cabe muda o seu personagem.' : '';
  const age = item.prices && minutes(item.prices.at), steps = { icons, prices: item.prices || {}, ...(progress && { done: progress.done, at: progress.at }) };
  return `${head(art(icons[item.base]), item.title, `${item.base !== item.title ? `${esc(item.base)}, ` : ''}nível ${esc(item.level ?? '?')}`, item.rarity)}
    <p class="ver ${VERDICTS[item.verdict][0]}">${VERDICTS[item.verdict][1]}</p><div class="say"><p>${now ? `Como está: ${now}` : 'Como está, não muda nada'}${item.worn ? ` contra ${esc(item.worn.title)}` : ''}. ${why}</p></div>
    ${item.count && item.rarity !== 'NORMAL' ? `<div class="room">${room(item, 'Prefix', 'Prefixos')}${room(item, 'Suffix', 'Sufixos')}</div>` : ''}
    ${pad ? '' : recipeBar(view)}${pad ? '' : trackBar(view)}${pinBar(view)}${pad ? keypad(pad) : folded ? foldBar('Rotas sugeridas pelo app', 'routes') : `${route && !progress ? routeTabs(view, route) : ''}${route ? `<ol class="steps">${route.steps.map((s, i) => stepRow(s, i, steps)).join('')}</ol>${progress?.at === null ? '' : hasStep(view) && !view.costs ? foldBar('Quando parar e quanto custa') : budgetBox(view, route)}` : ''}`}
    <footer class="foot"><span>${item.routes.length ? `Chance de cada mod: o jogo não publica.${item.prices ? ` Preço de ${age < 60 ? `${age} min` : `${Math.round(age / 60)} h`} atrás, poe.ninja.` : ' Sem preço agora.'}` : ''}</span><button type="button" class="btn" id="buy">${glyph('ext')}Buscar pronto</button></footer>`;
}
async function ask() {
  try { await core.invoke('ask_about_item', { text: seen.text }); } catch (e) { $('#ask').replaceWith(errorText(e)); }
}
async function buy(slot) {
  const b = $('#buy'); b.disabled = true; clearTimeout(timer);
  try { const { link } = await core.invoke('tool', { name: 'find_upgrades', args: { slot } }); await core.invoke('open_link', { url: link }); hide(); }
  catch (e) { b.replaceWith(errorText(e)); }
}

const failed = ({ error }) => `<div class="say"><p>${esc(errorText(error))}</p>${CLOSE}</div>`;
const busy = () => head('', 'Medindo no seu personagem', '').replace('<div class="pic"></div>', '<i class="spin"></i>');
function counted({ pile: { stack, quote, exalted }, tags }) {
  const week = quote.trend.at(-1) || 0;
  return `${head(quote.icon ? `<img src="${esc(quote.icon)}" alt="">` : '', quote.name, `${priceText(quote.divine, { exalted })} cada`)}<p class="ver up">${priceText(quote.divine * stack.count, { exalted })}</p>
    <div class="say"><p>${stack.piled ? `${fmt(stack.count)} na pilha, anotado no seu stash.` : 'Somei 1 no seu stash.'} ${Math.abs(week) < 1 ? 'Preço estável em 7 dias.' : `<span class="${tone(week)}">${sgn(week)}%</span> em 7 dias.`}</p></div>${tagLine(tags)}`;
}
const reading = () => busy().replace('Medindo no seu personagem', 'Lendo a aba do stash');
const tab = ({ items, doubts }) => `${head('', `${items} ${items === 1 ? 'item lido' : 'itens lidos'}`, doubts ? `${doubts} para conferir` : 'Todos com leitura clara').replace('<div class="pic"></div>', '')}<div class="say"><p>Confira e guarde no ExileWay.</p></div>`;
/* área atual: só o que falta pegar, e as regras */
const areaFact = (e, marked, build) => `<li><div><h2>${esc(e.title)}</h2>${e.gives ? `<p class="up">${esc(e.gives)}</p>` : ''}${marked ? '' : `<p>${esc(e.how)}</p>${e.note ? `<p class="mid">${esc(e.note)}</p>` : ''}<small>${areaSources(e)}</small>`}</div>${e.kind === 'reward' && build ? `<button type="button" class="btn" data-do="area" data-v="${e.id}" aria-label="${marked ? 'Desfazer' : 'Já fiz'}: ${esc(e.title)}">${marked ? 'Feita. Desfazer' : `${glyph('check')}Já fiz`}</button>` : ''}</li>`;
function placed({ guide: { here, done, build }, marked, problem }) {
  if (!here.id) return `<div class="say"><p>${NO_PLACE[here.state]} Procure pelo nome em Áreas e notas, no app.</p>${CLOSE}</div>`;
  const ids = [here.id], list = areaEntries(ids, (done || []).filter(id => !marked.includes(id)));
  if (!list.length) return `<div class="say"><p>${esc(areaNothing(here.name, ids))}</p>${CLOSE}</div>`;
  return `${head('', here.name, areaVersion()).replace('<div class="pic"></div>', '')}${problem ? `<p class="note" role="alert">${glyph('warn')}${esc(problem)}</p>` : ''}<ul class="facts">${list.map(e => areaFact(e, marked.includes(e.id), build)).join('')}</ul>${build ? `<footer class="foot"><span>O que você marca vale para ${esc(build)}.</span></footer>` : ''}`;
}
async function markSeen(id) {
  const view = seen, done = !view.marked.includes(id);
  try { await core.invoke('area_guide', { change: { kind: 'mark', build: view.guide.build, id, done } }); view.marked = done ? [...view.marked, id] : view.marked.filter(m => m !== id); view.problem = ''; }
  catch (e) { view.problem = errorText(e); }
  if (seen !== view) return;
  paint(); fit(true);
}
const VIEWS = { area: placed, busy, failed, rated, crafted, counted, reading, tab };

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
/* sem altura para tudo, na tela ou no cartão, ele inteiro rola */
async function fit(late = false) {
  if (card.matches('.tight')) card.classList.remove('tight');
  const edge = parseFloat(getComputedStyle(card).marginTop) * 2, height = Math.ceil(card.getBoundingClientRect().height + edge), room = await core.invoke('fit_overlay', { late, height });
  if (!(room < height || card.scrollHeight > card.clientHeight + 1)) return;
  card.style.setProperty('--room', `${Math.min(room ?? height, height) - edge}px`); card.classList.add('tight'); showStep();
}

/* enquanto falta um personagem, o cartão espera por ele */
const shownFor = ({ status, others = [], results }) => ['crafted', 'area'].includes(status) || others.some(name => !results[name]) ? CRAFT_MS : SHOWN_MS;
const hideLater = () => { clearTimeout(timer); timer = setTimeout(hide, shownFor(seen)); };

const showStep = () => $('[aria-current]', card)?.scrollIntoView?.({ block: 'nearest' });
function paint() {
  card.innerHTML = VIEWS[seen.status](seen);
  $('.x', card).onclick = hide;
  showStep();
  $('#buy')?.addEventListener('click', () => buy(shown.slot));
  $('#ask')?.addEventListener('click', ask);
}
/* o cartão aberto muda junto com o idioma */
function repaint() { if (seen.status) { paint(); fit(true); } }
event.listen('measurement', async ({ payload }) => {
  if (payload.status === 'area') await needAreaData();
  shown = payload.item ?? null; seen = { ...payload, results: {}, marked: [] };
  if (payload.status === 'crafted') keepDraft(payload.text);
  card.className = `card ${payload.item?.error || payload.guide && !payload.guide.here.id ? 'failed' : payload.status}`;
  paint();
  roll($('#share', card));
  clearTimeout(timer);
  if (!['busy', 'reading'].includes(payload.status)) hideLater();
  fit();
});
event.listen('other', ({ payload: { text, name, item } }) => {
  if (seen.text !== text) return;
  seen.results[name] = item; $('#others').innerHTML = otherRows(seen);
  if (!card.matches(':hover')) hideLater();
  fit(true);
});
event.listen('icons', ({ payload: { title, icons } }) => {
  if (!shown || title !== shown.title) return;
  const picture = $('.pic', card), src = shown.routes ? icons[shown.base] : icons.item;
  if (shown.routes) seen.icons = icons;
  if (picture && !picture.firstChild) picture.innerHTML = art(src);
  $$('[data-coin]', card).forEach(c => { c.innerHTML = coin(icons[c.dataset.coin], c.dataset.n); });
  fit(true);
});
card.onmouseenter = () => clearTimeout(timer);
card.onmouseleave = () => { timer = setTimeout(hide, AFTER_HOVER_MS); };
card.onclick = e => { const b = e.target.closest('[data-do]'); if (b?.dataset.do === 'area') markSeen(b.dataset.v); else if (b) act(b.dataset.do, b.dataset.v); };
