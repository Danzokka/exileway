const COMPARED = [['CombinedDPS', 'DPS', 'k_dps', 'ac'], ...LAB_ROWS.filter(([k]) => k !== 'SpiritUnreserved')];
const RARITIES = { RARE: 'Rare', UNIQUE: 'Unique', MAGIC: 'Magic', NORMAL: 'Normal' };

function openItem(item) {
  const rarity = RARITIES[item.rarity] || 'Rare', by = k => signed(Math.round(item.delta[k])), lack = lackTags(item.missing);
  openSide(slotName(item.slot), itemSheet({ name: item.title, base: item.base, rarity, detail: item.detail, quality: item.detail.quality, ilvl: item.detail.level }, {
    extra: `${item.skipped ? `<p class="wa">${ignoredText(item)}, porque o Path of Building não entende: ${esc(LIST.format(item.skipped))}</p>` : ''}<div class="vals"><span style="--k:var(--ac)">${glyph('k_dps')}DPS <b>${by('CombinedDPS')}</b></span><span style="--k:var(--plain)">${glyph('k_ehp')}Vida efetiva <b>${by('TotalEHP')}</b></span>${lack ? `${lack}<span class="m">O ganho só vale com o requisito atendido.</span>` : ''}</div>`,
    actions: `${button('Testar no E se', { icon: 'swap', data: 'data-try' })}${wishButton()}${button('Tirar da lista', { icon: 'trash', kind: 'gh', data: 'data-drop' })}` }));
  $('#side [data-try]').onclick = () => { startLab({ slot: item.slot, item: state.items[item.index].text }); };
  $('#side [data-wish]').onclick = () => saveWish(itemWish(item, 'queue'));
  $('#side [data-drop]').onclick = () => dropItem(item.index);
}
function openPaste(quiet) {
  openSide('Medir um item', `<section class="sec" style="border:0"><div class="field">${area('paste', { placeholder: 'Cole o texto do item copiado no jogo ou no trade', label: 'Texto do item' })}<span class="no" id="paste-note" role="alert"></span></div><div class="acts">${button('Medir', { kind: 'pri', data: 'id="paste-go" disabled' })}<span class="m">${keyCaps('Ctrl+Enter')}</span></div>${CHOICES?.captureKey ? `<p class="m" style="margin-top:16px">No jogo é mais rápido: mouse no item e ${keyCaps(CHOICES.captureKey)}</p>` : ''}</section>`);
  const field = $('#paste'), b = $('#paste-go'), note = text => { field.setAttribute('aria-invalid', !!text); $('#paste-note').textContent = text; };
  onArea('paste', text => { note(''); b.disabled = !text.trim(); }); if (quiet !== true) field.focus();
  field.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); b.click(); } };
  b.onclick = async () => {
    b.disabled = true; b.innerHTML = `${busyMark}<span>Medindo</span>`;
    const { item, good, bad } = await addItems(field.value), failure = good ? '' : RATED.error || (!item || item.error ? errorText(item?.error || { code: 'not_an_item' }) : '');
    b.disabled = false; b.innerHTML = '<span>Medir</span>';
    if (failure) { if (!field.isConnected) return complain(failure); note(failure); return field.focus(); }
    if (item.slot) state.compareSlot = item.slot;
    save(); if (bad) complain(`${plural(good, 'item medido', 'itens medidos')}. ${plural(bad, 'texto não era item', 'textos não eram itens')}.`); else announce(item);
    if (field.isConnected) closeSide();
    if (['compare', 'upgrades'].includes(ROUTE.id)) route(); else say({ icon: itemPic(item.title, item.base), text: `${item.title} medido`, value: 'Comparar', run: () => go('compare') });
  };
}
/* a ring is measured in place of each one the character wears */
const inSlot = (item, slot) => { if (item.slot === slot) return item; const other = item.others?.find(o => o.slot === slot); return other && { ...item, ...other, others: undefined }; };
const measured = () => RATED.items.filter(i => !i.error);
const taggedItems = () => byTag('compare', measured(), itemMark);
const comparedSlots = () => [...new Set(taggedItems().flatMap(i => [i.slot, ...(i.others || []).map(o => o.slot)]))];
const comparedSlot = () => { const slots = comparedSlots(); return slots.includes(state.compareSlot) ? state.compareSlot : slots[0]; };

PAGES.compare = {
  title: 'Comparar', need: () => Promise.all([rateItems().then(needItemTags), CHOICES || needChoices()]),
  top() {
    const slots = comparedSlots();
    return `${slots.length ? select('compare-slot', slotOptions(slots), comparedSlot(), { label: 'Espaço' }) : ''}${tagFilter('compare', measured().map(itemMark))}<span class="sp"></span>${state.items.length ? button('Limpar lista', { icon: 'trash', kind: 'gh', data: 'id="compare-clear"' }) : ''}${button('Medir um item', { icon: 'paste', data: 'id="compare-add"' })}`;
  },
  html() {
    const slot = comparedSlot(), broken = RATED.items.filter(i => i.error).length, note = RATED.error || (broken ? `${plural(broken, 'texto não é um item', 'textos não são itens')} que o Path of Building conhece.` : '');
    if (!slot) return empty('Nenhum item para comparar', `Copie um item no jogo${CHOICES?.captureKey ? ` com ${keyCaps(CHOICES.captureKey)}` : ''} ou cole o texto dele. O app mede cada um no seu personagem.${note ? `<br><span class="no">${esc(note)}</span>` : ''}`, button('Medir um item', { icon: 'paste', kind: 'pri', data: 'id="compare-first"' }));
    const all = measured().map(i => inSlot(i, slot)).filter(Boolean).sort((a, b) => b.score - a.score), items = byTag('compare', all, itemMark), worn = D.gear[slot], now = items[0].now, cols = [null, ...items];
    const value = (c, k) => now[k] + (c ? c.delta[k] : 0), useful = (c, k) => k.endsWith('Resist') ? Math.min(RESIST_CAP, value(c, k)) : value(c, k), same = ([k]) => items.every(i => Math.abs(i.delta[k]) < .5), equal = COMPARED.filter(same);
    const best = all.find(i => i.score > 0), lit = c => (c || null) === (best || null) ? 'wn' : '';
    const cell = (c, k) => { const v = value(c, k), resist = k.endsWith('Resist'), top = cols.every(o => useful(o, k) <= useful(c, k) + .5), by = c ? Math.round(c.delta[k]) : 0; return `<span class="cv ${lit(c)}"><b class="${resist && v < RESIST_CAP ? 'no' : top ? '' : 'nb'}">${fmt(v)}${resist ? '%' : ''}</b> ${by ? resist && v > RESIST_CAP && now[k] >= RESIST_CAP ? '<span class="d">acima do teto</span>' : signed(by) : ''}</span>`; };
    const mods = item => { const d = item ? detailOf(item) : null; return d ? [...d.implicits.map(line => modRow({ line }, 'implicit')), ...d.mods.map(m => modRow(m))].join('') || '<p class="m">Sem mods.</p>' : '<p class="m">Nada equipado.</p>'; };
    const extras = item => { const d = item && detailOf(item), quality = +(item?.detail?.quality ?? item?.quality) || 0; return d ? `<span class="acts" style="gap:4px">${tag('', quality ? `+${quality}%` : 'sem qualidade', quality ? '' : 'wa')}${d.runes.map(r => `<span data-tip="${esc(tip(r.name, ...r.lines))}"><span class="gm s">${picture(artOf('items', r.name)) || glyph('m_dot')}</span></span>`).join('')}${d.sockets > d.runes.length ? tag('', plural(d.sockets - d.runes.length, 'soquete vazio', 'soquetes vazios'), 'wa') : ''}</span>` : ''; };
    const label = (l, icon, c) => `<span class="rl">${tinted(icon, c)}${l}</span>`;
    const score = i => { const dps = gainOf(i), ehp = pct(i.now.TotalEHP + i.delta.TotalEHP, i.now.TotalEHP), part = (v, l) => `<span><b class="${v > .05 ? 'ok' : v < -.05 ? 'no' : 'm'}">${Math.abs(v) < .05 ? 'igual' : `${sgn(v, 1)}%`}</b> <small>${l}</small></span>`; return part(dps, 'DPS') + part(ehp, 'vida efetiva'); };
    return `<section class="pan"><div class="cmp" style="--n:${cols.length}"><span class="hd0"></span><div class="cmh hd0 ${lit(null)}">${itemPic(worn?.name, worn?.base)}<b class="t2 b ${esc(worn?.rarity || '')}">${esc(worn?.name || 'Vazio')}</b><span></span><span class="m">em uso, ${esc(slotName(slot).toLowerCase())}</span>${best ? '' : `<div class="tags">${tag('check', 'continua sendo a melhor', 'ok')}</div>`}</div>
      ${items.map(i => `<div class="cmh hd0 ${lit(i)}">${itemPic(i.title, i.base)}<b class="t2 b ${RARITIES[i.rarity] || ''}">${esc(i.title)}</b>${button('', { icon: 'x', kind: 'gh', name: `Tirar ${esc(i.title)}`, data: `data-drop="${i.index}"` })}<span class="t2 m">${esc(i.base)}</span><div class="score">${score(i)}</div><div class="tags">${i === best ? tag('check', 'melhor opção', 'ok') : ''}${lackTags(i.missing)}${i.skipped ? `<span data-tip="${esc(tip('O Path of Building não entende', ...i.skipped))}">${tag('warn', ignoredText(i), 'wa')}</span>` : ''}</div></div>`).join('')}
      ${COMPARED.filter(r => !same(r)).map(([k, l, icon, c]) => label(l, icon, c) + cols.map(o => cell(o, k)).join('')).join('')}
      ${label('Qualidade e runas', 'm_dot', 'rare')}${cols.map((c, i) => `<span class="${lit(c)}">${extras(i ? c : worn)}</span>`).join('')}
      ${label('Preço', 'm_rar', 'gold')}<span class="cv m ${lit(null)}">é a sua</span>${items.map(i => `<span class="cv ${lit(i)}">${priceField(i)}<span data-worth="${i.index}">${worthText(i)}</span>${wishButton(`data-wish-item="${i.index}"`)}${button('Pôr à venda', { icon: 'tag', kind: 'gh', data: `data-go="sales/item-${i.index}"` })}</span>`).join('')}
      ${ITEM_TAGS.error ? '' : `${label('Etiquetas', 'tag', 'ink2')}<span class="cv ${lit(null)}"></span>${items.map(i => `<div class="cv ${lit(i)}">${itemTags(i)}</div>`).join('')}`}
      ${label('Mods', 'm_attr', 'ink2')}${cols.map((c, i) => `<div class="cmods ${lit(c)}">${mods(i ? c : worn)}</div>`).join('')}</div></section>
      <p class="m">${equal.length ? `Não mudam: ${LIST.format(equal.map(r => r[1].toLowerCase()))}. ` : ''}Qualidade diferente muda o número: uma peça sem qualidade ainda pode melhorar.</p>${[note, ITEM_TAGS.error].filter(Boolean).map(text => `<p class="wa">${esc(text)}</p>`).join('')}`;
  },
  run(part) {
    const slots = comparedSlots();
    $('#compare-add').onclick = openPaste; $('#compare-first')?.addEventListener('click', openPaste);
    $('#compare-clear')?.addEventListener('click', () => dropItems(() => true, 'Lista limpa'));
    if (slots.length) onSelect('compare-slot', slotOptions(slots), k => { state.compareSlot = k; save(); go('compare'); });
    onTagFilter('compare', measured().map(itemMark));
    $$('[data-drop]').forEach(b => { b.onclick = () => dropItem(+b.dataset.drop); });
    $$('[data-price]').forEach(box => { box.oninput = () => { const index = +box.dataset.price, item = RATED.items.find(i => i.index === index); item.price = state.items[index].price = box.value; markNumber(box); save(); $(`[data-worth="${index}"]`).innerHTML = worthText(inSlot(item, comparedSlot()) || item); }; });
    $$('[data-pricing]').forEach(b => { b.onclick = () => { const index = +b.dataset.pricing; state.pricing = state.items[index].text; go('compare'); setTimeout(() => $(`#price-${index}`)?.focus(), 60); }; });
    $$('[data-price]').forEach(box => { box.onkeydown = e => { if (e.key === 'Enter') box.blur(); }; box.onblur = () => { state.pricing = ''; save(); if (!box.value.trim()) setTimeout(() => { if (ROUTE.id === 'compare' && !$('#page').contains(document.activeElement)) go('compare'); }, 120); }; });
    if (part === 'paste') openPaste(); else if (slots.length && $('#page').clientWidth > 1500 && !$('#side:not(.shut) #tag-editor')) openPaste(true);
  }
};
const slotOptions = slots => slots.map(s => [s, slotName(s), { icon: itemPic(D.gear[s]?.name, D.gear[s]?.base), note: esc(D.gear[s]?.name || 'vazio'), end: String(taggedItems().filter(i => inSlot(i, s)).length) }]);
/* a button until there is a price, so an empty field never fills the table */
const priceField = i => i.price || state.pricing === state.items[i.index]?.text ? amount(`price-${i.index}`, { value: i.price, placeholder: '0', label: `Preço de ${esc(i.title)}`, end: coinPic('exalted'), data: `data-price="${i.index}" aria-invalid="${Number.isNaN(readNumber(i.price))}"` }) : button('Pôr preço', { icon: 'plus', kind: 'gh', data: `data-pricing="${i.index}"` });
const worthText = item => priceOf(item) ? `<span class="m">${sgn(item.delta.CombinedDPS / priceOf(item), 1) || '0'} DPS por ex</span>` : '';
