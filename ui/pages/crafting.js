/* a sequência de cada item craftado: o que cada passo mudou e quanto custou */
const CRAFTING = { items: null, error: '', shown: 10 };
const MORE_CRAFTS = 10;
const craftKey = () => CHOICES?.craftKey ? keyCaps(CHOICES.craftKey) : 'o atalho de craft';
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
  const day = coin.priced && !isSameDay(coin.priced * 1000, at) ? ` <span class="m">preço de ${new Date(coin.priced * 1000).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</span>` : '';
  return `<span class="acts" style="gap:6px">${coinPicOf(coin.name)}<b class="b">${esc(coin.name)}</b>${coin.count > 1 ? `× ${fmt(coin.count)}` : ''} ${coin.divine == null ? tag('warn', 'sem preço', 'wa') : craftMoney(coin.divine * coin.count)}${day}</span>`;
}
function craftStep(t, n) {
  const step = t.steps[n], key = `${t.id}|${step.at}`, { effect } = step;
  const by = effect && [['CombinedDPS', effect.dps], ['TotalEHP', effect.ehp]].filter(([, v]) => Math.abs(v) >= .05).map(([k, v]) => `<span>${STAT_LOOKS[k][2]} ${signed(v, 1, '%')}</span>`).join('');
  const level = effect && (effect.level[0] === effect.level[1] ? `nível exigido ${effect.level[1]}` : `nível exigido ${effect.level.join(' → ')}`);
  const tones = { saiu: 'no', entrou: 'ok' }, lines = stepLines(t.diffs[n]).map(([icon, word, text]) => `<li>${tag(icon, word, tones[word])}<span>${text}</span></li>`).join('');
  const ask = step.options.length ? `<span>Qual moeda você usou?</span>${step.options.map((c, i) => button(esc(c.name), { data: `data-coin="${key}|${i}"` })).join('')}` : '<span>Nenhuma moeda sozinha explica esta mudança.</span>';
  return `<div class="crst"><header><b class="b">Passo ${n + 1}</b><span class="m">${savedAt(step.at)}</span>${effect ? by || '<span class="m">não muda o personagem</span>' : '<span class="m">diferença não medida</span>'}${level ? `<span class="m">${level}</span>` : ''}</header><ul>${lines}</ul>
    <div class="acts">${step.used.length ? step.used.map(c => coinHtml(c, step.at)).join('') : ask}${step.guessed ? tag('spark', 'deduzida pela mudança') : ''}${button(step.used.length ? 'Corrigir' : 'Dizer quais', { icon: 'edit', kind: 'gh', name: `${step.used.length ? 'Corrigir' : 'Dizer quais'} moedas do passo ${n + 1}`, data: `data-coins="${key}" aria-haspopup="dialog"` })}${button('Separar daqui', { icon: 'swap', kind: 'gh', name: `Separar do passo ${n + 1} em diante`, data: `data-split="${key}"` })}</div></div>`;
}
function craftPanel(t) {
  const { name, base } = craftName(t), spent = spentOn(t.steps), missing = missingText(spent);
  return `${panel(`${esc(name)}<span class="m">, ${name === base ? '' : `${esc(base)}, `}${plural(t.steps.length, 'passo')}</span>`, t.steps.map((_, i) => craftStep(t, t.steps.length - 1 - i)).join(''), {
    flush: true, icon: itemPic(name, base), action: `<span class="m">Gasto</span> <b>${spent.priced ? craftMoney(spent.total) : '—'}</b>${missing ? tag('warn', `com ${esc(missing)}`, 'wa') : ''}${button('', { icon: 'trash', kind: 'gh', name: `Apagar a sequência de ${esc(name)}`, data: `data-uncraft="${t.id}"` })}` })}`;
}

function openCoins(track, step) {
  const uses = new Map(step.used.map(c => [c.name, c.count])), n = track.steps.indexOf(step) + 1;
  openSide(`Moedas do passo ${n}`, `<section class="sec" id="coin-editor"><p class="m">O omen não aparece no item: some aqui também. Uma moeda que não estava entre as sugeridas entra com o preço de agora.</p><div id="coin-list"></div><div class="acts" style="margin-top:12px">${button('Somar moeda', { icon: 'plus', data: 'id="coin-add" aria-haspopup="listbox"' })}${button('Guardar', { kind: 'pri', data: 'id="coin-save"' })}</div></section>`);
  const list = $('#coin-list'), paint = () => { list.innerHTML = [...uses].map(([name, count]) => `<div class="li">${coinPicOf(name)}<span class="t2">${esc(name)}</span>${stepper(name, count, `Quantas ${name}`)}</div>`).join('') || '<p class="m">Nenhuma moeda ainda.</p>'; };
  paint(); onSteps(list, (name, count) => { if (count) return uses.set(name, count); uses.delete(name); paint(); $('#coin-add').focus(); });
  const names = [...new Set([...step.options.map(c => c.name), ...[...MARKET.data?.items || []].sort((a, b) => b.volume - a.volume).map(q => q.name)])];
  $('#coin-add').onclick = e => {
    if (!names.length) return complain(MARKET.error || { code: 'no_prices' });
    openMenu(e.currentTarget, names.map(name => [name, name, { icon: coinPicOf(name) }]), { width: 320, pick: name => { uses.set(name, (uses.get(name) || 0) + 1); paint(); }, head: '<p class="m" style="padding:6px 10px">Digite para achar.</p>' });
  };
  $('#coin-save').onclick = () => useCoins(track, step, [...uses]);
  $('#coin-add').focus();
}
async function useCoins(track, step, coins) {
  if (await editCrafts({ use: { id: track.id, at: step.at, coins } })) say({ icon: glyph('check'), text: 'Moedas do passo guardadas', value: 'Desfazer', run: craftBack(track) });
}

PAGES.crafting = {
  title: 'Crafts',
  async need() {
    if (!TAURI) return;
    await Promise.all([needMarket(), CHOICES || needChoices()]);
    try { CRAFTING.items = (await api.craftHistory()).items; CRAFTING.error = ''; } catch (e) { CRAFTING.items = null; CRAFTING.error = errorText(e); }
  },
  top: () => `<span class="m t2">${CRAFTING.items?.length ? 'preço da hora de cada passo, guardado só neste computador' : ''}</span><span class="sp"></span>`,
  html() {
    if (!TAURI) return empty('Abra pelo aplicativo', 'A sequência dos crafts só existe no app instalado.');
    const { items, error, shown } = CRAFTING;
    if (!items) return empty('Não deu para abrir os crafts', `${esc(error)} O app não troca o que está guardado.`);
    if (!items.length) return empty('Nenhum craft ainda', `No jogo, ponha o mouse no item e aperte ${craftKey()}. Use a moeda e aperte de novo: o app mostra o que mudou e soma o custo aqui.`);
    return `<div class="stack" id="crafts">${items.slice(0, shown).map(craftPanel).join('')}${items.length > shown ? `<div class="acts" style="justify-content:center">${button(`Mostrar mais ${fmt(Math.min(MORE_CRAFTS, items.length - shown))}`, { kind: 'gh', data: 'data-more-crafts' })}</div>` : ''}</div>`;
  },
  run() {
    $('#crafts')?.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const { coin, coins, split, uncraft } = b.dataset, [id, at, option] = (coin || coins || split || uncraft || '').split('|').map(Number);
      if ('moreCrafts' in b.dataset) { CRAFTING.shown += MORE_CRAFTS; return route(); }
      const track = CRAFTING.items.find(t => t.id === id), step = track?.steps.find(s => s.at === at), { name } = track ? craftName(track) : {};
      if (coins) openCoins(track, step);
      else if (coin) useCoins(track, step, [[step.options[option].name, 1]]);
      else if (split && await editCrafts({ split: { id, at } })) say({ icon: glyph('swap'), text: `${name} virou dois itens`, value: 'Desfazer', run: craftBack(track, at) });
      else if (uncraft && await editCrafts({ drop: id })) say({ icon: glyph('trash'), text: `Sequência de ${name} apagada`, value: 'Desfazer', run: craftBack(track) });
    });
  }
};
/* quem volta do jogo vê os passos novos; o painel aberto fica como está */
addEventListener('focus', () => { if (ROUTE.id === 'crafting' && $('#side').classList.contains('shut')) route(); });
