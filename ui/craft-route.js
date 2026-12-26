/* cartão de craft: escolher, fixar e acompanhar uma rota, e comparar com comprar pronto */
const UNITS = { divine: 'div', exalted: 'ex' }, MOST_ATTEMPTS = 999, PAD_LENGTH = 7, SHOWN_LOSSES = 3;
/* o que a pessoa informou para este item; quem foi ao trade e voltou não digita de novo */
let draft = { text: '', attempts: 1, price: null };
const keepDraft = text => { if (draft.text !== text) draft = { text, attempts: 1, price: null }; };

const followed = ({ pin }) => pin?.progress && !pin.progress.left ? pin.progress : null;
const shownRoute = view => followed(view)?.route || view.item.routes[view.choice || 0];
const budgetOf = view => view.pin?.progress ? view.pin.pinned.budget : { attempts: draft.attempts, price: draft.price };
const doButton = (what, label, { icon, value = '', on } = {}) => `<button type="button" class="btn" data-do="${what}" data-v="${esc(value)}"${on == null ? '' : ` aria-pressed="${on}"`}>${icon ? glyph(icon) : ''}${label}</button>`;
const quoted = lines => LIST.format(lines.map(line => `“${line}”`));

function lossText({ loses = [] }) {
  if (!loses.length) return '';
  const rest = loses.length - SHOWN_LOSSES, lines = loses.slice(0, SHOWN_LOSSES).map(l => `<li>${l.keeps ? tr('craftRoute.kept_worth', { line: esc(l.line), gains: gains(l.keeps) }) : esc(l.line)}</li>`);
  return `<div class="loss">${glyph('warn')}<div><b>${tr('craftRoute.may_lose')}</b><ul>${lines.join('')}${rest > 0 ? `<li>${tr('craftRoute.more', { count: rest })}</li>` : ''}</ul></div></div>`;
}

/* quanto custa e a partir de quando comprar sai mais barato; valores em divine */
function compareCosts({ cost, lucky }, { attempts, price }, exalted) {
  const times = lucky ? attempts : 1, total = cost.once + cost.attempt * times;
  const ready = price && (price[1] === 'divine' ? price[0] : exalted ? price[0] / exalted : null);
  const most = ready != null && lucky && cost.complete && cost.attempt > 0 ? Math.max(0, Math.floor((ready - cost.once) / cost.attempt + 1e-9)) : null;
  return { times, total, ready, most, cheaper: ready == null || total === ready ? null : total > ready ? 'buy' : cost.complete ? 'craft' : null };
}
function budgetBox(view, route) {
  const { prices } = view.item, { cost, lucky } = route, budget = budgetOf(view), priced = cost.once + cost.attempt > 0;
  const { times, total, ready, most, cheaper } = compareCosts(route, budget, prices?.exalted), left = cheaper && Math.abs(total - ready);
  const answer = !priced || ready == null ? '' : cheaper === 'buy' ? tr('craftRoute.ready_cheaper', { price: priceText(left, prices) }) : cheaper === 'craft' ? tr(lucky ? 'craftRoute.craft_cheaper_lucky' : 'craftRoute.craft_cheaper', { price: priceText(left, prices) }) : cost.complete ? tr('craftRoute.same_cost') : tr('craftRoute.cannot_compare');
  const limit = most == null ? '' : most === 0 ? tr('craftRoute.one_is_more') : tr('craftRoute.limit', { n: most });
  const risky = route.steps.findIndex(s => s.loses?.length) + 1;
  const lines = [
    lucky && priced && `<p class="row"><span>${cost.once ? tr('craftRoute.each_attempt_rune', { price: priceText(cost.once, prices) }) : tr('craftRoute.each_attempt')}</span><b>${priceText(cost.attempt, prices)}</b></p>`,
    priced && `<p class="row"><span>${lucky ? tr(cost.complete ? 'craftRoute.attempts' : 'craftRoute.attempts_partial', { n: times }) : tr(cost.complete ? 'craftRoute.whole' : 'craftRoute.whole_partial')}</span><b>${priceText(total, prices)}</b></p>`
  ].filter(Boolean).join('');
  return `<section class="cmp"><p class="stop"><b>${tr('craftRoute.when_to_stop')}</b> ${tr(`craftRoute.stop_${route.stop}`)} ${limit}${risky ? ` <b>${tr('craftRoute.risky_step', { step: risky })}</b>` : ''}</p>${lines}
    ${answer && `<p class="answer">${answer}</p>`}${lucky && route.stop === 'full' && priced ? `<p class="d">${tr('craftRoute.another_item')}</p>` : ''}
    <div class="acts">${lucky ? doButton('pad', tr('craftRoute.set_attempts', { count: budget.attempts }), { icon: 'edit', value: 'attempts' }) : ''}${doButton('pad', budget.price ? tr('craftRoute.ready_price', { price: amountText(budget.price) }) : tr('craftRoute.set_ready_price'), { icon: 'edit', value: 'price' })}</div></section>`;
}
const amountText = ([value, unit]) => `${fmt(value, value % 1 ? 2 : 0)} ${UNITS[unit]}`;

function routeTabs(view, route) {
  const { item } = view, chosen = item.routes.indexOf(route), names = item.routes.map((r, i) => doButton('route', tr(`craftRoute.route_${r.kind}`), { value: i, on: i === chosen }));
  return `<div class="routes">${names.length > 1 ? `<div role="group" aria-label="${tr('craftRoute.routes')}">${names.join('')}</div>` : '<span></span>'}${view.pin && !view.pin.error ? doButton('pin', tr('craftRoute.pin'), { icon: 'check' }) : ''}</div>`;
}

function pinBar({ item, pin, undo, failed }) {
  if (!pin) return '';
  const bar = (text, buttons = '') => `<section class="pin"><p>${text}</p>${buttons && `<div class="acts">${buttons}</div>`}</section>`;
  const problem = pin.error || failed ? bar(esc(errorText(pin.error || failed))) : '';
  const back = undo ? bar(tr('craftRoute.released', { name: esc(undo.item.name) }), doButton('undo', tr('common.undo'))) : '';
  if (!pin.pinned) return problem + back;
  const { pinned, progress } = pin, name = `<b>${esc(pinned.item.name)}</b>${pinned.item.base === pinned.item.name ? '' : `, ${esc(pinned.item.base)}`}`, release = doButton('release', tr('craftRoute.release'));
  if (pin.match === 'maybe') return problem + back + bar(tr('craftRoute.maybe_pinned', { name }), doButton('same', tr('craftRoute.same'), { icon: 'check' }) + doButton('other', tr('craftRoute.not_same')));
  if (pin.match === 'other') return problem + back + bar(tr('craftRoute.other_pinned', { name }), release);
  if (progress.left) return problem + back + bar(`${tr(`craftRoute.left_${progress.left}`, { name, lost: esc(quoted(progress.lost || [])) })} ${tr(item.routes.length && ['craft', 'gamble'].includes(item.verdict) ? 'craftRoute.pin_other' : 'craftRoute.better_stop')}`, release);
  return problem + back + bar(progress.at == null ? tr('craftRoute.pinned_over', { name }) : tr('craftRoute.pinned_step', { name, step: progress.at + 1, total: progress.route.steps.length }), release);
}

/* o cartão não recebe o teclado, que é do jogo, então os números entram por botões */
function keypad({ field, text, unit }) {
  const key = k => `<button type="button" class="btn" data-do="key" data-v="${k}">${k === 'back' ? tr('common.erase') : k}</button>`;
  return `<section class="pad"><p>${tr(field === 'price' ? 'craftRoute.type_price' : 'craftRoute.type_attempts')}</p><output>${text || '0'}${field === 'price' ? ` ${UNITS[unit]}` : ''}</output>
    ${field === 'price' ? `<div class="units" role="group" aria-label="${tr('common.coin')}">${Object.entries(UNITS).map(([k, l]) => doButton('unit', l, { value: k, on: k === unit })).join('')}</div>` : ''}
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, field === 'price' ? decimalMark() : '', 0, 'back'].map(k => k === '' ? '<span></span>' : key(k)).join('')}</div>
    <div class="acts">${doButton('done', tr('craftRoute.done'), { icon: 'check' })}${doButton('cancel', tr('common.cancel'))}</div></section>`;
}
function typed(text, key) {
  const mark = decimalMark();
  if (key === 'back') return text.slice(0, -1);
  if (text.length >= PAD_LENGTH || key === mark && text.includes(mark)) return text;
  return key === mark ? `${text || '0'}${mark}` : text === '0' ? key : text + key;
}

async function changePin(change, undo = null) {
  const view = seen;
  try {
    const pin = await core.invoke('pinned_route', { text: view.text, item: view.item, change });
    Object.assign(view, { pin, undo, failed: null });
  } catch (e) { view.failed = e; }
  if (seen === view) refresh();
}
function refresh() {
  const held = document.activeElement?.dataset || {};
  paint(); fit(true);
  if (held.do) $(`[data-do="${held.do}"][data-v="${held.v}"]`, card)?.focus();
}
function setBudget(budget) {
  if (seen.pin?.progress) return changePin({ budget });
  Object.assign(draft, budget); refresh();
}
const ACTS = {
  route: v => { seen.choice = +v; refresh(); },
  pin: () => changePin({ pin: { route: seen.choice || 0, budget: budgetOf(seen) } }, seen.pin.pinned),
  release: () => { if (seen.pin.progress) Object.assign(draft, budgetOf(seen)); return changePin({ restore: null }, seen.pin.pinned); },
  undo: () => changePin({ restore: seen.undo }),
  pad: field => { seen.pad = { field, text: '', unit: budgetOf(seen).price?.[1] || 'divine' }; refresh(); },
  key: k => { seen.pad.text = typed(seen.pad.text, k); refresh(); },
  unit: unit => { seen.pad.unit = unit; refresh(); },
  cancel: () => { seen.pad = null; refresh(); },
  done: () => {
    const { field, text, unit } = seen.pad, value = +text.replace(',', '.'), budget = budgetOf(seen);
    seen.pad = null;
    // vazio ou zero no preço apaga o que estava
    if (field === 'price') return setBudget({ ...budget, price: value ? [value, unit] : null });
    return value ? setBudget({ ...budget, attempts: Math.min(MOST_ATTEMPTS, value) }) : refresh();
  }
};
const act = (what, value) => ACTS[what](value);
