/* o que vender primeiro: três grupos à vista, sem nota, e em cada um o que vale mais vem antes */
const SELL_FALL = -10;
const SELL_GROUPS = { falling: 'Caindo de preço, com procura', wanted: 'Com procura', slow: 'Pouca procura, por isso ficam no fim' };
/* com elas se paga e se dá preço, então não há o que vender */
const PRICE_COINS = ['Divine Orb', 'Exalted Orb'];
const SOCKETED_KINDS = ['Runes', 'SoulCores', 'Idols'];

/* "Iron Rune" não pode ser achada dentro de "Greater Iron Rune" */
const cites = (text, name, names) => names.filter(n => n !== name && n.includes(name)).sort((a, b) => b.length - a.length).reduce((rest, n) => rest.replaceAll(n, ''), text).includes(name);
/* quanto o build seguido pede: o maior número entre as etapas, ou null quando o guia cita o item sem dizer quantos */
function buildNeed(name, stages, names) {
  const need = Math.max(0, ...stages.map(s => [...s.skills.flatMap(k => [k.name, ...k.supports]), ...Array.isArray(s.runes) ? s.runes : []].filter(n => n === name).length));
  return need || (stages.some(s => s.slots.some(slot => cites(String(slot.additional_text || ''), name, names))) ? null : 0);
}
/* o que a lista de desejos espera entre o que se empilha */
const wishedPiles = wishes => new Set(wishes.filter(w => !w.bought).map(({ thing: { named, change } }) => named?.name || change?.swap?.[1]).filter(Boolean));

const sellTrend = q => { const by = weekOf(q); return Math.abs(by) < .5 ? 'Preço estável em 7 dias' : `${by > 0 ? 'Subiu' : 'Caiu'} ${fmt(Math.abs(by))}% em 7 dias`; };
function sellPlace(q, worth) {
  if (thin(q)) return ['slow', `Quase não é negociado: ${volumeText(q)} no dia. O preço pode estar longe do que alguém paga.`];
  if (worth > q.volume) return ['slow', `A pilha vale mais do que tudo o que foi negociado no dia, ${volumeText(q)}: demora a vender inteira.`];
  return [weekOf(q) <= SELL_FALL ? 'falling' : 'wanted', `${sellTrend(q)}, com ${volumeText(q)} negociados no dia.`];
}

/* `rows` já na ordem; `out` diz quanto de cada pilha ficou de fora e por quê; `unpriced` não entra em conta nenhuma */
function sellFirst(piles, { stages = [], wished = new Set(), kept = () => false, names = [] } = {}) {
  const rows = [], out = [], unpriced = [], order = Object.keys(SELL_GROUPS);
  for (const { name, count, q } of piles) {
    const need = buildNeed(name, stages, names), whole = kept(name) ? 'keep' : wished.has(name) ? 'wish' : need === null ? 'cited' : PRICE_COINS.includes(name) ? 'coin' : '';
    const held = whole ? count : Math.min(count, need), sell = count - held;
    if (held) out.push({ name, count, q, held, need, why: whole || 'build' });
    if (!sell) continue;
    if (!q?.divine) { unpriced.push({ name, count: sell, q }); continue; }
    const worth = q.divine * sell, [group, why] = sellPlace(q, worth);
    rows.push({ name, count, q, sell, worth, group, why: held ? `${why} O build pede ${fmt(need)}.` : why });
  }
  rows.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || b.worth - a.worth);
  return { rows, out, unpriced };
}

const LEFT_OUT = {
  keep: ['com a etiqueta Guardar', () => 'Etiqueta Guardar'], wish: ['na lista de desejos', () => 'Na lista de desejos'],
  build: ['para o build que você segue', p => `O build pede ${fmt(p.need)}`], cited: ['no guia, sem quantidade', () => 'O guia cita, mas não diz quantos'],
  coin: ['usadas para dar preço', () => 'É a moeda dos preços']
};
const sellRow = p => `<button type="button" class="li sell" data-open="${esc(p.name)}">${quotePic(p.q)}<span class="tx"><b>${esc(p.name)}</b><small>${p.sell < p.count ? `<span class="b">vender ${fmt(p.sell)} de ${fmt(p.count)}</span>` : `<span>${fmt(p.sell)} no stash</span>`}${thinTag(p.q)}<span>${esc(p.why)}</span></small></span><span class="r wk">${weekText(p.q)}</span><span class="r">${priceHtml(p.worth)}</span></button>`;
const sellPlain = (p, note) => `<div class="li sell">${quotePic(p.q)}<span class="tx"><b>${esc(p.name)}</b><small>${note}</small></span></div>`;
function sellNotes(rows) {
  const lost = [ITEM_TAGS.error && 'as etiquetas', WISHES.error && 'a lista de desejos'].filter(Boolean), age = countAge();
  return [age && `${capital(age)}. O que você já vendeu depois disso ainda aparece.`, lost.length && `Não deu para ler ${LIST.format(lost)}, então pode haver aqui algo que você quer guardar.`,
    D.plan && D.stages.some(s => !Array.isArray(s.runes)) && rows.some(p => SOCKETED_KINDS.includes(p.q.kind)) && 'O app não sabe quais runas o build que você segue pede, porque o guia não diz. Confira antes de vender as suas.'].filter(Boolean);
}
function paintSell() {
  const box = $('#sell-list'), open = $('#sell-out-list')?.hidden === false; if (!box) return;
  // sem guia seguido, a única etapa é o próprio personagem
  const { rows, out, unpriced } = sellFirst(byTag('stash', piles(), p => pileMark(p.name)), { stages: D.plan ? D.stages : [], wished: wishedPiles(WISHES.list), kept: name => pileMark(name).tags.includes('keep'), names: [...MARKET.byName.keys()] });
  const why = Object.entries(LEFT_OUT).map(([id, [text]]) => [out.filter(p => p.why === id).length, text]).filter(([n]) => n);
  box.innerHTML = `<div class="sellh"><p class="m">Primeiro o que caiu ${-SELL_FALL}% ou mais em 7 dias, depois o resto com procura, e no fim o que quase não é negociado. Em cada grupo, o que vale mais vem antes.</p>${sellNotes(rows).map(text => `<p class="wa">${esc(text)}</p>`).join('')}</div>`
    + (rows.length ? Object.entries(SELL_GROUPS).map(([id, title]) => { const list = rows.filter(p => p.group === id); return list.length ? `<h3 class="grp">${title}</h3>${list.map(sellRow).join('')}` : ''; }).join('') : empty('Nada para vender agora', 'O que você tem está guardado, faz parte do build ou não tem preço hoje.'))
    + (unpriced.length ? `<h3 class="grp">Sem preço hoje, fora da ordem</h3>${unpriced.map(p => sellPlain(p, `${fmt(p.count)} no stash`)).join('')}` : '')
    + (out.length ? `<div class="sellh"><p>${plural(out.length, 'pilha ficou', 'pilhas ficaram')} de fora, inteira${out.length > 1 ? 's' : ''} ou em parte: ${LIST.format(why.map(([n, text]) => `${fmt(n)} ${text}`))}.</p>${button(open ? 'Esconder' : 'Ver quais', { data: `id="sell-out" aria-expanded="${open}" aria-controls="sell-out-list"` })}</div><div id="sell-out-list"${open ? '' : ' hidden'}>${out.map(p => sellPlain(p, `<span>${fmt(p.held)} de ${fmt(p.count)}</span><span>${LEFT_OUT[p.why][1](p)}</span>`)).join('')}</div>` : '');
  if ($('#sell-out')) $('#sell-out').onclick = e => { const list = $('#sell-out-list'); list.hidden = !list.hidden; e.currentTarget.setAttribute('aria-expanded', !list.hidden); $('span', e.currentTarget).textContent = list.hidden ? 'Ver quais' : 'Esconder'; };
}
