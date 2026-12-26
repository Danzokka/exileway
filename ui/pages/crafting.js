/* a sequência de cada item craftado: o que cada passo mudou e quanto custou */
const CRAFTING = { items: null, error: '', shown: 10 };
const MORE_CRAFTS = 10;
const craftKey = () => CHOICES?.craftKey ? keyCaps(CHOICES.craftKey) : tr('crafting.the_key');
const craftName = t => (t.steps.at(-1)?.after || t.start).item;
const craftMoney = divine => MARKET.data ? priceHtml(divine) : `<span class="prc">${exact(divine)} div</span>`;
const coinPicOf = name => quotePic(MARKET.byName?.get(name));
const isSameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
async function editCrafts(change) {
  try { await api.craftHistory(change); } catch (e) { complain(e); return false; }
  if (ROUTE.id === 'crafting') await route();
  return true;
}
/* o que volta com o Desfazer; `diffs` é só da tela */
const craftBack = ({ diffs, ...track }, from = null) => () => editCrafts({ restore: { track, from } });

function coinHtml(coin, at) {
  const day = coin.priced && !isSameDay(coin.priced * 1000, at) ? ` <span class="m">${tr('crafting.price_of', { date: new Date(coin.priced * 1000).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit' }) })}</span>` : '';
  return `<span class="acts" style="gap:6px">${coinPicOf(coin.name)}<b class="b">${esc(coin.name)}</b>${coin.count > 1 ? `× ${fmt(coin.count)}` : ''} ${coin.divine == null ? tag('warn', tr('common.no_price'), 'wa') : craftMoney(coin.divine * coin.count)}${day}</span>`;
}
function craftStep(t, n) {
  const step = t.steps[n], key = `${t.id}|${step.at}`, { effect } = step;
  const by = effect && [['CombinedDPS', effect.dps], ['TotalEHP', effect.ehp]].filter(([, v]) => Math.abs(v) >= .05).map(([k, v]) => `<span>${STAT_LOOKS()[k][2]} ${signed(v, 1, '%')}</span>`).join('');
  const level = effect && tr('crafting.required_level', { level: effect.level[0] === effect.level[1] ? `${effect.level[1]}` : effect.level.join(' → ') });
  const tones = { gone: 'no', came: 'ok' }, lines = stepLines(t.diffs[n]).map(([icon, word, text, what]) => `<li>${tag(icon, word, tones[what])}<span>${text}</span></li>`).join('');
  const ask = step.options.length ? `<span>${tr('crafting.which_coin')}</span>${step.options.map((c, i) => button(esc(c.name), { data: `data-coin="${key}|${i}"` })).join('')}` : `<span>${tr('crafting.no_single')}</span>`;
  return `<div class="crst"><header><b class="b">${tr('crafting.step', { step: n + 1 })}</b><span class="m">${savedAt(step.at)}</span>${effect ? by || `<span class="m">${tr('crafting.no_change')}</span>` : `<span class="m">${tr('crafting.not_measured')}</span>`}${level ? `<span class="m">${level}</span>` : ''}</header><ul>${lines}</ul>
    <div class="acts">${step.used.length ? step.used.map(c => coinHtml(c, step.at)).join('') : ask}${step.guessed ? tag('spark', tr('crafting.guessed')) : ''}${button(tr(step.used.length ? 'crafting.fix' : 'crafting.tell'), { icon: 'edit', kind: 'gh', name: tr(step.used.length ? 'crafting.fix_of' : 'crafting.tell_of', { step: n + 1 }), data: `data-coins="${key}" aria-haspopup="dialog"` })}${button(tr('crafting.split'), { icon: 'swap', kind: 'gh', name: tr('crafting.split_of', { step: n + 1 }), data: `data-split="${key}"` })}</div></div>`;
}
function craftPanel(t) {
  const { name, base } = craftName(t), spent = spentOn(t.steps), missing = missingText(spent);
  return `${panel(`${esc(name)}<span class="m">, ${name === base ? '' : `${esc(base)}, `}${tr('crafting.steps', { n: t.steps.length })}</span>`, t.steps.map((_, i) => craftStep(t, t.steps.length - 1 - i)).join(''), {
    flush: true, icon: itemPic(name, base), action: `<span class="m">${tr('crafting.spent')}</span> <b>${spent.priced ? craftMoney(spent.total) : '—'}</b>${missing ? tag('warn', tr('crafting.with_missing', { missing: esc(missing) }), 'wa') : ''}${button('', { icon: 'trash', kind: 'gh', name: tr('crafting.erase', { name: esc(name) }), data: `data-uncraft="${t.id}"` })}` })}`;
}

function openCoins(track, step) {
  const uses = new Map(step.used.map(c => [c.name, c.count])), n = track.steps.indexOf(step) + 1;
  openSide(tr('crafting.coins_of', { step: n }), `<section class="sec" id="coin-editor"><p class="m">${tr('crafting.coins_note')}</p><div id="coin-list"></div><div class="acts" style="margin-top:12px">${button(tr('crafting.add_coin'), { icon: 'plus', data: 'id="coin-add" aria-haspopup="listbox"' })}${button(tr('crafting.save'), { kind: 'pri', data: 'id="coin-save"' })}</div></section>`);
  const list = $('#coin-list'), paint = () => { list.innerHTML = [...uses].map(([name, count]) => `<div class="li">${coinPicOf(name)}<span class="t2">${esc(name)}</span>${stepper(name, count, tr('crafting.how_many', { name }))}</div>`).join('') || `<p class="m">${tr('crafting.no_coins')}</p>`; };
  paint(); onSteps(list, (name, count) => { if (count) return uses.set(name, count); uses.delete(name); paint(); $('#coin-add').focus(); });
  const names = [...new Set([...step.options.map(c => c.name), ...[...MARKET.data?.items || []].sort((a, b) => b.volume - a.volume).map(q => q.name)])];
  $('#coin-add').onclick = e => {
    if (!names.length) return complain(MARKET.error || { code: 'no_prices' });
    openMenu(e.currentTarget, names.map(name => [name, name, { icon: coinPicOf(name) }]), { width: 320, pick: name => { uses.set(name, (uses.get(name) || 0) + 1); paint(); }, head: `<p class="m" style="padding:6px 10px">${tr('crafting.type')}</p>` });
  };
  $('#coin-save').onclick = () => useCoins(track, step, [...uses]);
  $('#coin-add').focus();
}
async function useCoins(track, step, coins) {
  if (await editCrafts({ use: { id: track.id, at: step.at, coins } })) say({ icon: glyph('check'), text: tr('crafting.coins_saved'), value: tr('common.undo'), run: craftBack(track) });
}

PAGES.crafting = {
  async need() {
    if (!TAURI) return;
    await Promise.all([needMarket(), CHOICES || needChoices()]);
    try { CRAFTING.items = (await api.craftHistory()).items; CRAFTING.error = ''; } catch (e) { CRAFTING.items = null; CRAFTING.error = errorText(e); }
  },
  top: () => `<span class="m t2">${CRAFTING.items?.length ? tr('crafting.prices_note') : ''}</span><span class="sp"></span>`,
  html() {
    if (!TAURI) return empty(tr('common.open_app'), tr('crafting.only_app'));
    const { items, error, shown } = CRAFTING;
    if (!items) return empty(tr('crafting.cannot_open'), `${esc(error)} ${tr('crafting.kept_safe')}`);
    if (!items.length) return empty(tr('crafting.empty'), tr('crafting.empty_note', { key: craftKey() }));
    return `<div class="stack" id="crafts">${items.slice(0, shown).map(craftPanel).join('')}${items.length > shown ? `<div class="acts" style="justify-content:center">${button(tr('common.show_more', { count: Math.min(MORE_CRAFTS, items.length - shown) }), { kind: 'gh', data: 'data-more-crafts' })}</div>` : ''}</div>`;
  },
  run() {
    $('#crafts')?.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const { coin, coins, split, uncraft } = b.dataset, [id, at, option] = (coin || coins || split || uncraft || '').split('|').map(Number);
      if ('moreCrafts' in b.dataset) { CRAFTING.shown += MORE_CRAFTS; return route(); }
      const track = CRAFTING.items.find(t => t.id === id), step = track?.steps.find(s => s.at === at), { name } = track ? craftName(track) : {};
      if (coins) openCoins(track, step);
      else if (coin) useCoins(track, step, [[step.options[option].name, 1]]);
      else if (split && await editCrafts({ split: { id, at } })) say({ icon: glyph('swap'), text: tr('crafting.was_split', { name }), value: tr('common.undo'), run: craftBack(track, at) });
      else if (uncraft && await editCrafts({ drop: id })) say({ icon: glyph('trash'), text: tr('crafting.erased', { name }), value: tr('common.undo'), run: craftBack(track) });
    });
  }
};
/* quem volta do jogo vê os passos novos; o painel aberto fica como está */
addEventListener('focus', () => { if (ROUTE.id === 'crafting' && $('#side').classList.contains('shut')) route(); });
