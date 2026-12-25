/* guias de craft que a pessoa monta de um vídeo: ler a legenda, revisar o que o assistente montou e guardar */
const MY_GUIDES = { list: [], error: '', review: null };
const GUIDE_MAKER = { reading: false, seen: null, note: '' };
const YT_DLP_PAGE = 'https://github.com/yt-dlp/yt-dlp/wiki/Installation';
const CAPTION_KINDS = { author: 'legenda do autor', auto: 'legenda automática', translated: 'legenda traduzida', file: 'arquivo de legenda' };
const NAME_TAGS = { ...Object.fromEntries(['both', 'pob', 'prices'].map(mark => [mark, ['check', 'existe', 'ok']])), unrecognized: ['warn', 'não reconhecido', 'wa'] };
const nameTag = (names, name) => tag(...NAME_TAGS[names?.[name]] || ['warn', 'sem conferir', 'wa']);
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
  say({ icon: glyph('trash'), text: `${gone.title} saiu dos seus guias`, value: 'Desfazer', run: async () => {
    try { mergeGuides(await api.craftGuides({ kind: 'put', guide: gone })); } catch (e) { return complain(e); }
    if (followed && !readFollow()) writeFollow(follow);
    repaintGuides();
  } });
}

/* ler a legenda */
const dropCaptions = () => api.dropCraftVideo().catch(complain);
function makerHtml() {
  const { reading, seen, note } = GUIDE_MAKER, alert = `<span class="no" id="maker-note" role="alert">${esc(note)}</span>`;
  if (reading) return `<section class="sec" data-maker><p class="acts" role="status">${busyMark}<span>Lendo a legenda</span></p><p class="m">Só a legenda é baixada, nunca o vídeo.</p><div class="acts" style="margin-top:10px">${button('Cancelar', { id: 'maker-stop' })}</div></section>`;
  if (seen) {
    const { source, characters } = seen;
    return `<section class="sec" data-maker><h3>Legenda lida</h3><p><b class="b">${esc(source.title)}</b></p><p class="m">${[source.author && esc(source.author), `termina em ${videoEnd(source.duration)}`, CAPTION_KINDS[source.captions], esc(source.language)].filter(Boolean).join(', ')}</p>${source.captions === 'translated' ? `<p class="wa warned" style="margin-top:8px">${glyph('warn')}<span>A tradução costuma trocar o nome das moedas. Confira cada nome na revisão.</span></p>` : ''}</section>
      <section class="sec"><p>O assistente lê ${fmt(characters)} letras de legenda e monta o guia para você revisar.</p><p class="m">Só começa quando você clica, e gasta o uso da sua conta. Nessa conversa ele só vê a legenda e os nomes de itens: nada do seu personagem, nada da web. A legenda é apagada quando ele termina.</p><div class="acts" style="margin-top:10px">${button('Montar com a minha conta', { icon: 'spark', kind: 'pri', id: 'maker-ask' })}${button('Descartar', { kind: 'gh', id: 'maker-drop' })}</div></section>`;
  }
  return `<section class="sec" data-maker><p>O assistente monta os passos a partir da legenda do vídeo. Sem legenda não dá para montar: o app não inventa passos.</p></section>
    <section class="sec"><h3>Por link</h3><div class="field">${area('maker-link', { placeholder: 'https://', label: 'Link do vídeo' })}${alert}</div><div class="acts" style="margin-top:10px">${button('Ler a legenda', { icon: 'import', kind: 'pri', data: 'id="maker-read" disabled' })}</div><p class="m" style="margin-top:8px">Usa o yt-dlp que já estiver neste computador. O app não instala nem baixa esse programa. ${extLink(YT_DLP_PAGE, 'Como instalar o yt-dlp')}</p></section>
    <section class="sec"><h3>Por arquivo</h3><p>Escolha a legenda, .vtt ou .srt, que fica ao lado do vídeo.</p><div class="acts" style="margin-top:10px">${button('Escolher a legenda', { icon: 'folder', id: 'maker-file' })}</div><input type="file" id="maker-input" accept=".vtt,.srt,video/*" multiple hidden></section>`;
}
function openMaker() {
  openSide('Guia de um vídeo', makerHtml());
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
  if (!file) { $('#maker-note').textContent = 'O app lê a legenda, não o vídeo. Escolha o .vtt ou .srt que fica ao lado dele.'; return; }
  if (file.size > 8 * 1024 * 1024) { $('#maker-note').textContent = errorText({ code: 'video_too_long' }); return; }
  readCaptions({ kind: 'file', name: file.name, text: await file.text() });
}
async function readCaptions(origin) {
  // a legenda em uso pelo assistente seria trocada no meio da resposta
  if (CHAT.run?.talk.scope) { $('#maker-note').textContent = 'Espere o assistente terminar o outro guia.'; return; }
  if (GUIDE_MAKER.reading) return;
  Object.assign(GUIDE_MAKER, { reading: true, seen: null, note: '' }); openMaker();
  try { GUIDE_MAKER.seen = await api.readCraftVideo(origin); } catch (e) { GUIDE_MAKER.note = e?.code === 'video_cancelled' ? '' : errorText(e); }
  GUIDE_MAKER.reading = false;
  if ($('#side:not(.shut) [data-maker]')) openMaker();
  else say({ icon: glyph(GUIDE_MAKER.seen ? 'check' : 'warn'), text: GUIDE_MAKER.seen ? 'Legenda lida' : GUIDE_MAKER.note || 'Leitura cancelada', ...GUIDE_MAKER.seen && { value: 'Ver', run: openMaker } });
}
async function askForGuide() {
  const wait = () => { if (CHAT.run) say({ icon: glyph('k_clock'), text: 'Espere o assistente terminar a outra resposta' }); return CHAT.run; };
  if (wait()) return;
  await openChat(); if (!CHAT.agents?.length || !GUIDE_MAKER.seen || wait()) return;
  GUIDE_MAKER.seen = null; closeSide();
  // o título do vídeo é texto de fora, por isso não entra na pergunta
  showTalk({ ...newTalk(), scope: 'craft_video' });
  putAsk({ ...draftOf('Monte o guia de craft do vídeo que eu escolhi.', [], null), after: dropCaptions });
}

/* o cartão na conversa */
CARD_OF.craft_guide = (_, r) => ({ type: 'guide', guide: r });
CARDS.guide = ({ state, guide }) => {
  if (state === 'dropped') return '<div class="ch slim"><span class="d">Guia descartado</span></div>';
  const head = `<div class="ch"><span class="big">${glyph('book')}</span><b>${esc(guide.title)}</b></div>`;
  if (state === 'done') return `${head}<div class="acts"><span class="okd">${glyph('check')}Em Meus guias</span><span class="sp"></span>${button('Abrir', { data: 'data-card="openGuide"' })}</div>`;
  const doubts = unknownNames(guide.names);
  return `${head}<p class="m">${plural(guide.steps.length, 'passo')} para você conferir. Nada foi guardado ainda.</p>${doubts ? `<div>${tag('warn', plural(doubts, 'nome não reconhecido', 'nomes não reconhecidos'), 'wa')}</div>` : ''}<div class="acts">${button('Revisar', { icon: 'check', kind: 'pri', data: 'data-card="review"' })}${button('Descartar', { kind: 'gh', data: 'data-card="discard"' })}</div>`;
};
Object.assign(CARD_ACTIONS, {
  review(c) { MY_GUIDES.review = c; if (CHAT_COVERS.matches) closeChat(); go('recipes'); },
  discard: discardGuide,
  openGuide(c) { CARD_ACTIONS.review(c); }
});
function discardGuide(card) {
  const { guide } = card, show = () => { save(); paintCards(); };
  card.state = 'dropped'; delete card.guide; show();
  say({ icon: glyph('trash'), text: 'Guia descartado', value: 'Desfazer', run: () => { card.guide = guide; delete card.state; show(); } });
}

/* revisão */
const usedNames = g => [...new Set([...g.base.names, ...g.materials.map(m => m.name), ...g.steps.flatMap(s => s.use), ...g.mods])];
function renameIn(g, from, to) {
  const swap = list => list.map(name => name === from ? to : name);
  g.base.names = swap(g.base.names); g.mods = swap(g.mods);
  g.materials.forEach(m => { if (m.name === from) m.name = to; }); g.steps.forEach(s => { s.use = swap(s.use); });
}
function guideProblem(e, { source }) {
  const known = e?.code === 'invalid_argument' && { at: `Um passo está fora do vídeo, que termina em ${videoEnd(source.duration)}. Escreva o minuto como 12:34.`, author: 'Diga quem fez o vídeo.', steps: 'Cada passo precisa do que fazer, do que esperar e do risco, e o guia precisa de um risco.', guide: 'O guia ficou grande demais.' }[e.params?.name];
  return known || (e?.code === 'invalid_argument' ? 'Título, objetivo, base e quando parar não podem ficar vazios.' : errorText(e));
}
function openReview(card, scroll = 0) {
  const g = card.guide, own = g.source.captions === 'file', fields = [], names = usedNames(g);
  const field = (label, value, set) => `<div class="field"><span class="m">${label}</span>${area(`gd-${fields.push(set) - 1}`, { value, label })}</div>`;
  const level = g.base.itemLevel, lines = text => text.split('\n').map(l => l.trim()).filter(Boolean);
  openSide('Revisar o guia', `<section class="sec gdf">${field('Nome', g.title, v => { g.title = v.trim(); })}${field('Para que serve', g.goal, v => { g.goal = v; })}<p class="m">Só entra em Meus guias depois que você aprovar.</p></section>
    <section class="sec gdf"><h3>De onde veio</h3><p>${esc(g.source.title)}, ${CAPTION_KINDS[g.source.captions]}</p>${own ? field('Quem fez o vídeo', g.source.author, v => { g.source.author = v.trim(); }) + field('Link do vídeo, se houver', g.source.url, v => { g.source.url = v.trim(); }) : `<p>${extLink(g.source.url, esc(g.source.author || g.source.url))}</p>${g.source.author ? '' : field('Quem fez o vídeo', '', v => { g.source.author = v.trim(); })}`}</section>
    <section class="sec gdf"><h3>Antes de gastar</h3>${field('Riscos, um por linha', g.risks.join('\n'), v => { g.risks = lines(v); })}${field('Quando parar', g.stop, v => { g.stop = v; })}</section>
    <section class="sec gdf"><h3>Nomes</h3><p class="m">O app confere cada nome e não corrige nenhum sozinho. Mudar aqui troca nos materiais e nos passos, mas não nos textos.</p>${names.map((name, i) => `<div class="field">${area(`gn-${i}`, { value: name, label: `Nome: ${esc(name)}` })}<span class="acts">${nameTag(g.names, name)}${g.unheard.includes(name) ? tag('warn', 'não está assim na legenda', 'wa') : ''}</span></div>`).join('')}</section>
    <section class="sec gdf"><h3>Base e materiais</h3><p class="m">${esc(LIST.format(g.slots.map(s => s.change ? `${s.slot} (${s.change})` : s.slot)))}, base ${RECIPE_RARITY[g.base.rarity]}, ${RECIPE_BUDGETS[g.budget]}</p>${field('O que a base precisa ter', g.base.needs, v => { g.base.needs = v; })}${field('Item level mínimo, se o vídeo diz', level ?? '', v => { g.base.itemLevel = /^\d{1,3}$/.test(v.trim()) ? +v : null; })}${g.materials.map(m => field(`Quantidade de ${esc(m.name)}`, m.quantity, v => { m.quantity = v.trim(); })).join('')}</section>
    ${g.steps.map((s, i) => { const n = `Passo ${i + 1}: `, cite = s.sources[0]; return `<section class="sec gdf"><h3>Passo ${i + 1}</h3><p class="acts">${s.use.map(name => `<span>${esc(name)}</span>${unknownTag(g.names, name)}`).join('')}</p><div class="txt"><blockquote>${esc(s.quote)}</blockquote></div><p>${extLink(sourceAt(g.source, cite.at), 'Ver no vídeo')}</p>
      ${field(`${n}minuto`, cite.at, v => { cite.at = v.trim(); })}${field(`${n}o que fazer`, s.text, v => { s.text = v; })}${field(`${n}o que esperar`, s.expect, v => { s.expect = v; })}${field(`${n}se não der certo`, s.fail || '', v => { s.fail = v.trim() ? v : null; })}${field(`${n}risco`, s.risk, v => { s.risk = v; })}${g.steps.length > 1 ? `<div class="acts">${button(`Tirar o passo ${i + 1}`, { icon: 'trash', kind: 'gh', data: `data-cut="${i}"` })}</div>` : ''}</section>`; }).join('')}
    <section class="sec"><p class="no" id="guide-note" role="alert"></p><div class="acts">${button('Aprovar e guardar', { icon: 'check', kind: 'pri', id: 'guide-ok' })}${button('Descartar', { kind: 'gh', id: 'guide-no' })}</div></section>`);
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
  $$('[data-cut]', box).forEach(b => { b.onclick = () => {
    const i = +b.dataset.cut, [gone] = g.steps.splice(i, 1); save(); again(); $('#guide-ok').focus({ preventScroll: true });
    say({ icon: glyph('trash'), text: `Passo ${i + 1} tirado do guia`, value: 'Desfazer', run: () => { if (card.guide !== g || card.state) return; g.steps.splice(i, 0, gone); save(); again(); } });
  }; });
  $('#guide-ok').onclick = () => approveGuide(card);
  $('#guide-no').onclick = () => { closeSide(); discardGuide(card); };
}
async function approveGuide(card) {
  const { guide } = card, send = $('#guide-ok'); send.disabled = true;
  try { mergeGuides(await api.craftGuides({ kind: 'put', guide })); }
  catch (e) { if ($('#guide-note')) { $('#guide-note').textContent = guideProblem(e, guide); send.disabled = false; send.focus(); } else complain(guideProblem(e, guide)); return; }
  card.state = 'done'; card.guide = { id: guide.id, title: guide.title }; save(); paintCards();
  say({ icon: glyph('check'), text: 'Guia guardado em Meus guias' });
  if (ROUTE.id === 'recipes') { paintRecipes(); openRecipe(guide.id); $('#recipe-follow').focus(); }
}
/* a tela dos crafts chama quando abre; na janela estreita ela não abre nenhum craft sozinha */
function showReview() {
  const card = MY_GUIDES.review; MY_GUIDES.review = null; if (!card?.guide) return;
  if (!card.state) return openReview(card);
  if (MY_GUIDES.list.some(g => g.id === card.guide.id)) openRecipe(card.guide.id);
  else say({ icon: glyph('warn'), text: 'Esse guia não está mais em Meus guias' });
}
