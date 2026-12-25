/* crafts da liga, lidos de crafts.json: escolher um, ver o preço de hoje dos materiais e seguir os passos */
let RECIPES = null;
const RECIPE_VIEW = { group: 'all', only: 'all', open: '' };
const RECIPE_GROUPS = { all: 'Todos os itens', weapon: 'Armas', armour: 'Armaduras e escudos', amulet: 'Amuletos', ring: 'Anéis', belt: 'Cintos', other: 'Jewels e tablets' };
const RECIPE_BUDGETS = { low: 'até 5 div', medium: '5 a 30 div', high: 'mais de 30 div', unknown: 'gasto não informado' };
const RECIPE_TRUST = { high: ['check', 'ok'], medium: ['', ''], low: ['warn', 'wa'] };
const RECIPE_RARITY = { normal: 'normal', magic: 'mágica', rare: 'rara' };

function slotGroup(slot) {
  if (/^(Helmet|Body Armour|Gloves|Boots|Shield|Focus)/.test(slot)) return 'armour';
  if (/^(Amulet|Ring|Belt)/.test(slot)) return slot.match(/^\w+/)[0].toLowerCase();
  return /^(Sapphire|Emerald|Ruby|Jewel|Tablet)/.test(slot) ? 'other' : 'weapon';
}
const recipeAuthors = (recipe, sources) => [...new Set(recipe.confidence.agree.map(id => sources[id].author))];
/* os com mais autores de acordo primeiro */
const recipesFor = ({ crafts, sources }, { group, only }) => crafts
  .filter(c => (group === 'all' || c.slots.some(s => slotGroup(s.slot) === group)) && (only === 'all' || c.profit))
  .sort((a, b) => recipeAuthors(b, sources).length - recipeAuthors(a, sources).length);
/* o vídeo abre no minuto citado */
function sourceAt({ url }, at) {
  if (!at) return url;
  const [minutes, seconds] = at.split(':').map(Number);
  return url && `${url}${url.includes('?') ? '&' : '?'}t=${minutes * 60 + seconds}s`;
}

const citeLink = (id, at) => { const s = RECIPES.sources[id], text = `${esc(s.author)}${at ? ` ${esc(at)}` : ''}`; return extLink(sourceAt(s, at), text) || text; };
const trustTag = recipe => { const [icon, tone] = RECIPE_TRUST[recipe.confidence.level], n = recipeAuthors(recipe, RECIPES.sources).length; return tag(icon, n === 1 ? 'um autor só' : `${n} autores`, tone); };
const todayPrice = name => { const q = MARKET.byName?.get(name); return q?.divine > 0 ? priceHtml(q.divine) : '<span class="m">sem preço</span>'; };
const recipeRow = c => `<button type="button" class="li two rcp" data-i="${c.id}" aria-pressed="false">${itemPic(...c.base.names)}<span class="tx"><b class="b">${esc(c.title)}</b><small class="acts">${c.mine ? tag('book', `seu guia, de ${esc(c.source.author)}`) : trustTag(c)}${c.mine && unknownNames(c.names) ? tag('warn', plural(unknownNames(c.names), 'nome não reconhecido', 'nomes não reconhecidos'), 'wa') : ''}${tag('', RECIPE_BUDGETS[c.budget])}${c.profit ? tag('', 'com relato de venda') : ''}</small></span></button>`;

function recipeStep(step, n, current, names) {
  const facts = [['O que esperar', step.expect], ['Se não der certo', step.fail], ['Risco', step.risk]].filter(([, text]) => text);
  return `<li class="crst"${current ? ' aria-current="step"' : ''}><header><b class="b">Passo ${n + 1}</b>${current ? tag('check', 'agora', 'ok') : ''}${step.use.map(name => `<span class="acts" style="gap:6px">${coinPicOf(name)}${esc(name)}${unknownTag(names, name)}</span>`).join('')}</header><p>${esc(step.text)}</p>
    ${facts.map(([label, text]) => `<p class="m">${label}: ${esc(text)}</p>`).join('')}<p class="d">${step.sources.map(s => citeLink(s.id, s.at)).join(', ')}</p></li>`;
}
function claimHtml({ source, at, cost, sale, sample, note }) {
  const said = [cost && `gasto ${cost}`, sale && `venda: ${sale}`, sample && `amostra: ${sample}`, note].filter(Boolean).join('; ');
  return `<li><p>${esc(said)}</p><small class="d">${citeLink(source, at)}, em ${dayText(RECIPES.sources[source].date)}</small></li>`;
}
function openRecipe(id) {
  const c = RECIPES.crafts.find(x => x.id === id), { base } = c; RECIPE_VIEW.open = id;
  const level = [base.itemLevel && `item level ${base.itemLevel} ou mais`, base.maxItemLevel && `item level até ${base.maxItemLevel}`].filter(Boolean).join(', ');
  const list = lines => `<ul class="facts">${lines.map(line => `<li>${esc(line)}</li>`).join('')}</ul>`;
  const now = followedRecipe(RECIPES.crafts, readFollow()), on = now?.recipe === c;
  openSide('Craft', `<div class="it"><div class="pic">${itemPic(...base.names)}</div><div><h2>${esc(c.title)}</h2><p>${esc(c.goal)}</p></div></div>
    <section class="sec"><div class="acts">${trustTag(c)}${tag('', RECIPE_BUDGETS[c.budget])}${c.mine ? tag('book', 'seu guia') : ''}${c.patch || c.date ? tag('', [c.patch && `patch ${esc(c.patch)}`, c.date && dayText(c.date)].filter(Boolean).join(', ')) : ''}</div><div class="acts" style="margin-top:10px">${button(on ? 'Parar de seguir' : 'Seguir no jogo', { icon: on ? '' : 'check', kind: on ? '' : 'pri', id: 'recipe-follow' })}</div><p class="m" style="margin-top:8px">${on ? now.at < c.steps.length ? `Você está no passo ${now.at + 1} de ${c.steps.length}. No jogo, ponha o mouse no item e aperte ${craftKey()}.` : 'Você concluiu os passos.' : `O cartão do ${craftKey()} mostra um passo por vez.${now ? ` Hoje ele segue “${esc(now.recipe.title)}”.` : ''}`}</p>${c.confidence.differ ? `<p class="m" style="margin-top:8px">Onde discordam: ${esc(c.confidence.differ)}</p>` : ''}</section>
    ${c.mine ? `<section class="sec"><h3>De onde veio</h3><p>${esc(c.source.title)}</p><p class="m">${citeLink(c.id)}, ${CAPTION_KINDS[c.source.captions]}. Montado pelo assistente e aprovado por você.</p>${c.mods.length ? `<ul class="facts" style="margin-top:8px">${c.mods.map(m => `<li>${esc(m)} ${unknownTag(c.names, m)}</li>`).join('')}</ul>` : ''}<div class="acts" style="margin-top:10px">${button('Remover', { icon: 'trash', kind: 'gh', id: 'guide-drop' })}</div></section>` : ''}
    <section class="sec"><h3>Base</h3><p>${esc([LIST.format(base.names), RECIPE_RARITY[base.rarity] || base.rarity, level].filter(Boolean).join(', '))}</p><p class="m">${esc(base.needs)}</p>${c.slots.map(s => `<p class="m"><b class="b">${esc(s.slot)}</b>${s.change ? `: ${esc(s.change)}` : ''}</p>`).join('')}</section>
    <section class="sec"><h3>Antes de gastar</h3>${list(c.risks)}<p style="margin-top:8px"><b class="b">Quando parar.</b> ${esc(c.stop)}</p></section>
    <section class="sec"><h3>Materiais por tentativa<span>preço de hoje, cada</span></h3>${MARKET.error ? `<p class="wa">${esc(MARKET.error)}</p>` : ''}${c.materials.map(m => `<div class="mrow rcm">${coinPicOf(m.name)}<span>${esc(m.quantity)} × ${esc(m.name)}${m.note ? `<small class="m">${esc(m.note)}</small>` : ''}${unknownTag(c.names, m.name)}</span><b>${todayPrice(m.name)}</b></div>`).join('')}</section>
    <section class="sec"><h3>Passos</h3><ol class="rcst">${c.steps.map((s, n) => recipeStep(s, n, on && n === now.at, c.names)).join('')}</ol></section>
    ${c.profit ? `<section class="sec"><h3>O que os autores dizem ter ganho</h3><p class="m">É a palavra de cada um, na data do vídeo. O app não confirma nem calcula lucro.</p><ul class="facts">${c.profit.claims.map(claimHtml).join('')}</ul><h3 style="margin-top:12px">Por que pode dar prejuízo</h3>${list([...c.profit.fails, ...RECIPES.profitRisks])}</section>` : ''}`);
  $('#recipe-follow').onclick = () => followRecipe(id, on); $('#guide-drop')?.addEventListener('click', () => dropGuide(id));
}

function followRecipe(id, stop) {
  const before = readFollow(), put = follow => { if (!writeFollow(follow)) return complain('Não deu para guardar o craft escolhido.'); if (ROUTE.id === 'recipes' && RECIPE_VIEW.open) { openRecipe(RECIPE_VIEW.open); $('#recipe-follow').focus(); } return true; };
  if (put(stop ? null : { id, at: 0 })) say({ icon: glyph('check'), text: stop ? 'Você parou de seguir o craft' : 'Craft no cartão do jogo', value: 'Desfazer', run: () => put(before) });
}
/* o passo avança no cartão do jogo */
addEventListener('storage', e => { if (e.key === FOLLOW_KEY && ROUTE.id === 'recipes' && RECIPE_VIEW.open && !$('#side').classList.contains('shut')) openRecipe(RECIPE_VIEW.open); });

function paintRecipes() {
  const all = recipesFor(RECIPES, RECIPE_VIEW), mine = all.filter(c => c.mine), list = all.filter(c => !c.mine);
  $('#recipes').innerHTML = (MY_GUIDES.error ? panel('Meus guias', `<p class="wa">${esc(MY_GUIDES.error)} O app não troca o que está guardado.</p>`) : mine.length ? panel('Meus guias', mine.map(recipeRow).join(''), { flush: true, action: '<span class="m">só neste computador</span>' }) : '') + panel(`${plural(list.length, 'craft')} da liga`, list.map(recipeRow).join('') || '<p class="m" style="padding:14px">Nenhum craft com este filtro.</p>', { flush: true });
}
PAGES.recipes = {
  title: 'Crafts da liga',
  async need() { RECIPES ??= await readJson('crafts.json'); await Promise.all([needGuidesOfMine(), needMarket(), CHOICES || needChoices()]); },
  top: () => `${select('recipe-group', Object.entries(RECIPE_GROUPS), RECIPE_VIEW.group, { label: 'Tipo de item' })}<span class="sp"></span>${TAURI ? button('Guia de um vídeo', { icon: 'plus', id: 'guide-new' }) : ''}${seg('recipe-only', [['all', 'Todos'], ['profit', 'Com relato de venda']], RECIPE_VIEW.only)}`,
  html: () => `<p class="m">${esc(RECIPES.league)}, patch ${esc(RECIPES.patch)}. Lidos de vídeos e guias em ${dayText(RECIPES.checked)}, com o crédito em cada passo. Ninguém do app testou no jogo.</p><div id="recipes" class="stack"></div>
    ${panel('Regras que valem para todos', `<ul class="facts">${RECIPES.rules.map(r => `<li><p>${esc(r.text)}</p><small class="d">${r.sources.map(s => citeLink(s.id, s.at)).join(', ')}</small></li>`).join('')}</ul>`)}`,
  run(part) {
    paintRecipes();
    const repaint = change => { Object.assign(RECIPE_VIEW, change); closeSide(); paintRecipes(); };
    onSelect('recipe-group', Object.entries(RECIPE_GROUPS), group => repaint({ group })); onSeg('recipe-only', only => repaint({ only }));
    onPick('recipes', openRecipe, RECIPES.crafts.some(c => c.id === part) ? part : recipesFor(RECIPES, RECIPE_VIEW)[0]?.id);
    $('#guide-new')?.addEventListener('click', openMaker); showReview();
  }
};
