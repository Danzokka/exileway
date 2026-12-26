const COMPARED = () => [['CombinedDPS', 'DPS', 'k_dps', 'ac'], ...LAB_ROWS().filter(([k]) => k !== 'SpiritUnreserved')];
const RARITIES = { RARE: 'Rare', UNIQUE: 'Unique', MAGIC: 'Magic', NORMAL: 'Normal' };

function openItem(item) {
  const rarity = RARITIES[item.rarity] || 'Rare', by = k => signed(Math.round(item.delta[k])), lack = lackTags(item.missing);
  openSide(slotName(item.slot), itemSheet({ name: item.title, base: item.base, rarity, detail: item.detail, quality: item.detail.quality, ilvl: item.detail.level }, {
    extra: `${item.skipped ? `<p class="wa">${tr('compare.ignored_why', { ignored: ignoredText(item), mods: esc(LIST.format(item.skipped)) })}</p>` : ''}<div class="vals"><span style="--k:var(--ac)">${glyph('k_dps')}DPS <b>${by('CombinedDPS')}</b></span><span style="--k:var(--plain)">${glyph('k_ehp')}${tr('common.ehp')} <b>${by('TotalEHP')}</b></span>${lack ? `${lack}<span class="m">${tr('compare.needs_requirement')}</span>` : ''}</div>`,
    actions: `${button(tr('compare.test'), { icon: 'swap', data: 'data-try' })}${wishButton()}${button(tr('compare.drop_item'), { icon: 'trash', kind: 'gh', data: 'data-drop' })}` }));
  $('#side [data-try]').onclick = () => { startLab({ slot: item.slot, item: item.text }); };
  $('#side [data-wish]').onclick = () => saveWish(itemWish(item, 'queue'));
  $('#side [data-drop]').onclick = () => dropItem(item);
}
function openPaste(quiet) {
  openSide(tr('common.measure_item'), `<section class="sec" style="border:0"><div class="field">${area('paste', { placeholder: tr('compare.paste_hint'), label: tr('compare.item_text') })}<span class="no" id="paste-note" role="alert"></span></div><div class="acts">${button(tr('compare.measure'), { kind: 'pri', data: 'id="paste-go" disabled' })}<span class="m">${keyCaps('Ctrl+Enter')}</span></div>${CHOICES?.captureKey ? `<p class="m" style="margin-top:16px">${tr('compare.faster', { keys: keyCaps(CHOICES.captureKey) })}</p>` : ''}</section>`);
  const field = $('#paste'), b = $('#paste-go'), note = text => { field.setAttribute('aria-invalid', !!text); $('#paste-note').textContent = text; };
  onArea('paste', text => { note(''); b.disabled = !text.trim(); }); if (quiet !== true) field.focus();
  field.onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); b.click(); } };
  b.onclick = async () => {
    b.disabled = true; b.innerHTML = `${busyMark}<span>${tr('shell.measuring')}</span>`;
    const { item, good, bad } = await addItems(field.value), failure = good ? '' : RATED.error || (!item || item.error ? errorText(item?.error || { code: 'not_an_item' }) : '');
    b.disabled = false; b.innerHTML = `<span>${tr('compare.measure')}</span>`;
    if (failure) { if (!field.isConnected) return complain(failure); note(failure); return field.focus(); }
    if (item.slot) state.compareSlot = item.slot;
    save(); if (bad) complain(`${tr('compare.measured', { n: good })} ${tr('compare.were_not_items', { n: bad })}`); else announce(item);
    if (field.isConnected) closeSide();
    if (['compare', 'upgrades'].includes(ROUTE.id)) route(); else say({ icon: itemPic(item.title, item.base), text: tr('app.measured', { name: item.title }), value: tr('nav.compare'), run: () => go('compare') });
  };
}
/* a ring is measured in place of each one the character wears */
const inSlot = (item, slot) => { if (item.slot === slot) return item; const other = item.others?.find(o => o.slot === slot); return other && { ...item, ...other, others: undefined }; };
const measured = () => RATED.items.filter(i => !i.error);
const taggedItems = () => byTag('compare', measured(), itemMark);
const comparedSlots = () => [...new Set(taggedItems().flatMap(i => [i.slot, ...(i.others || []).map(o => o.slot)]))];
const comparedSlot = () => { const slots = comparedSlots(); return slots.includes(state.compareSlot) ? state.compareSlot : slots[0]; };

PAGES.compare = {
  need: () => Promise.all([rateItems().then(needItemTags), CHOICES || needChoices()]),
  top() {
    const slots = comparedSlots();
    return `${slots.length ? select('compare-slot', slotOptions(slots), comparedSlot(), { label: tr('compare.slot') }) : ''}${tagFilter('compare', measured().map(itemMark))}<span class="sp"></span>${state.items.length ? button(tr('compare.clear'), { icon: 'trash', kind: 'gh', data: 'id="compare-clear"' }) : ''}${button(tr('common.measure_item'), { icon: 'paste', data: 'id="compare-add"' })}`;
  },
  html() {
    const slot = comparedSlot(), broken = RATED.items.filter(i => i.error).length, note = RATED.error || (broken ? tr('compare.broken', { n: broken }) : '');
    if (!slot) return empty(tr('compare.nothing'), `${CHOICES?.captureKey ? tr('compare.copy_with', { keys: keyCaps(CHOICES.captureKey) }) : tr('compare.copy')}${note ? `<br><span class="no">${esc(note)}</span>` : ''}`, button(tr('common.measure_item'), { icon: 'paste', kind: 'pri', data: 'id="compare-first"' }));
    const all = measured().map(i => inSlot(i, slot)).filter(Boolean).sort((a, b) => b.score - a.score), items = byTag('compare', all, itemMark), worn = D.gear[slot], now = items[0].now, cols = [null, ...items];
    const value = (c, k) => now[k] + (c ? c.delta[k] : 0), useful = (c, k) => k.endsWith('Resist') ? Math.min(RESIST_CAP, value(c, k)) : value(c, k), same = ([k]) => items.every(i => Math.abs(i.delta[k]) < .5), equal = COMPARED().filter(same);
    // o inglês guarda a maiúscula, para não sair "effective hp"
    const unchanged = equal.map(r => language === 'pt' ? r[1].toLowerCase() : r[1]);
    const best = all.find(i => i.score > 0), lit = c => (c || null) === (best || null) ? 'wn' : '';
    const cell = (c, k) => { const v = value(c, k), resist = k.endsWith('Resist'), top = cols.every(o => useful(o, k) <= useful(c, k) + .5), by = c ? Math.round(c.delta[k]) : 0; return `<span class="cv ${lit(c)}"><b class="${resist && v < RESIST_CAP ? 'no' : top ? '' : 'nb'}">${fmt(v)}${resist ? '%' : ''}</b> ${by ? resist && v > RESIST_CAP && now[k] >= RESIST_CAP ? `<span class="d">${tr('compare.above_cap')}</span>` : signed(by) : ''}</span>`; };
    const mods = item => { const d = item ? detailOf(item) : null; return d ? [...d.implicits.map(line => modRow({ line }, 'implicit')), ...d.mods.map(m => modRow(m))].join('') || `<p class="m">${tr('compare.no_mods')}</p>` : `<p class="m">${tr('compare.nothing_worn')}</p>`; };
    const extras = item => { const d = item && detailOf(item), quality = +(item?.detail?.quality ?? item?.quality) || 0; return d ? `<span class="acts" style="gap:4px">${tag('', quality ? `+${quality}%` : tr('compare.no_quality'), quality ? '' : 'wa')}${d.runes.map(r => `<span data-tip="${esc(tip(r.name, ...r.lines))}"><span class="gm s">${picture(artOf('items', r.name)) || glyph('m_dot')}</span></span>`).join('')}${d.sockets > d.runes.length ? tag('', tr('compare.empty_sockets', { n: d.sockets - d.runes.length }), 'wa') : ''}</span>` : ''; };
    const label = (l, icon, c) => `<span class="rl">${tinted(icon, c)}${l}</span>`;
    const score = i => { const dps = gainOf(i), ehp = pct(i.now.TotalEHP + i.delta.TotalEHP, i.now.TotalEHP), part = (v, l) => `<span><b class="${v > .05 ? 'ok' : v < -.05 ? 'no' : 'm'}">${Math.abs(v) < .05 ? tr('compare.same') : `${sgn(v, 1)}%`}</b> <small>${l}</small></span>`; return part(dps, 'DPS') + part(ehp, tr('compare.score_ehp')); };
    return `<section class="pan"><div class="cmp" style="--n:${cols.length}"><span class="hd0"></span><div class="cmh hd0 ${lit(null)}">${itemPic(worn?.name, worn?.base)}<b class="t2 b ${esc(worn?.rarity || '')}">${esc(worn?.name || tr('compare.empty'))}</b><span></span><span class="m">${tr('compare.worn', { slot: esc(slotName(slot).toLowerCase()) })}</span>${best ? '' : `<div class="tags">${tag('check', tr('compare.still_best'), 'ok')}</div>`}</div>
      ${items.map(i => `<div class="cmh hd0 ${lit(i)}">${itemPic(i.title, i.base)}<b class="t2 b ${RARITIES[i.rarity] || ''}">${esc(i.title)}</b>${button('', { icon: 'x', kind: 'gh', name: tr('compare.drop', { name: esc(i.title) }), data: `data-drop="${i.id}"` })}<span class="t2 m">${esc(i.base)}</span><div class="score">${score(i)}</div><div class="tags">${i === best ? tag('check', tr('compare.best'), 'ok') : ''}${lackTags(i.missing)}${i.skipped ? `<span data-tip="${esc(tip(tr('compare.pob_unread'), ...i.skipped))}">${tag('warn', ignoredText(i), 'wa')}</span>` : ''}</div></div>`).join('')}
      ${COMPARED().filter(r => !same(r)).map(([k, l, icon, c]) => label(l, icon, c) + cols.map(o => cell(o, k)).join('')).join('')}
      ${label(tr('compare.quality_runes'), 'm_dot', 'rare')}${cols.map((c, i) => `<span class="${lit(c)}">${extras(i ? c : worn)}</span>`).join('')}
      ${label(tr('common.price'), 'm_rar', 'gold')}<span class="cv m ${lit(null)}">${tr('compare.yours')}</span>${items.map(i => `<span class="cv ${lit(i)}">${priceField(i)}<span data-worth="${i.id}">${worthText(i)}</span>${wishButton(`data-wish-item="${i.id}"`)}${button(tr('compare.sell'), { icon: 'tag', kind: 'gh', data: `data-go="sales/item-${i.id}"` })}</span>`).join('')}
      ${ITEM_TAGS.error ? '' : `${label(tr('compare.tags'), 'tag', 'ink2')}<span class="cv ${lit(null)}"></span>${items.map(i => `<div class="cv ${lit(i)}">${itemTags(i)}</div>`).join('')}`}
      ${label(tr('compare.mods'), 'm_attr', 'ink2')}${cols.map((c, i) => `<div class="cmods ${lit(c)}">${mods(i ? c : worn)}</div>`).join('')}</div></section>
      <p class="m">${equal.length ? `${tr('compare.unchanged', { stats: LIST.format(unchanged) })} ` : ''}${tr('compare.quality_note')}</p>${[note, ITEM_TAGS.error].filter(Boolean).map(text => `<p class="wa">${esc(text)}</p>`).join('')}`;
  },
  run(part) {
    const slots = comparedSlots();
    $('#compare-add').onclick = openPaste; $('#compare-first')?.addEventListener('click', openPaste);
    $('#compare-clear')?.addEventListener('click', () => dropItems(() => true, tr('compare.cleared')));
    if (slots.length) onSelect('compare-slot', slotOptions(slots), k => { state.compareSlot = k; save(); go('compare'); });
    onTagFilter('compare', measured().map(itemMark));
    $$('[data-drop]').forEach(b => { b.onclick = async () => {
      const at = $$('[data-drop]').indexOf(b), item = ratedItem(b.dataset.drop); if (!item) return;
      await dropItem(item);
      if (document.activeElement === document.body) ($$('#page [data-drop]')[at] || $$('#page [data-drop]').at(-1) || $('#compare-add'))?.focus({ preventScroll: true });
    }; });
    $$('[data-price]').forEach(box => { box.oninput = () => { const item = ratedItem(box.dataset.price), mine = listedItem(item); if (!mine) return; item.price = mine.price = box.value; markNumber(box); save(); $(`[data-worth="${item.id}"]`).innerHTML = worthText(inSlot(item, comparedSlot()) || item); }; });
    $$('[data-pricing]').forEach(b => { b.onclick = () => { const id = b.dataset.pricing; state.pricing = ratedItem(id)?.text; go('compare'); setTimeout(() => $(`#price-${id}`)?.focus(), 60); }; });
    $$('[data-price]').forEach(box => { box.onkeydown = e => { if (e.key === 'Enter') box.blur(); }; box.onblur = () => { state.pricing = ''; save(); if (!box.value.trim()) setTimeout(() => { if (ROUTE.id === 'compare' && !$('#page').contains(document.activeElement)) go('compare'); }, 120); }; });
    if (part === 'paste') openPaste(); else if (slots.length && $('#page').clientWidth > 1500 && !$('#side:not(.shut) #tag-editor')) openPaste(true);
  }
};
const slotOptions = slots => slots.map(s => [s, slotName(s), { icon: itemPic(D.gear[s]?.name, D.gear[s]?.base), note: esc(D.gear[s]?.name || tr('compare.empty_slot')), end: String(taggedItems().filter(i => inSlot(i, s)).length) }]);
/* a button until there is a price, so an empty field never fills the table */
const priceField = i => i.price || state.pricing === i.text ? amount(`price-${i.id}`, { value: i.price, placeholder: '0', label: tr('compare.price_of', { name: esc(i.title) }), end: coinPic('exalted'), data: `data-price="${i.id}" aria-invalid="${Number.isNaN(readNumber(i.price))}"` }) : button(tr('compare.add_price'), { icon: 'plus', kind: 'gh', data: `data-pricing="${i.id}"` });
const worthText = item => priceOf(item) ? `<span class="m">${tr('compare.per_ex', { amount: sgn(item.delta.CombinedDPS / priceOf(item), 1) || '0' })}</span>` : '';
