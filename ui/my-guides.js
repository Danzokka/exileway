/* guias de craft que a pessoa monta de um vídeo: ler a legenda, revisar o que o assistente montou e guardar */
const MY_GUIDES = { list: [], error: '', review: null };
/* os passos na ordem do vídeo, para o Desfazer devolver cada um ao seu lugar */
const ALL_STEPS = new WeakMap();
const GUIDE_MAKER = { reading: false, seen: null, error: null };
const YT_DLP_PAGE = 'https://github.com/yt-dlp/yt-dlp/wiki/Installation';
const captionKind = kind => tr(`myGuides.captions_${kind}`);
const nameTag = (names, name) => ['both', 'pob', 'prices'].includes(names?.[name]) ? tag('check', tr('myGuides.name_known'), 'ok') : tag('warn', tr(names?.[name] === 'unrecognized' ? 'myGuides.name_unknown' : 'myGuides.name_unchecked'), 'wa');
const unknownTag = (names, name) => names?.[name] === 'unrecognized' ? nameTag(names, name) : '';
const unknownNames = names => Object.values(names || {}).filter(mark => mark === 'unrecognized').length;
const videoEnd = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/* os guias da pessoa entram na mesma lista dos crafts da liga, marcados */
function mergeGuides(list) {
  Object.assign(MY_GUIDES, { list, error: '' });
  RECIPES.crafts = [...list.map(g => ({ ...g, mine: true })), ...RECIPES.crafts.filter(c => !c.mine)];
  list.forEach(g => { RECIPES.sources[g.id] = g.source; });
}
async function needGuidesOfMine() {
  if (!TAURI) return;
  try { mergeGuides(await api.craftGuides(null)); } catch (e) { MY_GUIDES.error = errorText(e); }
}
const repaintGuides = () => { if (ROUTE.id === 'recipes') paintRecipes(); };
async function dropGuide(id) {
  const gone = MY_GUIDES.list.find(g => g.id === id), follow = readFollow(), followed = follow?.id === id;
  try { mergeGuides(await api.craftGuides({ kind: 'drop', id })); } catch (e) { return complain(e); }
  if (followed) writeFollow(null);
  closeSide(); repaintGuides();
  say({ icon: glyph('trash'), text: tr('myGuides.left', { name: gone.title }), value: tr('common.undo'), run: async () => {
    try { mergeGuides(await api.craftGuides({ kind: 'put', guide: gone })); } catch (e) { return complain(e); }
    if (followed && !readFollow()) writeFollow(follow);
    repaintGuides();
  } });
}

/* ler a legenda */
const dropCaptions = () => api.dropCraftVideo().catch(complain);
function makerHtml() {
  const { reading, seen, error } = GUIDE_MAKER, alert = `<span class="no" id="maker-note" role="alert">${error ? esc(errorText(error)) : ''}</span>`;
  if (reading) return `<section class="sec" data-maker><p class="acts" role="status">${busyMark}<span>${tr('myGuides.reading')}</span></p><p class="m">${tr('myGuides.only_captions')}</p><div class="acts" style="margin-top:10px">${button(tr('common.cancel'), { id: 'maker-stop' })}</div></section>`;
  if (seen) {
    const { source, characters } = seen;
    return `<section class="sec" data-maker><h3>${tr('myGuides.read')}</h3><p><b class="b">${esc(source.title)}</b></p><p class="m">${[source.author && esc(source.author), tr('myGuides.ends_at', { time: videoEnd(source.duration) }), captionKind(source.captions), esc(source.language)].filter(Boolean).join(', ')}</p>${source.captions === 'translated' ? `<p class="wa warned" style="margin-top:8px">${glyph('warn')}<span>${tr('myGuides.translated_warning')}</span></p>` : ''}</section>
      <section class="sec"><p>${tr('myGuides.will_read', { count: characters })}</p><p class="m">${tr('myGuides.will_read_note')}</p><div class="acts" style="margin-top:10px">${button(tr('myGuides.build_it'), { icon: 'spark', kind: 'pri', id: 'maker-ask' })}${button(tr('common.discard'), { kind: 'gh', id: 'maker-drop' })}</div></section>`;
  }
  return `<section class="sec" data-maker><p>${tr('myGuides.maker_note')}</p></section>
    <section class="sec"><h3>${tr('myGuides.by_link')}</h3><div class="field">${area('maker-link', { placeholder: 'https://', label: tr('myGuides.video_link') })}${alert}</div><div class="acts" style="margin-top:10px">${button(tr('myGuides.read_captions'), { icon: 'import', kind: 'pri', data: 'id="maker-read" disabled' })}</div><p class="m" style="margin-top:8px">${tr('myGuides.program_note')} ${extLink(YT_DLP_PAGE, tr('myGuides.program_how'))}</p></section>
    <section class="sec"><h3>${tr('myGuides.by_file')}</h3><p>${tr('myGuides.file_note')}</p><div class="acts" style="margin-top:10px">${button(tr('myGuides.choose_file'), { icon: 'folder', id: 'maker-file' })}</div><input type="file" id="maker-input" accept=".vtt,.srt,video/*" multiple hidden></section>`;
}
function openMaker() {
  openSide(tr('myGuides.title'), makerHtml());
  $('#maker-stop')?.addEventListener('click', dropCaptions);
  $('#maker-ask')?.addEventListener('click', askForGuide);
  $('#maker-drop')?.addEventListener('click', () => { GUIDE_MAKER.seen = null; dropCaptions(); openMaker(); });
  if (!$('#maker-link')) return $('#maker-stop,#maker-ask')?.focus();
  onArea('maker-link', text => { $('#maker-note').textContent = ''; $('#maker-read').disabled = !text.trim(); });
  $('#maker-read').onclick = () => readCaptions({ kind: 'link', url: $('#maker-link').value.trim() });
  $('#maker-file').onclick = () => $('#maker-input').click();
  $('#maker-input').onchange = e => readCaptionFile([...e.target.files]);
  $('#maker-link').focus();
}
async function readCaptionFile(files) {
  const file = files.find(f => /\.(vtt|srt)$/i.test(f.name)); if (!files.length) return;
  if (!file) { $('#maker-note').textContent = tr('myGuides.not_the_video'); return; }
  if (file.size > 8 * 1024 * 1024) { $('#maker-note').textContent = errorText({ code: 'video_too_long' }); return; }
  readCaptions({ kind: 'file', name: file.name, text: await file.text() });
}
async function readCaptions(origin) {
  // a legenda em uso pelo assistente seria trocada no meio da resposta
  if (CHAT.run?.talk.scope) { $('#maker-note').textContent = tr('myGuides.wait_guide'); return; }
  if (GUIDE_MAKER.reading) return;
  Object.assign(GUIDE_MAKER, { reading: true, seen: null, error: null }); openMaker();
  try { GUIDE_MAKER.seen = await api.readCraftVideo(origin); } catch (e) { GUIDE_MAKER.error = e?.code === 'video_cancelled' ? null : e; }
  GUIDE_MAKER.reading = false;
  if ($('#side:not(.shut) [data-maker]')) openMaker();
  else say({ icon: glyph(GUIDE_MAKER.seen ? 'check' : 'warn'), text: GUIDE_MAKER.seen ? tr('myGuides.read') : GUIDE_MAKER.error ? errorText(GUIDE_MAKER.error) : tr('myGuides.cancelled'), ...GUIDE_MAKER.seen && { value: tr('common.see'), run: openMaker } });
}
async function askForGuide() {
  const wait = () => { if (CHAT.run) say({ icon: glyph('k_clock'), text: tr('myGuides.wait_answer') }); return CHAT.run; };
  if (wait()) return;
  await openChat(); if (!CHAT.agents?.length || !GUIDE_MAKER.seen || wait()) return;
  GUIDE_MAKER.seen = null; closeSide();
  // o título do vídeo é texto de fora, por isso não entra na pergunta
  showTalk({ ...newTalk(), scope: 'craft_video' });
  putAsk({ ...draftOf(tr('myGuides.question'), [], null), after: dropCaptions });
}

/* o cartão na conversa */
CARD_OF.craft_guide = (_, r) => ({ type: 'guide', guide: r });
CARDS.guide = ({ state, guide }) => {
  if (state === 'dropped') return `<div class="ch slim"><span class="d">${tr('myGuides.discarded')}</span></div>`;
  const head = `<div class="ch"><span class="big">${glyph('book')}</span><b>${esc(guide.title)}</b></div>`;
  if (state === 'done') return `${head}<div class="acts"><span class="okd">${glyph('check')}${tr('myGuides.in_guides')}</span><span class="sp"></span>${button(tr('common.open'), { data: 'data-card="openGuide"' })}</div>`;
  const doubts = unknownNames(guide.names);
  return `${head}<p class="m">${tr('myGuides.steps_to_check', { n: guide.steps.length })}</p>${doubts ? `<div>${tag('warn', tr('myGuides.unknown_names', { n: doubts }), 'wa')}</div>` : ''}<div class="acts">${button(tr('myGuides.review'), { icon: 'check', kind: 'pri', data: 'data-card="review"' })}${button(tr('common.discard'), { kind: 'gh', data: 'data-card="discard"' })}</div>`;
};
Object.assign(CARD_ACTIONS, {
  review(c) { MY_GUIDES.review = c; if (CHAT_COVERS.matches) closeChat(); go('recipes'); },
  discard: discardGuide,
  openGuide(c) { CARD_ACTIONS.review(c); }
});
function discardGuide(card) {
  const { guide } = card, show = () => { save(); paintCards(); };
  card.state = 'dropped'; delete card.guide; show();
  say({ icon: glyph('trash'), text: tr('myGuides.discarded'), value: tr('common.undo'), run: () => { card.guide = guide; delete card.state; show(); } });
}

/* revisão */
const usedNames = g => [...new Set([...g.base.names, ...g.materials.map(m => m.name), ...g.steps.flatMap(s => s.use), ...g.mods])];
function renameIn(g, from, to) {
  const swap = list => list.map(name => name === from ? to : name);
  g.base.names = swap(g.base.names); g.mods = swap(g.mods);
  g.materials.forEach(m => { if (m.name === from) m.name = to; }); g.steps.forEach(s => { s.use = swap(s.use); });
}
function guideProblem(e, { source }) {
  if (e?.code !== 'invalid_argument') return errorText(e);
  return tr(`myGuides.bad_${e.params?.name}`, { time: videoEnd(source.duration) }) || tr('myGuides.bad_empty');
}
function openReview(card, scroll = 0) {
  const g = card.guide, own = g.source.captions === 'file', fields = [], names = usedNames(g);
  const field = (label, value, set) => `<div class="field"><span class="m">${label}</span>${area(`gd-${fields.push(set) - 1}`, { value, label })}</div>`;
  const level = g.base.itemLevel, lines = text => text.split('\n').map(l => l.trim()).filter(Boolean);
  openSide(tr('myGuides.review_title'), `<section class="sec gdf">${field(tr('myGuides.name'), g.title, v => { g.title = v.trim(); })}${field(tr('myGuides.goal'), g.goal, v => { g.goal = v; })}<p class="m">${tr('myGuides.review_note')}</p></section>
    <section class="sec gdf"><h3>${tr('myGuides.origin')}</h3><p>${tr('myGuides.origin_text', { title: esc(g.source.title), captions: captionKind(g.source.captions) })}</p>${own ? field(tr('myGuides.author'), g.source.author, v => { g.source.author = v.trim(); }) + field(tr('myGuides.link_if_any'), g.source.url, v => { g.source.url = v.trim(); }) : `<p>${extLink(g.source.url, esc(g.source.author || g.source.url))}</p>${g.source.author ? '' : field(tr('myGuides.author'), '', v => { g.source.author = v.trim(); })}`}</section>
    <section class="sec gdf"><h3>${tr('myGuides.before')}</h3>${field(tr('myGuides.risks'), g.risks.join('\n'), v => { g.risks = lines(v); })}${field(tr('myGuides.stop'), g.stop, v => { g.stop = v; })}</section>
    <section class="sec gdf"><h3>${tr('myGuides.names')}</h3><p class="m">${tr('myGuides.names_note')}</p>${names.map((name, i) => `<div class="field">${area(`gn-${i}`, { value: name, label: tr('myGuides.name_field', { name: esc(name) }) })}<span class="acts">${nameTag(g.names, name)}${g.unheard.includes(name) ? tag('warn', tr('myGuides.unheard'), 'wa') : ''}</span></div>`).join('')}</section>
    <section class="sec gdf"><h3>${tr('myGuides.base')}</h3><p class="m">${tr('myGuides.base_facts', { slots: esc(LIST.format(g.slots.map(s => s.change ? `${s.slot} (${s.change})` : s.slot))), rarity: RECIPE_RARITY()[g.base.rarity], budget: RECIPE_BUDGETS()[g.budget] })}</p>${field(tr('myGuides.needs'), g.base.needs, v => { g.base.needs = v; })}${field(tr('myGuides.item_level'), level ?? '', v => { g.base.itemLevel = /^\d{1,3}$/.test(v.trim()) ? +v : null; })}${g.materials.map(m => field(tr('common.amount_of', { name: esc(m.name) }), m.quantity, v => { m.quantity = v.trim(); })).join('')}</section>
    ${g.steps.map((s, i) => { const step = i + 1, cite = s.sources[0]; return `<section class="sec gdf"><h3>${tr('myGuides.step', { step })}</h3><p class="acts">${s.use.map(name => `<span>${esc(name)}</span>${unknownTag(g.names, name)}`).join('')}</p><div class="txt"><blockquote>${esc(s.quote)}</blockquote></div><p>${extLink(sourceAt(g.source, cite.at), tr('myGuides.see_video'))}</p>
      ${field(tr('myGuides.step_at', { step }), cite.at, v => { cite.at = v.trim(); })}${field(tr('myGuides.step_text', { step }), s.text, v => { s.text = v; })}${field(tr('myGuides.step_expect', { step }), s.expect, v => { s.expect = v; })}${field(tr('myGuides.step_fail', { step }), s.fail || '', v => { s.fail = v.trim() ? v : null; })}${field(tr('myGuides.step_risk', { step }), s.risk, v => { s.risk = v; })}${g.steps.length > 1 ? `<div class="acts">${button(tr('myGuides.cut_step', { step }), { icon: 'trash', kind: 'gh', data: `data-cut="${i}"` })}</div>` : ''}</section>`; }).join('')}
    <section class="sec"><p class="no" id="guide-note" role="alert"></p><div class="acts">${button(tr('myGuides.approve'), { icon: 'check', kind: 'pri', id: 'guide-ok' })}${button(tr('common.discard'), { kind: 'gh', id: 'guide-no' })}</div></section>`);
  const box = $('#side'), again = () => { if ($('#guide-ok')) openReview(card, box.scrollTop); };
  box.scrollTop = scroll;
  fields.forEach((set, i) => onArea(`gd-${i}`, value => { set(value); save(); }));
  names.forEach((name, i) => {
    onArea(`gn-${i}`); const at = $(`#gn-${i}`);
    at.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); at.blur(); } };
    at.onchange = async () => {
      const to = at.value.split(/\s+/).filter(Boolean).join(' '); if (!to || to === name) { at.value = name; return; }
      renameIn(g, name, to); save();
      // o autor pode ainda estar em branco, e isso não impede conferir os nomes
      let problem = ''; try { const { names: marks, unheard } = await api.checkCraftGuide({ ...g, source: { ...g.source, author: g.source.author || '?' } }); Object.assign(g, { names: marks, unheard }); save(); } catch (e) { problem = guideProblem(e, g); }
      again(); if ($('#guide-note')) $('#guide-note').textContent = problem;
      $(`#gn-${usedNames(g).indexOf(to)}`)?.focus({ preventScroll: true });
    };
  });
  const all = ALL_STEPS.get(g) || [...g.steps]; ALL_STEPS.set(g, all);
  $$('[data-cut]', box).forEach(b => { b.onclick = () => {
    const i = +b.dataset.cut, [gone] = g.steps.splice(i, 1); save(); again(); $('#guide-ok').focus({ preventScroll: true });
    say({ icon: glyph('trash'), text: tr('myGuides.step_cut', { step: i + 1 }), value: tr('common.undo'), run: () => { if (card.guide !== g || card.state) return; g.steps = all.filter(s => s === gone || g.steps.includes(s)); save(); again(); } });
  }; });
  $('#guide-ok').onclick = () => approveGuide(card);
  $('#guide-no').onclick = () => { closeSide(); discardGuide(card); };
}
async function approveGuide(card) {
  const { guide } = card, send = $('#guide-ok'); send.disabled = true;
  try { mergeGuides(await api.craftGuides({ kind: 'put', guide })); }
  catch (e) { if ($('#guide-note')) { $('#guide-note').textContent = guideProblem(e, guide); send.disabled = false; send.focus(); } else complain(guideProblem(e, guide)); return; }
  card.state = 'done'; card.guide = { id: guide.id, title: guide.title }; save(); paintCards();
  say({ icon: glyph('check'), text: tr('myGuides.saved') });
  if (ROUTE.id === 'recipes') { paintRecipes(); openRecipe(guide.id); $('#recipe-follow').focus(); }
}
/* a tela dos crafts chama quando abre; na janela estreita ela não abre nenhum craft sozinha */
function showReview() {
  const card = MY_GUIDES.review; MY_GUIDES.review = null; if (!card?.guide) return;
  if (!card.state) return openReview(card);
  if (MY_GUIDES.list.some(g => g.id === card.guide.id)) openRecipe(card.guide.id);
  else say({ icon: glyph('warn'), text: tr('myGuides.gone') });
}
