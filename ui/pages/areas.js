/* áreas e notas: procurar uma área pelo nome, marcar o que já foi pego e guardar notas e conjuntos de tablets */
const GUIDE = { build: '', done: [], notes: [], here: {}, names: null, error: '', turn: Promise.resolve() };
const AREA_ROWS = 25;

/* um pedido de cada vez, para uma nota não ser gravada por uma versão mais velha dela */
function askAreas(change = null) {
  const run = async () => { const { build, done, notes, here } = await api.areaGuide(change); Object.assign(GUIDE, { build, notes, here, done: done || [], error: '' }); };
  const asked = GUIDE.turn.then(run); GUIDE.turn = asked.catch(() => {}); return asked;
}
async function needAreas() {
  if (!TAURI) return;
  await needAreaData(); GUIDE.names ??= await api.areaNames();
  try { await askAreas(); } catch (e) { GUIDE.error = errorText(e); }
}
/* áreas com o mesmo nome viram uma só, com todos os identificadores */
function areasNamed(q) {
  const found = new Map();
  Object.entries(GUIDE.names).forEach(([id, name]) => { if (plainText(name).includes(q)) found.set(name, [...found.get(name) || [], id]); });
  return [...found].sort(([a], [b]) => a.localeCompare(b));
}
const notesNamed = q => GUIDE.notes.filter(n => plainText(n.name).includes(q)).sort((a, b) => a.name.localeCompare(b.name));

const areaNames = e => LIST.format([...new Set(e.areas.map(id => GUIDE.names[id] || id))]);
const areaRow = (e, where = true) => `<div class="li arow"><div><b class="b">${esc(e.title)}</b>${where ? ` <span class="m">${esc(areaNames(e))}</span>` : ''}${e.gives ? `<p class="ok">${esc(e.gives)}</p>` : ''}<p>${esc(e.how)}</p>${e.note ? `<p class="wa">${esc(e.note)}</p>` : ''}<small class="d">${areaSources(e, s => extLink(s.url, esc(s.site)))}</small></div>${e.kind !== 'reward' ? '' : GUIDE.done.includes(e.id) ? button(tr('areas.unmark'), { kind: 'gh', name: tr('areas.unmark_named', { name: esc(e.title) }), data: `data-mark="${e.id}" data-to=""` }) : button(tr('areas.mark_done'), { icon: 'check', name: tr('areas.mark_done_named', { name: esc(e.title) }), data: `data-mark="${e.id}" data-to="1"` })}</div>`;
const areaNoteRow = n => `<button type="button" class="li" data-note="${esc(n.id)}"><span class="arown"><b class="b">${esc(n.name)}</b>${n.tablets.length ? `<span class="acts">${n.tablets.map(t => tag('', esc(t))).join('')}</span>` : ''}${n.text ? `<small class="m">${esc(n.text)}</small>` : ''}</span></button>`;
const areaPanel = (name, ids) => { const list = areaEntries(ids, GUIDE.done); return panel(esc(name), list.length ? list.map(e => areaRow(e, false)).join('') : `<p class="m arowp">${esc(areaNothing(name, ids))}</p>`, { flush: true }); };
const areaNotesPanel = list => panel(tr('areas.notes'), list.length ? list.map(areaNoteRow).join('') : `<p class="m arowp">${tr('areas.no_notes')}</p>`, { flush: true });

function foundAreas(q) {
  const notes = notesNamed(q), areas = areasNamed(q), noted = areas.filter(([, ids]) => areaEntries(ids).length), rest = areas.filter(a => !noted.includes(a));
  if (!notes.length && !areas.length) return empty(tr('areas.not_found'), tr('areas.not_found_note'));
  return (notes.length ? areaNotesPanel(notes) : '') + noted.map(([name, ids]) => areaPanel(name, ids)).join('')
    + (rest.length ? panel(tr('areas.others'), rest.slice(0, AREA_ROWS).map(([name, ids]) => `<p class="m arowp">${esc(areaNothing(name, ids))}</p>`).join('') + (rest.length > AREA_ROWS ? `<p class="m arowp">${tr('areas.more', { count: rest.length - AREA_ROWS })}</p>` : ''), { flush: true }) : '');
}
function allAreas() {
  const { here, done } = GUIDE, all = AREAS.data.entries, acts = new Map();
  all.filter(e => e.kind === 'reward' && !done.includes(e.id)).forEach(e => { const act = tr('areas.act', { act: e.areas[0][1] }); acts.set(act, [...acts.get(act) || [], e]); });
  const taken = all.filter(e => done.includes(e.id));
  return (here.id ? `<h2 class="sesh">${tr('areas.here')}</h2>${areaPanel(here.name, [here.id])}` : `<p class="m">${noPlace(here.state)}</p>`) + areaNotesPanel(notesNamed(''))
    + `<h2 class="sesh">${tr('areas.rewards_left', { build: esc(GUIDE.build) })}</h2>${[...acts].map(([act, list]) => panel(act, list.map(e => areaRow(e)).join(''), { flush: true })).join('') || `<p class="m">${tr('areas.all_done')}</p>`}`
    + panel(tr('areas.trial_rules'), all.filter(e => e.kind === 'rule').map(e => areaRow(e, false)).join(''), { flush: true })
    + (taken.length ? panel(tr('areas.done'), taken.map(e => areaRow(e)).join(''), { flush: true }) : '')
    + panel(tr('areas.sources'), `<p class="m">${tr('areas.version_note', { version: areaVersion() })}</p>${Object.values(AREAS.data.sources).map(sourceFace).join('')}`);
}
function paintAreas() {
  const box = $('#areas'); if (!box) return;
  const q = plainText($('#area-q').value.trim()); box.innerHTML = q ? foundAreas(q) : allAreas();
}

const markArea = async (build, id, done) => { try { await askAreas({ kind: 'mark', build, id, done }); } catch (e) { complain(e); return false; } paintAreas(); return true; };
async function markRow(b) {
  const { mark: id, to } = b.dataset, at = $$('#areas [data-mark]').indexOf(b), { build } = GUIDE, { title } = AREAS.data.entries.find(e => e.id === id);
  if (!await markArea(build, id, !!to)) return;
  ($$('#areas [data-mark]')[at] || $('#area-q'))?.focus({ preventScroll: true });
  if (to) say({ icon: glyph('check'), text: tr('areas.marked', { name: title }), value: tr('common.undo'), run: () => markArea(build, id, false) });
}

const putNote = async note => { try { await askAreas({ kind: 'put_note', note }); } catch (e) { return complain(e); } paintAreas(); };
async function dropNote(note) {
  try { await askAreas({ kind: 'drop_note', id: note.id }); } catch (e) { return complain(e); }
  closeSide(); paintAreas(); $('#area-q')?.focus();
  say({ icon: glyph('trash'), text: tr('areas.note_gone', { name: note.name }), value: tr('common.undo'), run: () => putNote(note) });
}
function openNote(known) {
  let note = known || { id: String(Date.now()), name: '', text: '', tablets: [] };
  openSide(tr(known ? 'areas.note' : 'areas.new_note'), `<section class="sec"><div class="field"><span class="m">${tr('areas.note_name')}</span><input class="inp" id="note-name" autocomplete="off" aria-label="${tr('areas.note_name')}" aria-describedby="note-help" value="${esc(note.name)}"><span class="no" id="note-help" role="status"></span></div>
    <div class="field" style="margin-top:12px"><span class="m">${tr('areas.note_tablets')}</span>${area('note-tablets', { value: note.tablets.join('\n'), label: tr('areas.note_tablets') })}</div>
    <div class="field" style="margin-top:12px"><span class="m">${tr('areas.note')}</span>${area('note-text', { value: note.text, label: tr('areas.note') })}</div>
    <p class="d" style="margin-top:8px">${tr('areas.note_saved')}</p><div class="acts">${button(tr('common.remove'), { icon: 'trash', kind: 'gh', data: `id="note-drop"${known ? '' : ' hidden'}` })}</div></section>`);
  const edit = change => {
    note = { ...note, ...change }; const named = !!note.name.trim();
    $('#note-name').setAttribute('aria-invalid', !named); $('#note-help').textContent = named ? '' : tr('areas.note_needs_name');
    if (named) { $('#note-drop').hidden = false; putNote({ ...note, name: note.name.trim() }); }
  };
  onArea('note-tablets', text => edit({ tablets: text.split('\n').map(t => t.trim()).filter(Boolean) })); onArea('note-text', text => edit({ text }));
  $('#note-name').oninput = e => edit({ name: e.target.value });
  $('#note-drop').onclick = () => dropNote(GUIDE.notes.find(n => n.id === note.id) || note);
  $('#note-name').focus();
}

PAGES.areas = {
  need: needAreas,
  top: () => TAURI && !GUIDE.error ? `<span class="sp"></span><div class="srch">${glyph('search')}<input class="inp" id="area-q" placeholder="${tr('areas.search')}" aria-label="${tr('areas.search')}" autocomplete="off"></div>${button(tr('areas.new_note'), { icon: 'plus', data: 'id="note-new"' })}` : '<span class="sp"></span>',
  html: () => !TAURI ? empty(tr('common.open_app'), tr('areas.only_app'))
    : GUIDE.error ? empty(tr('areas.cannot_open'), `${esc(GUIDE.error)} ${tr('ledger.kept_safe')}`) : '<div id="areas" class="stack"></div>',
  run() {
    if (!$('#areas')) return;
    paintAreas(); $('#area-q').oninput = paintAreas; $('#note-new').onclick = () => openNote();
    $('#areas').onclick = e => { const { mark, note } = e.target.closest('button')?.dataset || {}; if (mark) markRow(e.target.closest('button')); else if (note) openNote(GUIDE.notes.find(n => n.id === note)); };
  }
};
/* quem volta do jogo pode ter mudado de área ou marcado algo pelo cartão */
addEventListener('focus', async () => { if (ROUTE.id === 'areas' && !GUIDE.error) { await askAreas().catch(() => {}); paintAreas(); } });
