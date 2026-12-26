/* etiquetas e notas da pessoa, nos itens medidos e nas pilhas do stash */
const ITEM_TAGS = { items: new Map(), piles: {}, used: [], error: '', turn: Promise.resolve(), filter: { compare: '', stash: '' } };
const NO_MARK = { tags: [], note: '' }, TAG_LENGTH = 40;
const itemFound = item => ITEM_TAGS.items.get(state.items[item.index]?.text) || {};
const itemMark = item => itemFound(item).mark || NO_MARK;
/* a pilha vai pelo nome em inglês, sem depender de onde o stash fica guardado */
const pileMark = name => ITEM_TAGS.piles[name] || NO_MARK;
const itemTarget = item => ({ name: item.title, item: { text: state.items[item.index].text, base: item.base || '' } });
const pileTarget = name => ({ name, pile: name });
const markOf = target => (target.item ? ITEM_TAGS.items.get(target.item.text)?.mark : ITEM_TAGS.piles[target.pile]) || NO_MARK;

/* lê, ou muda e lê, um pedido de cada vez: `change` parte sempre do que o pedido anterior deixou */
function askTags(change = () => null) {
  const run = async () => {
    const pieces = RATED.items.filter(i => !i.error && state.items[i.index]).map(i => itemTarget(i).item), view = await api.itemTags(pieces, change());
    pieces.forEach((piece, n) => ITEM_TAGS.items.set(piece.text, view.items[n]));
    Object.assign(ITEM_TAGS, { piles: view.piles, used: view.used, error: '' });
  };
  const done = ITEM_TAGS.turn.then(run); ITEM_TAGS.turn = done.catch(() => {}); return done;
}
async function needItemTags() {
  if (!TAURI) return;
  try { await askTags(); } catch (e) { ITEM_TAGS.error = errorText(e); }
}
async function editMark(target, edit) {
  try { await askTags(() => ({ target: target.item ? { item: target.item } : { pile: target.pile }, mark: edit(markOf(target)) })); } catch (e) { complain(e); return false; }
  if (['compare', 'stash'].includes(ROUTE.id)) await route();
  paintTagList(); return true;
}
const addTag = (target, name) => editMark(target, mark => ({ ...mark, tags: [...mark.tags, name] }));
async function dropTag(target, name) {
  if (await editMark(target, mark => ({ ...mark, tags: mark.tags.filter(t => t !== name) }))) say({ icon: glyph('tag'), text: `${tagName(name)} saiu de ${target.name}`, value: 'Desfazer', run: () => addTag(target, name) });
}
/* o que a pessoa digitou, ou a etiqueta que já existe com esse nome */
function tagFrom(text) {
  const typed = text.trim(), same = [...Object.keys(TAG_NAMES()), ...ITEM_TAGS.used].find(t => [t, tagName(t)].some(n => n.toLowerCase() === typed.toLowerCase()));
  return same || typed;
}

/* filtro de cada tela; quando ninguém mais tem a etiqueta, ele deixa de valer */
const filterTag = (page, marks) => { const name = ITEM_TAGS.filter[page]; return marks.some(m => m.tags.includes(name)) ? name : ''; };
const byTag = (page, list, mark) => { const name = filterTag(page, list.map(mark)); return name ? list.filter(x => mark(x).tags.includes(name)) : list; };
const filterOptions = marks => [['', 'Todas as etiquetas'], ...[...new Set(marks.flatMap(m => m.tags))].map(t => [t, tagName(t)]).sort((a, b) => a[1].localeCompare(b[1]))];
const tagFilter = (page, marks) => { const options = filterOptions(marks); return options.length > 1 ? select('tag-filter', options, filterTag(page, marks), { label: 'Filtrar por etiqueta' }) : ''; };
const onTagFilter = (page, marks) => { if ($('#tag-filter')) onSelect('tag-filter', filterOptions(marks), name => { ITEM_TAGS.filter[page] = name; route(); }); };

const markHtml = ({ tags, note }) => tags.map(t => tag('tag', `<span class="t2">${esc(tagName(t))}</span>`, 'own')).join('') + (note ? `<span class="m t2">${esc(note)}</span>` : '');
const tagButton = (name, data, label = '') => button(label, { icon: 'tag', kind: 'gh', name: `${label ? `${label} em` : 'Etiquetas de'} ${esc(name)}`, data });
const pileButton = name => ITEM_TAGS.error ? '' : tagButton(name, `data-tag-pile="${esc(name)}"`);
const pileTags = name => { const shown = ITEM_TAGS.error ? '' : markHtml(pileMark(name)); return shown && `<span class="tagr">${shown}</span>`; };
function itemTags(item) {
  if (ITEM_TAGS.error) return '';
  const { mark, like } = itemFound(item);
  if (like && !mark) return `<span>Parece com <b>${esc(like.name)}</b>, que tem ${like.tags.length ? esc(LIST.format(like.tags.map(tagName))) : 'uma nota'}. É o mesmo item?</span>${button('É o mesmo', { icon: 'check', data: `data-tag-take="${item.index}"` })}${button('Não é', { kind: 'gh', data: `data-tag-refuse="${item.index}"` })}`;
  const shown = markHtml(itemMark(item));
  return shown + tagButton(item.title, `data-tag-item="${item.index}"`, shown ? '' : 'Pôr etiqueta');
}

let tagging = null;
function paintTagList() {
  const box = $('#tag-list'); if (!box) return;
  const held = box.contains(document.activeElement) && document.activeElement.dataset.tag, { tags } = markOf(tagging);
  box.innerHTML = [...new Set([...Object.keys(TAG_NAMES()), ...ITEM_TAGS.used])].map(t => `<button type="button" class="btn" data-tag="${esc(t)}" aria-pressed="${tags.includes(t)}">${glyph(tags.includes(t) ? 'check' : 'plus')}<span>${esc(tagName(t))}</span></button>`).join('');
  if (held) ($(`[data-tag="${CSS.escape(held)}"]`, box) || $('#tag-new')).focus();
  // a tela pode ter sido pintada de novo, e fechar devolve o foco ao botão que abriu
  if (!sideOwner?.isConnected) sideOwner = $(tagging.item ? `[data-tag-item="${state.items.findIndex(i => i.text === tagging.item.text)}"]` : `[data-tag-pile="${CSS.escape(tagging.pile)}"]`);
}
function openTags(target) {
  tagging = target;
  openSide('Etiquetas', `<div id="tag-editor"><section class="sec"><p class="b">${esc(target.name)}</p><div class="acts" id="tag-list" role="group" aria-label="Etiquetas"></div></section>
    <section class="sec"><div class="field"><span class="m">Criar etiqueta</span><div class="tagn"><input class="inp" id="tag-new" maxlength="${TAG_LENGTH}" autocomplete="off" placeholder="Nome" aria-label="Nome da etiqueta">${button('Criar', { icon: 'plus', data: 'id="tag-add"' })}</div></div></section>
    <section class="sec"><div class="field"><span class="m">Nota</span>${area('tag-note', { value: markOf(target).note, placeholder: 'Para quem é, por quanto vender', label: 'Nota' })}</div></section>
    <section class="sec"><p class="m">${target.item ? 'O jogo não diz qual item é qual. Dois itens com a mesma base, nível, raridade e mods dividem as etiquetas e a nota.' : 'Vale para todas as pilhas deste item.'}</p></section></div>`);
  paintTagList(); $('#tag-list button').focus();
  $('#tag-list').onclick = e => { const name = e.target.closest('[data-tag]')?.dataset.tag; if (name) (markOf(target).tags.includes(name) ? dropTag : addTag)(target, name); };
  const create = async () => { const field = $('#tag-new'), name = tagFrom(field.value); if (name && await addTag(target, name)) field.value = ''; field.focus(); };
  $('#tag-add').onclick = create; $('#tag-new').onkeydown = e => { if (e.key === 'Enter') create(); };
  onArea('tag-note'); $('#tag-note').onchange = e => { const note = e.target.value; editMark(target, mark => ({ ...mark, note })); };
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-tag-pile],[data-tag-item],[data-tag-take],[data-tag-refuse]'); if (!b) return;
  if ('tagPile' in b.dataset) return openTags(pileTarget(b.dataset.tagPile));
  const index = +(b.dataset.tagItem ?? b.dataset.tagTake ?? b.dataset.tagRefuse), item = RATED.items.find(i => i.index === index); if (!item) return;
  const target = itemTarget(item), { like } = itemFound(item), settle = done => { $(`[data-tag-item="${index}"]`)?.focus(); return done; };
  if ('tagItem' in b.dataset) openTags(target);
  else if ('tagTake' in b.dataset) editMark(target, () => ({ tags: like.tags, note: like.note })).then(settle);
  // a etiqueta vazia fica guardada para o app não perguntar de novo
  else editMark(target, () => NO_MARK).then(settle).then(done => done && say({ icon: glyph('tag'), text: `${item.title} ficou sem etiqueta`, value: 'Desfazer', run: () => editMark(target, () => null) }));
});
