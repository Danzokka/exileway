/* one tab of the stash read from a picture, checked by the person before it counts */
const TAB = { rows: null, picture: '', width: 1, height: 1, skipped: [], renew: true };
const SAME_TAB = .4;

function openTab({ picture, width, height, squares }) {
  closeTab();
  const bytes = Uint8Array.from(atob(picture.split(',')[1]), c => c.charCodeAt(0));
  const rows = squares.filter(s => s.names.length).map((s, id) => ({ ...s, id, doubt: !s.sure }));
  Object.assign(TAB, { rows, skipped: squares.filter(s => !s.names.length), picture: URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })), width, height });
  TAB.renew = !!sameTab().same; closeSide(); go('stash'); $('#page').scrollTop = 0;
}
function closeTab() { if (TAB.picture) URL.revokeObjectURL(TAB.picture); Object.assign(TAB, { rows: null, picture: '', skipped: [] }); }

const readNow = () => TAB.rows.reduce((all, r) => r.name && r.count ? { ...all, [r.name]: (all[r.name] || 0) + r.count } : all, {});
/* the earlier reading that shares most items with this one */
function sameTab() {
  const now = Object.keys(readNow()), shared = t => now.filter(name => name in t).length;
  const best = state.tabs.map((t, i) => [i, shared(t), shared(t) / Math.max(now.length, Object.keys(t).length, 1)]).sort((a, b) => b[2] - a[2])[0];
  return { index: best?.[1] ? best[0] : -1, same: best?.[2] >= SAME_TAB };
}
/* what each pile becomes: the same tab replaces its own part, and the other tabs keep theirs */
function tabChanges() {
  const now = readNow(), { index } = sameTab(), at = TAB.renew ? index : -1, old = state.tabs[at] || {}, next = {};
  const others = name => state.tabs.some((t, i) => i !== at && name in t);
  Object.entries(now).forEach(([name, n]) => { next[name] = others(name) ? Math.max(0, pileOf(name) - (old[name] || 0)) + n : n; });
  const unnamed = TAB.rows.filter(r => !r.name).flatMap(r => r.names), gone = Object.keys(old).filter(name => !(name in now) && !unnamed.includes(name) && pileOf(name));
  gone.forEach(name => { next[name] = others(name) ? Math.max(0, pileOf(name) - old[name]) : 0; });
  return { at, now, next, gone, unnamed };
}
function saveTab() {
  const { at, now, next, unnamed } = tabChanges(), was = { stash: { ...state.stash }, tabs: [...state.tabs], stashAt: state.stashAt }, kept = keepCount(now, state.tabs[at], unnamed);
  Object.entries(next).forEach(([name, n]) => putPile(name, n));
  if (at < 0) state.tabs.push(now); else state.tabs[at] = now;
  save(); closeTab(); route();
  say({ icon: glyph('check'), text: `${plural(Object.keys(now).length, 'item guardado', 'itens guardados')} no stash`, value: 'Desfazer', run: () => { Object.assign(state, was); save(); kept.then(count => count && editLedger(dropCount(count))); if (ROUTE.id === 'stash') route(); } });
}

async function readPicture(file) {
  if (!file) return;
  say({ icon: busyMark, text: 'Lendo a imagem' }, { keep: true, log: false });
  try { openTab(await api.readStash(new Uint8Array(await file.arrayBuffer()))); say({ icon: glyph('check'), text: `${plural(TAB.rows.length, 'item lido', 'itens lidos')}, falta conferir` }); } catch (e) { complain(e); }
}
document.addEventListener('paste', e => {
  const file = [...e.clipboardData?.files || []].find(f => f.type.startsWith('image/'));
  if (file && ROUTE.id === 'stash') { e.preventDefault(); readPicture(file); }
});

const openTabHelp = () => {
  const paint = () => {
    const key = CHOICES?.tabKey;
    openSide('Ler uma aba por imagem', `<section class="sec"><p>O app reconhece os itens pelo desenho e lê as quantidades. Tudo acontece nesta máquina: a imagem não é enviada nem salva.</p></section>
      <section class="sec"><h3>Dentro do jogo</h3>${key ? `<ol class="how2"><li>Abra a aba do stash e tire o mouse de cima dela.</li><li>Aperte ${keyCaps(key)}. É uma imagem por aperto, só da janela do jogo.</li><li>Confira aqui e guarde.</li></ol>${button('Trocar o atalho', { icon: 'keys', kind: 'gh', data: 'data-go="settings"' })}` : `<p>Um atalho tira uma imagem da janela do jogo. Nada é clicado nem digitado no jogo.</p>${button('Ligar com Alt+S', { icon: 'check', kind: 'pri', data: 'id="tab-on"' })}`}</section>
      <section class="sec"><h3>Com um print</h3><p>Cole aqui com ${keyCaps('Ctrl+V')} ou escolha o arquivo.</p>${button('Escolher imagem', { icon: 'import', data: 'id="tab-file"' })}<input type="file" id="tab-input" accept="image/png,image/jpeg,image/webp" hidden></section>
      <section class="sec"><p class="m">Funciona com moeda, essência, runa, gema bruta e o que mais tiver preço no poe.ninja. Equipamento fica de fora.</p></section>`);
    $('#tab-on')?.addEventListener('click', async () => { try { await api.choose({ ...CHOICES.settings, tabKey: FIRST_KEYS.tabKey }); await needChoices(); paint(); } catch (e) { complain(e); } });
    $('#tab-file').onclick = () => $('#tab-input').click();
    $('#tab-input').onchange = e => readPicture(e.target.files[0]);
  };
  paint();
};

const boxAt = s => `left:${s.x / TAB.width * 100}%;top:${s.y / TAB.height * 100}%;width:${s.side / TAB.width * 100}%;height:${s.side / TAB.height * 100}%`;
const CROP = 38;
const cropOf = s => { const k = CROP / s.side; return `<span class="crop" style="background-image:url(${TAB.picture});background-size:${TAB.width * k}px ${TAB.height * k}px;background-position:${-s.x * k}px ${-s.y * k}px"></span>`; };
const nowWorth = () => Object.entries(readNow()).reduce((sum, [name, n]) => sum + (MARKET.byName.get(name)?.divine || 0) * n, 0);
function tabRow(r) {
  const q = r.name && MARKET.byName.get(r.name), many = r.names.length > 1;
  const face = r.name ? `<span class="b">${esc(r.name)}</span>` : '<span class="wa b">Qual destes é?</span>';
  return `<div class="li tbr${r.doubt ? ' doubt' : ''}" data-row="${r.id}">${cropOf(r)}${many ? `<button type="button" class="t2 nm" data-name="${r.id}" aria-haspopup="listbox">${face}${glyph('down')}</button>` : `<span class="t2">${face}</span>`}<span class="chg" data-was="${r.id}"></span>${stepper(String(r.id), r.count, `Quantidade de ${r.name || 'item sem nome'}`)}<span class="r" data-worth="${r.id}">${q ? priceHtml(q.divine * r.count) : ''}</span>${r.doubt ? button('', { icon: 'check', name: 'Está certo', data: `data-right="${r.id}"` }) : '<span></span>'}</div>`;
}
function paintTab() {
  const { next, gone } = tabChanges(), doubts = TAB.rows.filter(r => r.doubt).length, [value, unit] = priceParts(nowWorth(), MARKET.data.exalted), missing = TAB.rows.some(r => !r.name);
  $('#tab-worth').innerHTML = `${coinPic(unit)}${value}`;
  $('#tab-note').innerHTML = doubts ? tag('warn', `${plural(doubts, 'leitura', 'leituras')} para conferir`, 'wa') : tag('check', 'Tudo conferido', 'ok');
  TAB.rows.forEach(r => {
    const q = MARKET.byName.get(r.name), was = pileOf(r.name), to = next[r.name], cell = $(`[data-was="${r.id}"]`);
    $(`[data-worth="${r.id}"]`).innerHTML = q ? priceHtml(q.divine * r.count) : ''; $(`[data-box="${r.id}"]`).className = r.doubt ? 'doubt' : '';
    cell.innerHTML = !r.name ? '' : !was ? '<span class="d">novo</span>' : was === to ? '<span class="d">igual</span>' : `<span class="d">${fmt(was)} →</span> ${fmt(to)}`;
  });
  $('#tab-gone').innerHTML = gone.length ? `<section class="sec"><h3>Saem do stash</h3><p class="m">Estavam nesta aba na última leitura e não estão mais.</p>${gone.map(name => `<div class="mrow" style="grid-template-columns:28px minmax(0,1fr) auto">${quotePic(MARKET.byName.get(name))}<span class="t2">${esc(name)}</span><span class="no">${fmt(pileOf(name))} → ${fmt(next[name])}</span></div>`).join('')}</section>` : '';
  $('#tab-save').disabled = !Object.keys(readNow()).length; $('#tab-left').textContent = missing ? 'O que ficar sem nome não é guardado.' : '';
}
const tabHtml = () => {
  const rows = [...TAB.rows].sort((a, b) => b.doubt - a.doubt || (MARKET.byName.get(b.name)?.divine || 0) * b.count - (MARKET.byName.get(a.name)?.divine || 0) * a.count);
  return `<div class="row tabv"><section class="pan shot"><div class="pict" style="aspect-ratio:${TAB.width}/${TAB.height}"><img src="${TAB.picture}" alt="A aba lida">${TAB.rows.map(r => `<i data-box="${r.id}" style="${boxAt(r)}"></i>`).join('')}${TAB.skipped.map(s => `<i class="skip" style="${boxAt(s)}"></i>`).join('')}</div>${TAB.skipped.length ? `<p class="m">${plural(TAB.skipped.length, 'item apagado na imagem ficou', 'itens apagados na imagem ficaram')} de fora: sem preço no poe.ninja ou não reconhecido.</p>` : ''}</section>
    <section class="pan checks"><header><div class="bigv" id="tab-worth"></div><span id="tab-note" role="status"></span><span class="sp"></span>${sameTab().index >= 0 ? seg('tabmode', [['same', 'Mesma aba'], ['new', 'Outra aba']], TAB.renew ? 'same' : 'new') : ''}</header>
      <div class="in" id="tab-rows">${rows.map(tabRow).join('')}<div id="tab-gone"></div></div>
      <footer class="acts"><span class="m" id="tab-left"></span><span class="sp"></span>${button('Descartar', { kind: 'gh', data: 'id="tab-drop"' })}${button('Guardar no stash', { icon: 'check', kind: 'pri', data: 'id="tab-save"' })}</footer></section></div>`;
};
function runTab() {
  const box = $('#tab-rows'), row = id => TAB.rows[id], settle = id => { row(id).doubt = false; const li = $(`[data-row="${id}"]`); li.classList.remove('doubt'); $('[data-right]', li)?.replaceWith(document.createElement('span')); paintTab(); };
  paintTab(); onSteps(box, (id, n) => { row(id).count = n; if (row(id).name) settle(id); else paintTab(); });
  if ($('#tabmode')) onSeg('tabmode', key => { TAB.renew = key === 'same'; paintTab(); });
  box.addEventListener('click', e => {
    const right = e.target.closest('[data-right]'), name = e.target.closest('[data-name]');
    if (right && row(right.dataset.right).name) settle(right.dataset.right);
    else if (right || name) { const b = right ? $(`[data-name="${right.dataset.right}"]`) : name, r = row(b.dataset.name); openMenu(b, r.names.map(n => [n, n, { end: priceHtml(MARKET.byName.get(n)?.divine || 0) }]), { value: r.name || '', width: 260, pick: n => { r.name = n; $('.b', b).textContent = n; $('.b', b).classList.remove('wa'); settle(r.id); } }); }
  });
  const light = id => $$('.pict i').forEach(i => i.classList.toggle('on', !!id && i.dataset.box === id));
  box.addEventListener('pointerover', e => light(e.target.closest('[data-row]')?.dataset.row)); box.addEventListener('pointerleave', () => light());
  $('.pict').onclick = e => { const id = e.target.dataset.box; if (id) { $(`[data-row="${id}"]`).scrollIntoView({ block: 'center' }); $(`[data-row="${id}"] input`).focus(); } };
  $('#tab-drop').onclick = () => { closeTab(); route(); }; $('#tab-save').onclick = saveTab;
}
