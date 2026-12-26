/* crafts da liga, lidos de crafts.json: escolher um, ver o preço de hoje dos materiais e seguir os passos */
let RECIPES = null;
const RECIPE_VIEW = { group: 'all', only: 'all', open: '' };
const RECIPE_GROUPS = () => ['all', 'weapon', 'armour', 'amulet', 'ring', 'belt', 'other'].map(group => [group, tr(`recipes.group_${group}`)]);
const RECIPE_BUDGETS = () => ({ low: tr('recipes.budget_low'), medium: tr('recipes.budget_medium'), high: tr('recipes.budget_high'), unknown: tr('recipes.budget_unknown') });
const RECIPE_TRUST = { high: ['check', 'ok'], medium: ['', ''], low: ['warn', 'wa'] };
const RECIPE_RARITY = () => ({ normal: tr('recipes.normal'), magic: tr('recipes.magic'), rare: tr('recipes.rare') });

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
const trustTag = recipe => { const [icon, tone] = RECIPE_TRUST[recipe.confidence.level], n = recipeAuthors(recipe, RECIPES.sources).length; return tag(icon, tr('recipes.authors', { n }), tone); };
const todayPrice = name => { const q = MARKET.byName?.get(name); return q?.divine > 0 ? priceHtml(q.divine) : `<span class="m">${tr('common.no_price')}</span>`; };
const recipeRow = c => `<button type="button" class="li two rcp" data-i="${c.id}" aria-pressed="false">${itemPic(...c.base.names)}<span class="tx"><b class="b">${esc(c.title)}</b><small class="acts">${c.mine ? tag('book', tr('recipes.your_guide_by', { author: esc(c.source.author) })) : trustTag(c)}${c.mine && unknownNames(c.names) ? tag('warn', tr('recipes.unknown_names', { n: unknownNames(c.names) }), 'wa') : ''}${tag('', RECIPE_BUDGETS()[c.budget])}${c.profit ? tag('', tr('recipes.sold_tag')) : ''}</small></span></button>`;

function recipeStep(step, n, current, names) {
  const facts = [['expect', step.expect], ['fail', step.fail], ['risk', step.risk]].filter(([, text]) => text);
  return `<li class="crst"${current ? ' aria-current="step"' : ''}><header><b class="b">${tr('recipes.step', { step: n + 1 })}</b>${current ? tag('check', tr('recipes.now'), 'ok') : ''}${step.use.map(name => `<span class="acts" style="gap:6px">${coinPicOf(name)}${esc(name)}${unknownTag(names, name)}</span>`).join('')}</header><p>${esc(step.text)}</p>
    ${facts.map(([what, text]) => `<p class="m">${tr(`recipes.${what}`, { text: esc(text) })}</p>`).join('')}<p class="d">${step.sources.map(s => citeLink(s.id, s.at)).join(', ')}</p></li>`;
}
function claimHtml({ source, at, cost, sale, sample, note }) {
  const said = [cost && tr('recipes.claim_cost', { cost }), sale && tr('recipes.claim_sale', { sale }), sample && tr('recipes.claim_sample', { sample }), note].filter(Boolean).join('; ');
  return `<li><p>${esc(said)}</p><small class="d">${tr('recipes.cited', { source: citeLink(source, at), date: dayText(RECIPES.sources[source].date) })}</small></li>`;
}
function openRecipe(id) {
  const c = RECIPES.crafts.find(x => x.id === id), { base } = c; RECIPE_VIEW.open = id;
  const level = [base.itemLevel && tr('recipes.level_from', { level: base.itemLevel }), base.maxItemLevel && tr('recipes.level_to', { level: base.maxItemLevel })].filter(Boolean).join(', ');
  const list = lines => `<ul class="facts">${lines.map(line => `<li>${esc(line)}</li>`).join('')}</ul>`;
  const now = followedRecipe(RECIPES.crafts, readFollow()), on = now?.recipe === c;
  openSide('Craft', `<div class="it"><div class="pic">${itemPic(...base.names)}</div><div><h2>${esc(c.title)}</h2><p>${esc(c.goal)}</p></div></div>
    <section class="sec"><div class="acts">${trustTag(c)}${tag('', RECIPE_BUDGETS()[c.budget])}${c.mine ? tag('book', tr('recipes.your_guide')) : ''}${c.patch || c.date ? tag('', [c.patch && `patch ${esc(c.patch)}`, c.date && dayText(c.date)].filter(Boolean).join(', ')) : ''}</div><div class="acts" style="margin-top:10px">${button(tr(on ? 'recipes.unfollow' : 'recipes.follow'), { icon: on ? '' : 'check', kind: on ? '' : 'pri', id: 'recipe-follow' })}</div><p class="m" style="margin-top:8px">${on ? now.at < c.steps.length ? tr('recipes.at_step', { step: now.at + 1, total: c.steps.length, key: craftKey() }) : tr('recipes.finished') : `${tr('recipes.card_note', { key: craftKey() })}${now ? ` ${tr('recipes.follows_other', { name: esc(now.recipe.title) })}` : ''}`}</p>${c.confidence.differ ? `<p class="m" style="margin-top:8px">${tr('recipes.differ', { text: esc(c.confidence.differ) })}</p>` : ''}</section>
    ${c.mine ? `<section class="sec"><h3>${tr('recipes.origin')}</h3><p>${esc(c.source.title)}</p><p class="m">${citeLink(c.id)}, ${captionKind(c.source.captions)}. ${tr('recipes.made_by')}</p>${c.mods.length ? `<ul class="facts" style="margin-top:8px">${c.mods.map(m => `<li>${esc(m)} ${unknownTag(c.names, m)}</li>`).join('')}</ul>` : ''}<div class="acts" style="margin-top:10px">${button(tr('common.remove'), { icon: 'trash', kind: 'gh', id: 'guide-drop' })}</div></section>` : ''}
    <section class="sec"><h3>${tr('recipes.base')}</h3><p>${esc([LIST.format(base.names), RECIPE_RARITY()[base.rarity] || base.rarity, level].filter(Boolean).join(', '))}</p><p class="m">${esc(base.needs)}</p>${c.slots.map(s => `<p class="m"><b class="b">${esc(s.slot)}</b>${s.change ? `: ${esc(s.change)}` : ''}</p>`).join('')}</section>
    <section class="sec"><h3>${tr('recipes.before')}</h3>${list(c.risks)}<p style="margin-top:8px"><b class="b">${tr('recipes.stop')}</b> ${esc(c.stop)}</p></section>
    <section class="sec"><h3>${tr('recipes.materials')}<span>${tr('recipes.price_each')}</span></h3>${MARKET.error ? `<p class="wa">${esc(MARKET.error)}</p>` : ''}${c.materials.map(m => `<div class="mrow rcm">${coinPicOf(m.name)}<span>${esc(m.quantity)} × ${esc(m.name)}${m.note ? `<small class="m">${esc(m.note)}</small>` : ''}${unknownTag(c.names, m.name)}</span><b>${todayPrice(m.name)}</b></div>`).join('')}</section>
    <section class="sec"><h3>${tr('recipes.steps')}</h3><ol class="rcst">${c.steps.map((s, n) => recipeStep(s, n, on && n === now.at, c.names)).join('')}</ol></section>
    ${c.profit ? `<section class="sec"><h3>${tr('recipes.claims')}</h3><p class="m">${tr('recipes.claims_note')}</p><ul class="facts">${c.profit.claims.map(claimHtml).join('')}</ul><h3 style="margin-top:12px">${tr('recipes.losses')}</h3>${list([...c.profit.fails, ...RECIPES.profitRisks])}</section>` : ''}`);
  $('#recipe-follow').onclick = () => followRecipe(id, on); $('#guide-drop')?.addEventListener('click', () => dropGuide(id));
}

function followRecipe(id, stop) {
  const before = readFollow(), put = follow => { if (!writeFollow(follow)) return complain(tr('recipes.cannot_follow')); if (ROUTE.id === 'recipes' && RECIPE_VIEW.open) { openRecipe(RECIPE_VIEW.open); $('#recipe-follow').focus(); } return true; };
  if (put(stop ? null : { id, at: 0 })) say({ icon: glyph('check'), text: tr(stop ? 'recipes.unfollowed' : 'recipes.followed'), value: tr('common.undo'), run: () => put(before) });
}
/* o passo avança no cartão do jogo */
addEventListener('storage', e => { if (e.key === FOLLOW_KEY && ROUTE.id === 'recipes' && RECIPE_VIEW.open && !$('#side').classList.contains('shut')) openRecipe(RECIPE_VIEW.open); });

function paintRecipes() {
  const all = recipesFor(RECIPES, RECIPE_VIEW), mine = all.filter(c => c.mine), list = all.filter(c => !c.mine);
  $('#recipes').innerHTML = (MY_GUIDES.error ? panel(tr('recipes.my_guides'), `<p class="wa">${esc(MY_GUIDES.error)} ${tr('recipes.kept_safe')}</p>`) : mine.length ? panel(tr('recipes.my_guides'), mine.map(recipeRow).join(''), { flush: true, action: `<span class="m">${tr('recipes.only_here')}</span>` }) : '') + panel(tr('recipes.league_crafts', { n: list.length }), list.map(recipeRow).join('') || `<p class="m" style="padding:14px">${tr('recipes.no_match')}</p>`, { flush: true });
}
PAGES.recipes = {
  async need() { RECIPES ??= await readContent('crafts.json'); await Promise.all([needGuidesOfMine(), needMarket(), CHOICES || needChoices()]); },
  top: () => `${select('recipe-group', RECIPE_GROUPS(), RECIPE_VIEW.group, { label: tr('recipes.item_kind') })}<span class="sp"></span>${TAURI ? button(tr('recipes.from_video'), { icon: 'plus', id: 'guide-new' }) : ''}${seg('recipe-only', [['all', tr('recipes.all')], ['profit', tr('recipes.with_sale')]], RECIPE_VIEW.only)}`,
  html: () => `<p class="m">${tr('recipes.sources_note', { league: esc(RECIPES.league), patch: esc(RECIPES.patch), date: dayText(RECIPES.checked) })}</p><div id="recipes" class="stack"></div>
    ${panel(tr('recipes.rules'), `<ul class="facts">${RECIPES.rules.map(r => `<li><p>${esc(r.text)}</p><small class="d">${r.sources.map(s => citeLink(s.id, s.at)).join(', ')}</small></li>`).join('')}</ul>`)}`,
  run(part) {
    paintRecipes();
    const repaint = change => { Object.assign(RECIPE_VIEW, change); closeSide(); paintRecipes(); };
    onSelect('recipe-group', RECIPE_GROUPS(), group => repaint({ group })); onSeg('recipe-only', only => repaint({ only }));
    onPick('recipes', openRecipe, RECIPES.crafts.some(c => c.id === part) ? part : recipesFor(RECIPES, RECIPE_VIEW)[0]?.id);
    $('#guide-new')?.addEventListener('click', openMaker); showReview();
  }
};
