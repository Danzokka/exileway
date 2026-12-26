/* o que vender primeiro: três grupos à vista, sem nota, e em cada um o que vale mais vem antes */
const SELL_FALL = -10;
const SELL_GROUPS = ['falling', 'wanted', 'slow'];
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

function sellPlace(q, worth) {
  const volume = volumeText(q), by = weekOf(q);
  if (thin(q)) return ['slow', tr('sellFirst.barely', { volume })];
  if (worth > q.volume) return ['slow', tr('sellFirst.too_big', { volume })];
  return [by <= SELL_FALL ? 'falling' : 'wanted', tr(Math.abs(by) < .5 ? 'sellFirst.flat' : by > 0 ? 'sellFirst.rose' : 'sellFirst.fell', { change: fmt(Math.abs(by)), volume })];
}

/* `rows` já na ordem; `out` diz quanto de cada pilha ficou de fora e por quê; `unpriced` não entra em conta nenhuma */
function sellFirst(piles, { stages = [], wished = new Set(), kept = () => false, names = [] } = {}) {
  const rows = [], out = [], unpriced = [];
  for (const { name, count, q } of piles) {
    const need = buildNeed(name, stages, names), whole = kept(name) ? 'keep' : wished.has(name) ? 'wish' : need === null ? 'cited' : PRICE_COINS.includes(name) ? 'coin' : '';
    const held = whole ? count : Math.min(count, need), sell = count - held;
    if (held) out.push({ name, count, q, held, need, why: whole || 'build' });
    if (!sell) continue;
    if (!q?.divine) { unpriced.push({ name, count: sell, q }); continue; }
    const worth = q.divine * sell, [group, why] = sellPlace(q, worth);
    rows.push({ name, count, q, sell, worth, group, why: held ? `${why} ${tr('sellFirst.needs', { count: need })}` : why });
  }
  rows.sort((a, b) => SELL_GROUPS.indexOf(a.group) - SELL_GROUPS.indexOf(b.group) || b.worth - a.worth);
  return { rows, out, unpriced };
}

const LEFT_OUT = ['keep', 'wish', 'build', 'cited', 'coin'];
const sellRow = p => `<button type="button" class="li sell" data-open="${esc(p.name)}">${quotePic(p.q)}<span class="tx"><b>${esc(p.name)}</b><small>${p.sell < p.count ? `<span class="b">${tr('sellFirst.part', { count: p.sell, total: p.count })}</span>` : `<span>${tr('sellFirst.in_stash', { count: p.sell })}</span>`}${thinTag(p.q)}<span>${esc(p.why)}</span></small></span><span class="r wk">${weekText(p.q)}</span><span class="r">${priceHtml(p.worth)}</span></button>`;
const sellPlain = (p, note) => `<div class="li sell">${quotePic(p.q)}<span class="tx"><b>${esc(p.name)}</b><small>${note}</small></span></div>`;
function sellNotes(rows) {
  const lost = [ITEM_TAGS.error && tr('sellFirst.the_tags'), WISHES.error && tr('sellFirst.the_wishlist')].filter(Boolean), age = countAge();
  return [age && tr('sellFirst.age', { age: capital(age) }), lost.length && tr('sellFirst.unread', { what: LIST.format(lost) }),
    D.plan && D.stages.some(s => !Array.isArray(s.runes)) && rows.some(p => SOCKETED_KINDS.includes(p.q.kind)) && tr('sellFirst.runes')].filter(Boolean);
}
function paintSell() {
  const box = $('#sell-list'), open = $('#sell-out-list')?.hidden === false; if (!box) return;
  // sem guia seguido, a única etapa é o próprio personagem
  const { rows, out, unpriced } = sellFirst(byTag('stash', piles(), p => pileMark(p.name)), { stages: D.plan ? D.stages : [], wished: wishedPiles(WISHES.list), kept: name => pileMark(name).tags.includes('keep'), names: [...MARKET.byName.keys()] });
  const why = LEFT_OUT.map(id => [id, out.filter(p => p.why === id).length]).filter(([, count]) => count).map(([id, count]) => tr(`sellFirst.out_${id}`, { count }));
  box.innerHTML = `<div class="sellh"><p class="m">${tr('sellFirst.order', { fall: -SELL_FALL })}</p>${sellNotes(rows).map(text => `<p class="wa">${esc(text)}</p>`).join('')}</div>`
    + (rows.length ? SELL_GROUPS.map(id => { const list = rows.filter(p => p.group === id); return list.length ? `<h3 class="grp">${tr(`sellFirst.group_${id}`)}</h3>${list.map(sellRow).join('')}` : ''; }).join('') : empty(tr('sellFirst.nothing'), tr('sellFirst.nothing_note')))
    + (unpriced.length ? `<h3 class="grp">${tr('sellFirst.unpriced')}</h3>${unpriced.map(p => sellPlain(p, tr('sellFirst.in_stash', { count: p.count }))).join('')}` : '')
    + (out.length ? `<div class="sellh"><p>${tr('sellFirst.left_out', { n: out.length, list: LIST.format(why) })}</p>${button(tr(open ? 'sellFirst.hide' : 'sellFirst.show'), { data: `id="sell-out" aria-expanded="${open}" aria-controls="sell-out-list"` })}</div><div id="sell-out-list"${open ? '' : ' hidden'}>${out.map(p => sellPlain(p, `<span>${tr('sellFirst.held', { count: p.held, total: p.count })}</span><span>${tr(`sellFirst.why_${p.why}`, { count: p.need })}</span>`)).join('')}</div>` : '');
  if ($('#sell-out')) $('#sell-out').onclick = e => { const list = $('#sell-out-list'); list.hidden = !list.hidden; e.currentTarget.setAttribute('aria-expanded', !list.hidden); $('span', e.currentTarget).textContent = tr(list.hidden ? 'sellFirst.show' : 'sellFirst.hide'); };
}
