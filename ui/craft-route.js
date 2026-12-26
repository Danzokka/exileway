/* cartão de craft: escolher, fixar e acompanhar uma rota, e comparar com comprar pronto */
const ROUTE_NAMES = { best: 'Sugerida', cost: 'Mais barata', risk: 'Menos risco' };
const STOPS = {
  last: 'Pare depois do último passo.', full: 'Pare quando as vagas acabarem, ou antes, se o item já servir para você.',
  hit: 'Pare quando entrar um mod que ajude ou quando sair um mod bom.'
};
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
  const rest = loses.length - SHOWN_LOSSES, lines = loses.slice(0, SHOWN_LOSSES).map(l => `<li>${esc(l.line)}${l.keeps ? ` <span class="d">vale</span> ${gains(l.keeps)}` : ''}</li>`);
  return `<div class="loss">${glyph('warn')}<div><b>Antes de usar: pode tirar um mod bom</b><ul>${lines.join('')}${rest > 0 ? `<li>e mais ${fmt(rest)}</li>` : ''}</ul></div></div>`;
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
  const answer = !priced || ready == null ? '' : cheaper === 'buy' ? `Comprar pronto custa ${priceText(left, prices)} a menos.` : cheaper === 'craft' ? `Craftar custa ${priceText(left, prices)} a menos${lucky ? ', se der certo até aí' : ''}.` : cost.complete ? 'Custa o mesmo.' : 'Falta o preço de uma moeda, então não dá para comparar.';
  const limit = most == null ? '' : most === 0 ? 'Uma tentativa já custa mais que comprar.' : `Depois de ${most === 1 ? '1 tentativa' : `${fmt(most)} tentativas`}, comprar sai mais barato.`;
  const risky = route.steps.findIndex(s => s.loses?.length) + 1;
  const lines = [
    lucky && priced && `<p class="row"><span>Cada tentativa${cost.once ? ` (a runa custa ${priceText(cost.once, prices)}, uma vez)` : ''}</span><b>${priceText(cost.attempt, prices)}</b></p>`,
    priced && `<p class="row"><span>${lucky ? times === 1 ? '1 tentativa' : `${fmt(times)} tentativas` : 'A rota toda'}${cost.complete ? '' : ', sem as moedas que não têm preço'}</span><b>${priceText(total, prices)}</b></p>`
  ].filter(Boolean).join('');
  return `<section class="cmp"><p class="stop"><b>Quando parar.</b> ${STOPS[route.stop]} ${limit}${risky ? ` <b>O passo ${risky} pode tirar um mod bom.</b>` : ''}</p>${lines}
    ${answer && `<p class="answer">${answer}</p>`}${lucky && route.stop === 'full' && priced ? '<p class="d">Outra tentativa pede outro item igual, que não entra na conta.</p>' : ''}
    <div class="acts">${lucky ? doButton('pad', `Tentativas: ${fmt(budget.attempts)}`, { icon: 'edit', value: 'attempts' }) : ''}${doButton('pad', budget.price ? `Pronto: ${amountText(budget.price)}` : 'Preço do pronto', { icon: 'edit', value: 'price' })}</div></section>`;
}
const amountText = ([value, unit]) => `${fmt(value, value % 1 ? 2 : 0)} ${UNITS[unit]}`;

function routeTabs(view, route) {
  const { item } = view, chosen = item.routes.indexOf(route), names = item.routes.map((r, i) => doButton('route', ROUTE_NAMES[r.kind], { value: i, on: i === chosen }));
  return `<div class="routes">${names.length > 1 ? `<div role="group" aria-label="Rotas">${names.join('')}</div>` : '<span></span>'}${view.pin && !view.pin.error ? doButton('pin', 'Fixar rota', { icon: 'check' }) : ''}</div>`;
}

const LEFT = {
  corrupted: () => 'o item foi corrompido e não aceita mais moeda', lost: ({ lost }) => `o item perdeu ${quoted(lost)}`,
  blocked: () => 'a próxima moeda não serve mais nele', missed: () => 'as vagas acabaram e nada do que entrou ajuda você'
};
function pinBar({ item, pin, undo, failed }) {
  if (!pin) return '';
  const bar = (text, buttons = '') => `<section class="pin"><p>${text}</p>${buttons && `<div class="acts">${buttons}</div>`}</section>`;
  const problem = pin.error || failed ? bar(esc(errorText(pin.error || failed))) : '';
  const back = undo ? bar(`A rota de <b>${esc(undo.item.name)}</b> foi solta.`, doButton('undo', 'Desfazer')) : '';
  if (!pin.pinned) return problem + back;
  const { pinned, progress } = pin, name = `<b>${esc(pinned.item.name)}</b>${pinned.item.base === pinned.item.name ? '' : `, ${esc(pinned.item.base)}`}`, release = doButton('release', 'Soltar rota');
  if (pin.match === 'maybe') return problem + back + bar(`Parece o item da rota fixada: ${name}. É o mesmo?`, doButton('same', 'É o mesmo', { icon: 'check' }) + doButton('other', 'Não é'));
  if (pin.match === 'other') return problem + back + bar(`Este não é o item da rota fixada: ${name}.`, release);
  if (progress.left) return problem + back + bar(`Saiu da rota de ${name}: ${esc(LEFT[progress.left](progress))}. ${item.routes.length && ['craft', 'gamble'].includes(item.verdict) ? 'Fixe outra rota abaixo ou pare aqui.' : 'Melhor parar aqui.'}`, release);
  return problem + back + bar(`Rota fixada em ${name}. ${progress.at == null ? 'Rota concluída: pare aqui.' : `Passo ${progress.at + 1} de ${progress.route.steps.length}.`}`, release);
}

/* o cartão não recebe o teclado, que é do jogo, então os números entram por botões */
function keypad({ field, text, unit }) {
  const key = k => `<button type="button" class="btn" data-do="key" data-v="${k}">${k === 'back' ? 'Apagar' : k}</button>`;
  return `<section class="pad"><p>${field === 'price' ? 'Preço do item pronto, que você viu no trade' : 'Quantas tentativas você quer pagar'}</p><output>${text || '0'}${field === 'price' ? ` ${UNITS[unit]}` : ''}</output>
    ${field === 'price' ? `<div class="units" role="group" aria-label="Moeda">${Object.entries(UNITS).map(([k, l]) => doButton('unit', l, { value: k, on: k === unit })).join('')}</div>` : ''}
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, field === 'price' ? decimalMark() : '', 0, 'back'].map(k => k === '' ? '<span></span>' : key(k)).join('')}</div>
    <div class="acts">${doButton('done', 'Pronto', { icon: 'check' })}${doButton('cancel', 'Cancelar')}</div></section>`;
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
