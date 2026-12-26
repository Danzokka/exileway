const RATED_ROWS = () => [['Life', tr('common.life'), 'k_life', '#ee5d73'], ['EnergyShield', tr('common.es'), 'k_es', '#7fdcf0'], ['FireResist', tr('elements.Fire'), 'm_fire', '#f0835a'], ['ColdResist', tr('elements.Cold'), 'm_cold', '#74a9f7'], ['LightningResist', tr('elements.Lightning'), 'm_light', '#e5c74f'], ['ChaosResist', tr('elements.Chaos'), 'm_chaos', '#d07fd0']];
const SHOWN_MS = 12000, CRAFT_MS = 45000, AFTER_HOVER_MS = 2000, ROLL_MS = 420, IN_DIVINE = 1, RESIST_CAP = 75;
const { core, event } = window.__TAURI__, card = $('#card');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let timer = 0, shown = null, seen = {};
const hide = () => core.invoke('hide_overlay');
const isResist = key => key.endsWith('Resist');
const tone = v => v > 0 ? 'up' : 'down';
const art = src => src ? `<img src="${esc(core.convertFileSrc(src, 'art'))}" alt="">` : '';
const closeButton = () => `<button type="button" class="x" aria-label="${tr('common.close')}">${glyph('x')}</button>`;
const head = (picture, name, sub, rarity = '') => `<header class="top"><div class="pic">${picture}</div><div><h1 class="${esc(rarity)}">${esc(name)}</h1><p>${sub}</p></div>${closeButton()}</header>`;

const changes = ({ delta, now }) => RATED_ROWS().filter(([k]) => Math.abs(delta[k]) >= .5).map(([k, label, icon, color]) => {
  const after = now[k] + delta[k], unit = isResist(k) ? '%' : '', wasted = isResist(k) && delta[k] > 0 && now[k] >= RESIST_CAP;
  return `<li style="--k:${color}">${glyph(icon)}<span>${label}</span><span class="d">${fmt(now[k])}${unit} →</span><b class="${wasted ? 'd' : isResist(k) && after < RESIST_CAP && delta[k] < 0 ? 'down' : tone(delta[k])}">${fmt(after)}${unit}</b></li>`;
}).join('');
const big = (part, label, id = '') => `<div><b class="${Math.abs(part) < .05 ? 'd' : tone(part)}" ${id && `id="${id}" data-to="${part}"`}>${Math.abs(part) < .05 ? tr('overlay.same') : `${sgn(part, 1)}%`}</b><span>${label}</span></div>`;
/* better only when nothing gets clearly worse */
const verdictOf = (dps, ehp) => dps > .5 && ehp < -.5 ? ['mid', tr('overlay.more_damage')] : dps < -.5 && ehp > .5 ? ['mid', tr('overlay.more_defence')] : dps + ehp > .5 ? ['up', tr('overlay.better')] : dps + ehp < -.5 ? ['down', tr('overlay.worse')] : ['', tr('overlay.no_difference')];
const lacking = item => { const short = Object.entries(ATTRIBUTE_NAMES()).filter(([k]) => item.missing[k] > 0).map(([k, l]) => tr('overlay.attribute', { amount: fmt(item.missing[k]), attribute: l })); return short.length ? tr('overlay.missing', { list: LIST.format(short) }) : ''; };
const partsOf = item => ({ dps: item.dps ? item.delta.CombinedDPS / item.dps * 100 : 0, ehp: item.now.TotalEHP ? item.delta.TotalEHP / item.now.TotalEHP * 100 : 0 });
const otherText = item => !item ? `<span class="d">${tr('overlay.measuring')}</span>` : item.error ? `<span class="d">${esc(errorText(item.error))}</span>` : `<b>${gains(partsOf(item)) || `<span class="d">${tr('overlay.no_change')}</span>`}</b>${lacking(item) && `<small>${lacking(item)}</small>`}`;
const otherRows = ({ others, results }) => others.map(name => `<li><span class="t2">${esc(name)}</span><span>${otherText(results[name])}</span></li>`).join('');
const tagLine = (tags = []) => tags.length ? `<p class="still">${tr('overlay.tags', { list: esc(LIST.format(tags.map(tagName))) })}</p>` : '';
const extras = view => `${view.others.length ? `<section class="oth"><h2>${tr('overlay.others')}</h2><ul id="others">${otherRows(view)}</ul></section>` : ''}<footer class="foot"><span>${tr('overlay.ask_note')}</span><button type="button" class="btn" id="ask">${glyph('spark')}${tr('overlay.ask')}</button></footer>`;
function rated(view) {
  const { item, icons } = view;
  if (item.error) return failed(item) + extras(view);
  const { dps, ehp } = partsOf(item), short = lacking(item), rows = changes(item), [look, verdict] = verdictOf(dps, ehp);
  return `${head(art(icons.item), item.title, item.worn ? tr('overlay.in_place_of', { name: esc(item.worn.title) }) : tr('overlay.empty_now', { slot: esc(slotName(item.slot)) }), item.rarity)}
    <p class="ver ${look}">${verdict}</p><div class="two">${big(dps, 'DPS', Math.abs(dps) < .05 ? '' : 'share')}${big(ehp, tr('overlay.ehp'))}</div>
    ${rows ? `<ul class="chg">${rows}</ul>` : `<p class="still">${tr('overlay.defences_same')}</p>`}${short && `<p class="note">${glyph('warn')}${short}</p>`}${item.skipped ? `<p class="note">${glyph('warn')}${ignoredText(item)}: ${esc(LIST.format(item.skipped))}</p>` : ''}${tagLine(view.tags)}${extras(view)}`;
}

/* craft */
const VERDICT_TONES = { craft: 'up', wear: 'up', gamble: 'mid', skip: 'down' };
const sideName = (side, n = 1) => tr(`overlay.side_${side}`, { n });
const gains = ({ dps, ehp }) => [[dps, 'DPS'], [ehp, tr('overlay.ehp_short')]].filter(([v]) => Math.abs(v) >= .05).map(([v, l]) => `<span class="${tone(v)}">${sgn(v, 1)}%</span> ${l}`).join(', ');
const HOW = {
  augment: s => s.side ? tr('overlay.how_augment_side', { side: sideName(s.side) }) : tr('overlay.how_augment'),
  exalt: s => { const n = s.times > 1 ? s.times : 1; return s.side ? tr(s.omen ? 'overlay.how_exalt_omen' : 'overlay.how_exalt_side', { n, side: sideName(s.side, n), omen: s.omen }) : tr('overlay.how_exalt'); },
  swap: s => tr('overlay.how_swap', { side: sideName(s.side), omen: s.omen }), chaos: s => tr(s.omen ? 'overlay.how_chaos_omen' : 'overlay.how_chaos', { side: sideName(s.side) ?? 'mod', omen: s.omen })
};
const howText = s => HOW[s.action]?.(s) ?? tr(`overlay.how_${s.action}`);
const usesText = (step, prices) => `${step.times > 1 && step.price != null ? `${fmt(step.times)} × ` : ''}${priceText(step.price, prices)}`;
function priceText(divine, { exalted } = {}) {
  if (divine == null) return '';
  const [value, unit] = divine >= IN_DIVINE ? [divine, 'div'] : [divine * exalted, 'ex'];
  return `${value < 1 ? exact(value) : fmt(value, value < 10 ? 1 : 0)} ${unit}`;
}
const aim = a => { const line = a.line.split('\n').join(', '); return `<li style="--k:${MOD_COLORS[modKind(line)] || '#a6abb5'}">${glyph(`m_${modKind(line)}`)}<span class="t2 Mexplicit">${esc(line)}</span>${a.tier ? `<span class="t${a.tier === 1 ? ' best' : ''}">T${a.tier}</span>` : '<span></span>'}<b>${gains(a.gain)}</b></li>`; };
const coin = (src, n) => art(src) || `<span class="n">${n}</span>`;
const room = (item, side, label) => `<span>${label}<i>${Array.from({ length: item.rarity === 'MAGIC' ? 1 : item.limit }, (_, i) => `<u class="${i < item.count[side] ? '' : 'free'}"></u>`).join('')}</i></span>`;
const minutes = at => Math.max(0, Math.round((Date.now() / 1000 - at) / 60));
const stepRow = (s, i, { icons, prices, done, at }) => `<li class="${done?.[i] ? 'past' : ''}"${i === at ? ' aria-current="step"' : ''}><span class="coin" data-coin="${esc(s.currency)}" data-n="${i + 1}">${coin(icons[s.currency], i + 1)}</span><div><h2>${esc(s.currency)}${done?.[i] ? ` <small>${tr('overlay.done')}</small>` : i === at ? ` <small>${tr('overlay.now')}</small>` : ''}</h2>${done?.[i] ? '' : lossText(s)}<p class="how">${esc(howText(s))}</p></div><span class="price">${done?.[i] ? glyph('check') : usesText(s, prices)}</span>${s.aims.length && !done?.[i] ? `<ul class="aims">${s.aims.map(aim).join('')}</ul>` : ''}</li>`;
function crafted(view) {
  const { item, icons, pad } = view, route = shownRoute(view), progress = followed(view), folded = !progress && !view.routes && !!route && !!cardRecipe();
  const now = gains(item.now), why = item.corrupted ? tr('overlay.no_more_currency') : !item.routes.length ? tr('overlay.no_mod_helps') : '', name = item.worn && esc(item.worn.title);
  const age = item.prices && minutes(item.prices.at), steps = { icons, prices: item.prices || {}, ...(progress && { done: progress.done, at: progress.at }) };
  return `${head(art(icons[item.base]), item.title, `${item.base !== item.title ? `${esc(item.base)}, ` : ''}${tr('common.level_n', { level: esc(item.level ?? '?') })}`, item.rarity)}
    <p class="ver ${VERDICT_TONES[item.verdict]}">${tr(`overlay.verdict_${item.verdict}`)}</p><div class="say"><p>${now ? tr(name ? 'overlay.as_is_worn' : 'overlay.as_is', { gains: now, name }) : tr(name ? 'overlay.as_is_nothing_worn' : 'overlay.as_is_nothing', { name })} ${why}</p></div>
    ${item.count && item.rarity !== 'NORMAL' ? `<div class="room">${room(item, 'Prefix', tr('overlay.prefixes'))}${room(item, 'Suffix', tr('overlay.suffixes'))}</div>` : ''}
    ${pad ? '' : recipeBar(view)}${pad ? '' : trackBar(view)}${pinBar(view)}${pad ? keypad(pad) : folded ? foldBar(tr('overlay.app_routes'), 'routes') : `${route && !progress ? routeTabs(view, route) : ''}${route ? `<ol class="steps">${route.steps.map((s, i) => stepRow(s, i, steps)).join('')}</ol>${progress?.at === null ? '' : hasStep(view) && !view.costs ? foldBar(tr('overlay.when_and_cost')) : budgetBox(view, route)}` : ''}`}
    <footer class="foot"><span>${item.routes.length ? `${tr('overlay.odds')} ${!item.prices ? tr('overlay.no_price_now') : age < 60 ? tr('overlay.price_minutes', { count: age }) : tr('overlay.price_hours', { count: Math.round(age / 60) })}` : ''}</span><button type="button" class="btn" id="buy">${glyph('ext')}${tr('overlay.find_ready')}</button></footer>`;
}
async function ask() {
  try { await core.invoke('ask_about_item', { text: seen.text }); } catch (e) { $('#ask').replaceWith(errorText(e)); }
}
async function buy(slot) {
  const b = $('#buy'); b.disabled = true; clearTimeout(timer);
  try { const { link } = await core.invoke('tool', { name: 'find_upgrades', args: { slot } }); await core.invoke('open_link', { url: link }); hide(); }
  catch (e) { b.replaceWith(errorText(e)); }
}

const failed = ({ error }) => `<div class="say"><p>${esc(errorText(error))}</p>${closeButton()}</div>`;
const waiting = text => head('', text, '').replace('<div class="pic"></div>', '<i class="spin"></i>');
const busy = () => waiting(tr('overlay.measuring_character'));
function counted({ pile: { stack, quote, exalted }, tags }) {
  const week = quote.trend.at(-1) || 0;
  return `${head(quote.icon ? `<img src="${esc(quote.icon)}" alt="">` : '', quote.name, tr('overlay.each', { price: priceText(quote.divine, { exalted }) }))}<p class="ver up">${priceText(quote.divine * stack.count, { exalted })}</p>
    <div class="say"><p>${stack.piled ? tr('overlay.pile_kept', { amount: fmt(stack.count) }) : tr('overlay.one_added')} ${Math.abs(week) < 1 ? tr('overlay.steady') : tr('overlay.week', { change: `<span class="${tone(week)}">${sgn(week)}%</span>` })}</p></div>${tagLine(tags)}`;
}
const reading = () => waiting(tr('overlay.reading_tab'));
const tab = ({ items, doubts }) => `${head('', tr('overlay.items_read', { n: items }), doubts ? tr('overlay.to_check', { count: doubts }) : tr('overlay.all_clear')).replace('<div class="pic"></div>', '')}<div class="say"><p>${tr('overlay.check_and_save')}</p></div>`;
/* área atual: só o que falta pegar, e as regras */
const areaFact = (e, marked, build) => `<li><div><h2>${esc(e.title)}</h2>${e.gives ? `<p class="up">${esc(e.gives)}</p>` : ''}${marked ? '' : `<p>${esc(e.how)}</p>${e.note ? `<p class="mid">${esc(e.note)}</p>` : ''}<small>${areaSources(e)}</small>`}</div>${e.kind === 'reward' && build ? `<button type="button" class="btn" data-do="area" data-v="${e.id}" aria-label="${tr(marked ? 'overlay.unmark_label' : 'overlay.mark_label', { name: esc(e.title) })}">${marked ? tr('overlay.marked') : `${glyph('check')}${tr('common.done_already')}`}</button>` : ''}</li>`;
function placed({ guide: { here, done, build }, marked, problem }) {
  if (!here.id) return `<div class="say"><p>${noPlace(here.state)} ${tr('overlay.search_place')}</p>${closeButton()}</div>`;
  const ids = [here.id], list = areaEntries(ids, (done || []).filter(id => !marked.includes(id)));
  if (!list.length) return `<div class="say"><p>${esc(areaNothing(here.name, ids))}</p>${closeButton()}</div>`;
  return `${head('', here.name, areaVersion()).replace('<div class="pic"></div>', '')}${problem ? `<p class="note" role="alert">${glyph('warn')}${esc(errorText(problem))}</p>` : ''}<ul class="facts">${list.map(e => areaFact(e, marked.includes(e.id), build)).join('')}</ul>${build ? `<footer class="foot"><span>${tr('overlay.marks_for', { build: esc(build) })}</span></footer>` : ''}`;
}
async function markSeen(id) {
  const view = seen, done = !view.marked.includes(id);
  try { await core.invoke('area_guide', { change: { kind: 'mark', build: view.guide.build, id, done } }); view.marked = done ? [...view.marked, id] : view.marked.filter(m => m !== id); view.problem = null; }
  catch (e) { view.problem = e; }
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
function repaint() {
  if (!seen.status) return;
  // o número pela metade no teclado do cartão troca só a marca decimal
  if (seen.pad) seen.pad.text = seen.pad.text.replace(/[.,]/, decimalMark());
  paint(); fit(true);
}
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
