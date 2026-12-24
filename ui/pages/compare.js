const COMPARED = [['DPS', 'CombinedDPS'], ['Vida efetiva', 'TotalEHP'], ['Vida', 'Life'], ['Escudo', 'EnergyShield'], ...ELEMENTS.map(([k, l]) => [l, `${k}Resist`])];
const RARITIES = { RARE: 'Rare', UNIQUE: 'Unique', MAGIC: 'Magic', NORMAL: 'Normal' };
const missingText = item => ATTR.filter(([k]) => item.missing[k] > 0).map(([k]) => `${fmt(item.missing[k])} de ${ATTRIBUTE_NAMES[k]}`);

function openItem(item) {
  const short = missingText(item), rarity = RARITIES[item.rarity] || 'Rare', by = k => signed(Math.round(item.delta[k]));
  openSide(slotName(item.slot), itemSheet({ name: item.title, base: item.base, rarity, detail: item.detail, quality: item.detail.quality, ilvl: item.detail.level }, {
    extra: `<div class="vals"><span style="--k:var(--ac)">${glyph('k_dps')}DPS <b>${by('CombinedDPS')}</b></span><span style="--k:var(--plain)">${glyph('k_ehp')}Vida efetiva <b>${by('TotalEHP')}</b></span></div>${short.length ? `<div class="vals wa">Falta ${LIST.format(short)} para equipar.</div>` : ''}`,
    actions: `${button('Testar no E se', { icon: 'refresh', data: 'data-try' })}${button('Tirar da lista', { icon: 'trash', kind: 'gh', data: 'data-drop' })}` }));
  $('#side [data-try]').onclick = () => { state.lab = { ...freshLab(), slot: item.slot, item: state.items[item.index].text }; forgetLab(); save(); paintCards(); go('lab'); };
  $('#side [data-drop]').onclick = () => dropItem(item.index);
}
function openPaste() {
  openSide('Medir um item', `<section class="sec" style="border:0"><div class="field">${area('paste', { placeholder: 'Cole o texto do item copiado no jogo ou no trade', label: 'Texto do item' })}<span class="no" id="paste-note" role="alert"></span></div><div class="acts">${button('Medir', { kind: 'pri', data: 'id="paste-go" disabled' })}</div>${CHOICES?.captureKey ? `<p class="m" style="margin-top:12px">No jogo, deixe o mouse no item e aperte ${esc(keyLabel(CHOICES.captureKey))}.</p>` : ''}</section>`);
  const field = $('#paste'), b = $('#paste-go'), note = text => { field.setAttribute('aria-invalid', !!text); $('#paste-note').textContent = text; };
  onArea('paste', text => { note(''); b.disabled = !text.trim(); }); field.focus();
  b.onclick = async () => {
    b.disabled = true; b.innerHTML = `${busyMark}<span>Medindo</span>`;
    const item = await addItems(field.value), failure = RATED.error || (!item || item.error ? errorText(item?.error || { code: 'not_an_item' }) : '');
    b.disabled = false; b.innerHTML = '<span>Medir</span>';
    if (failure) { if (!field.isConnected) return complain(failure); note(failure); return field.focus(); }
    if (item.slot) state.compareSlot = item.slot;
    save(); announce(item);
    if (field.isConnected) closeSide();
    if (ROUTE.id === 'compare') go('compare');
  };
}
const comparedSlots = () => [...new Set(RATED.items.filter(i => !i.error).map(i => i.slot))];

PAGES.compare = {
  title: 'Comparar', need: () => Promise.all([rateItems(), CHOICES || needChoices()]),
  top() {
    const slots = comparedSlots(), slot = slots.includes(state.compareSlot) ? state.compareSlot : slots[0];
    return `${slots.length ? select('compare-slot', slots.map(s => [s, slotName(s)]), slot, { label: 'Espaço' }) : ''}<span class="sp"></span>${state.items.length ? button('Limpar lista', { kind: 'gh', data: 'id="compare-clear"' }) : ''}${button('Medir um item', { icon: 'plus', data: 'id="compare-add"' })}`;
  },
  html() {
    const slots = comparedSlots(), slot = slots.includes(state.compareSlot) ? state.compareSlot : slots[0];
    const broken = RATED.items.filter(i => i.error).length, note = RATED.error || (broken ? `${plural(broken, 'texto não é um item', 'textos não são itens')} que o Path of Building conhece.` : '');
    if (!slot) return empty('Nenhum item para comparar', `Copie um item no jogo${CHOICES?.captureKey ? ` com ${esc(keyLabel(CHOICES.captureKey))}` : ''} ou cole o texto dele. O app mede cada um no seu personagem.${note ? `<br><span class="no">${esc(note)}</span>` : ''}`, button('Medir um item', { icon: 'plus', kind: 'pri', data: 'id="compare-first"' }));
    const items = RATED.items.filter(i => !i.error && i.slot === slot).slice(0, 5), worn = D.gear[slot], now = items[0].now, cols = [null, ...items], value = (c, k) => now[k] + (c ? c.delta[k] : 0);
    const cell = (c, k) => { const v = value(c, k), best = cols.every(o => value(o, k) <= v + .5), by = c ? Math.round(c.delta[k]) : 0; return `<span class="cv"><b class="${best ? '' : 'nb'}">${fmt(v)}${k.endsWith('Resist') ? '%' : ''}</b> ${by ? k === 'CombinedDPS' ? signed(gainOf(c), 1, '%') : signed(by) : ''}</span>`; };
    const mods = item => { const d = item ? detailOf(item) : null; return d ? [...d.runes.map(runeRow), ...d.implicits.map(line => modRow({ line }, 'implicit')), ...d.mods.map(m => modRow(m))].join('') || '<p class="d">Sem mods.</p>' : '<p class="d">Nada equipado.</p>'; };
    return `<section class="pan"><div class="cmp" style="--n:${cols.length}"><span class="hd0"></span><div class="cmh hd0">${itemPic(worn?.name, worn?.base)}<b class="t2 ${esc(worn?.rarity || '')}">${esc(worn?.name || 'Vazio')}</b><span></span><span class="m">no personagem</span></div>${items.map(i => `<div class="cmh hd0">${itemPic(i.title, i.base)}<b class="t2 ${RARITIES[i.rarity] || ''}">${esc(i.title)}</b>${button('', { icon: 'x', kind: 'gh', name: `Tirar ${esc(i.title)}`, data: `data-drop="${i.index}"` })}<span class="t2 ${missingText(i).length ? 'wa' : 'm'}">${missingText(i).length ? `falta ${LIST.format(missingText(i))}` : 'dá para equipar'}</span></div>`).join('')}
      ${COMPARED.map(([l, k]) => `<span class="m">${l}</span>${cols.map(c => cell(c, k)).join('')}`).join('')}
      <span class="m">Preço em ex</span><span class="cv d">é a sua</span>${items.map(i => `<span class="cv"><input class="inp" inputmode="decimal" placeholder="anote" aria-invalid="${Number.isNaN(readNumber(i.price))}" aria-label="Preço de ${esc(i.title)}" data-price="${i.index}" value="${esc(i.price)}"></span>`).join('')}
      <span class="m">DPS por ex</span><span class="cv"></span>${items.map(i => `<span class="cv" data-worth="${i.index}">${worthText(i)}</span>`).join('')}
      <span class="m">Mods</span>${cols.map((c, i) => `<div class="cmods">${mods(i ? c : worn)}</div>`).join('')}</div></section>${note ? `<p class="wa">${esc(note)}</p>` : ''}`;
  },
  run(part) {
    const slots = comparedSlots();
    $('#compare-add').onclick = openPaste; $('#compare-first')?.addEventListener('click', openPaste);
    $('#compare-clear')?.addEventListener('click', () => dropItems(() => true, 'Lista limpa'));
    if (slots.length) onSelect('compare-slot', slots.map(s => [s, slotName(s)]), k => { state.compareSlot = k; save(); go('compare'); });
    $$('[data-drop]').forEach(b => { b.onclick = () => dropItem(+b.dataset.drop); });
    $$('[data-price]').forEach(box => { box.oninput = () => { const index = +box.dataset.price, item = RATED.items.find(i => i.index === index); item.price = state.items[index].price = box.value; markNumber(box); save(); $(`[data-worth="${index}"]`).innerHTML = worthText(item); }; });
    if (part === 'paste') openPaste();
  }
};
const worthText = item => priceOf(item) ? `<b>${sgn(item.delta.CombinedDPS / priceOf(item), 1) || '0'}</b>` : '';
