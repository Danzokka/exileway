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
/* tira só o que esta aba mudou: o que foi contado depois dela fica */
function takeTabBack({ now, next }, { old, piles, countedAt }, savedAt) {
  const at = state.tabs.indexOf(now); if (at < 0) return; // a mesma aba já foi lida de novo
  if (old) state.tabs[at] = old; else state.tabs.splice(at, 1);
  const date = state.stashAt === savedAt ? countedAt : state.stashAt;
  Object.entries(next).forEach(([name, n]) => { const since = pileOf(name) - n; if (!since || state.tabs.some(t => t !== old && name in t)) putPile(name, Math.max(0, (piles[name] || 0) + since)); });
  state.stashAt = date; save();
}
function saveTab() {
  const read = tabChanges(), { at, now, next, unnamed } = read, was = { old: state.tabs[at], piles: { ...state.stash }, countedAt: state.stashAt }, kept = keepCount(now, was.old, unnamed);
  Object.entries(next).forEach(([name, n]) => putPile(name, n));
  if (at < 0) state.tabs.push(now); else state.tabs[at] = now;
  save(); const savedAt = state.stashAt; closeTab(); route();
  say({ icon: glyph('check'), text: tr('tab.saved', { n: Object.keys(now).length }), value: tr('common.undo'), run: () => { takeTabBack(read, was, savedAt); kept.then(count => count && editLedger(dropCount(count))); if (ROUTE.id === 'stash') route(); } });
}

async function readPicture(file) {
  if (!file) return;
  say({ icon: busyMark, text: tr('tab.reading') }, { keep: true, log: false });
  try { openTab(await api.readStash(new Uint8Array(await file.arrayBuffer()))); say({ icon: glyph('check'), text: tr('tab.read', { n: TAB.rows.length }) }); } catch (e) { complain(e); }
}
document.addEventListener('paste', e => {
  const file = [...e.clipboardData?.files || []].find(f => f.type.startsWith('image/'));
  if (file && ROUTE.id === 'stash') { e.preventDefault(); readPicture(file); }
});

const openTabHelp = () => {
  const paint = () => {
    const key = CHOICES?.tabKey;
    openSide(tr('tab.help'), `<section class="sec"><p>${tr('tab.help_note')}</p></section>
      <section class="sec"><h3>${tr('tab.in_game')}</h3>${key ? `<ol class="how2"><li>${tr('tab.step_open')}</li><li>${tr('tab.step_press', { key: keyCaps(key) })}</li><li>${tr('tab.step_check')}</li></ol>${button(tr('tab.change_key'), { icon: 'keys', kind: 'gh', data: 'data-go="settings"' })}` : `<p>${tr('tab.key_note')}</p>${button(tr('tab.turn_on'), { icon: 'check', kind: 'pri', data: 'id="tab-on"' })}`}</section>
      <section class="sec"><h3>${tr('tab.by_print')}</h3><p>${tr('tab.paste', { key: keyCaps('Ctrl+V') })}</p>${button(tr('tab.choose'), { icon: 'import', data: 'id="tab-file"' })}<input type="file" id="tab-input" accept="image/png,image/jpeg,image/webp" hidden></section>
      <section class="sec"><p class="m">${tr('tab.works_with')}</p></section>`);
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
  const face = r.name ? `<span class="b">${esc(r.name)}</span>` : `<span class="wa b">${tr('tab.which')}</span>`;
  return `<div class="li tbr${r.doubt ? ' doubt' : ''}" data-row="${r.id}">${cropOf(r)}${many ? `<button type="button" class="t2 nm" data-name="${r.id}" aria-haspopup="listbox">${face}${glyph('down')}</button>` : `<span class="t2">${face}</span>`}<span class="chg" data-was="${r.id}"></span>${stepper(String(r.id), r.count, tr('common.amount_of', { name: r.name || tr('tab.unnamed') }))}<span class="r" data-worth="${r.id}">${q ? priceHtml(q.divine * r.count) : ''}</span>${r.doubt ? button('', { icon: 'check', name: tr('tab.right'), data: `data-right="${r.id}"` }) : '<span></span>'}</div>`;
}
function paintTab() {
  const { next, gone } = tabChanges(), doubts = TAB.rows.filter(r => r.doubt).length, [value, unit] = priceParts(nowWorth(), MARKET.data.exalted), missing = TAB.rows.some(r => !r.name);
  $('#tab-worth').innerHTML = `${coinPic(unit)}${value}`;
  $('#tab-note').innerHTML = doubts ? tag('warn', tr('tab.to_check', { n: doubts }), 'wa') : tag('check', tr('tab.all_checked'), 'ok');
  TAB.rows.forEach(r => {
    const q = MARKET.byName.get(r.name), was = pileOf(r.name), to = next[r.name], cell = $(`[data-was="${r.id}"]`);
    $(`[data-worth="${r.id}"]`).innerHTML = q ? priceHtml(q.divine * r.count) : ''; $(`[data-box="${r.id}"]`).className = r.doubt ? 'doubt' : '';
    cell.innerHTML = !r.name ? '' : !was ? `<span class="d">${tr('tab.new')}</span>` : was === to ? `<span class="d">${tr('tab.same')}</span>` : `<span class="d">${fmt(was)} →</span> ${fmt(to)}`;
  });
  $('#tab-gone').innerHTML = gone.length ? `<section class="sec"><h3>${tr('tab.leaving')}</h3><p class="m">${tr('tab.leaving_note')}</p>${gone.map(name => `<div class="mrow" style="grid-template-columns:28px minmax(0,1fr) auto">${quotePic(MARKET.byName.get(name))}<span class="t2">${esc(name)}</span><span class="no">${fmt(pileOf(name))} → ${fmt(next[name])}</span></div>`).join('')}</section>` : '';
  $('#tab-save').disabled = !Object.keys(readNow()).length; $('#tab-left').textContent = missing ? tr('tab.unnamed_note') : '';
}
const tabHtml = () => {
  const rows = [...TAB.rows].sort((a, b) => b.doubt - a.doubt || (MARKET.byName.get(b.name)?.divine || 0) * b.count - (MARKET.byName.get(a.name)?.divine || 0) * a.count);
  return `<div class="row tabv"><section class="pan shot"><div class="pict" style="aspect-ratio:${TAB.width}/${TAB.height}"><img src="${TAB.picture}" alt="${tr('tab.picture')}">${TAB.rows.map(r => `<i data-box="${r.id}" style="${boxAt(r)}"></i>`).join('')}${TAB.skipped.map(s => `<i class="skip" style="${boxAt(s)}"></i>`).join('')}</div>${TAB.skipped.length ? `<p class="m">${tr('tab.skipped', { n: TAB.skipped.length })}</p>` : ''}</section>
    <section class="pan checks"><header><div class="bigv" id="tab-worth"></div><span id="tab-note" role="status"></span><span class="sp"></span>${sameTab().index >= 0 ? seg('tabmode', [['same', tr('tab.same_tab')], ['new', tr('tab.other_tab')]], TAB.renew ? 'same' : 'new') : ''}</header>
      <div class="in" id="tab-rows">${rows.map(tabRow).join('')}<div id="tab-gone"></div></div>
      <footer class="acts"><span class="m" id="tab-left"></span><span class="sp"></span>${button(tr('common.discard'), { kind: 'gh', data: 'id="tab-drop"' })}${button(tr('tab.save'), { icon: 'check', kind: 'pri', data: 'id="tab-save"' })}</footer></section></div>`;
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
