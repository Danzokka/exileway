/* cartão de craft: o passo do craft da liga que a pessoa segue. Quem avança é ela: o app não julga se o passo deu certo */
const RECIPE_CARD = { crafts: null, mine: null };
/* sem a base, o cartão continua com as rotas do app */
async function needRecipeCard() {
  const follow = readFollow(); if (!follow) return;
  try {
    if (isMyGuide(follow.id)) RECIPE_CARD.mine = await window.__TAURI__.core.invoke('craft_guides', { change: null });
    else RECIPE_CARD.crafts ??= (await readContent('crafts.json')).crafts;
  } catch {}
}
needRecipeCard(); addEventListener('storage', needRecipeCard);
const cardRecipe = () => followedRecipe([...RECIPE_CARD.crafts || [], ...RECIPE_CARD.mine || []], readFollow());
function recipeBar({ recipeUndo, recipeFailed }) {
  const now = cardRecipe(), bar = (text, buttons) => `<section class="pin"><p>${text}</p><div class="acts">${buttons}</div></section>`;
  const problem = recipeFailed ? `<section class="pin"><p role="alert">${tr('recipeCard.not_kept')}</p></section>` : '';
  if (!now) return problem + (recipeUndo ? bar(tr('recipeCard.stopped'), doButton('refollow', tr('common.undo'))) : '');
  const { recipe, at } = now, total = recipe.steps.length, step = recipe.steps[at], name = `<b>${esc(recipe.title)}</b>`;
  const back = at ? doButton('recipe', tr('recipeCard.previous'), { value: at - 1 }) : '', leave = doButton('unfollow', tr('recipeCard.leave'));
  if (!step) return problem + bar(tr('recipeCard.finished', { name, stop: esc(recipe.stop) }), back + leave);
  const unknown = step.use.filter(use => recipe.names?.[use] === 'unrecognized');
  return `${problem}<section class="pin rcp"><p>${tr('recipeCard.step_of', { name, step: at + 1, total })}</p><h2>${esc(step.use.join(' · '))}</h2>${unknown.length ? `<p class="note">${glyph('warn')}${tr('recipeCard.unknown', { names: esc(LIST.format(unknown)) })}</p>` : ''}<p>${esc(step.text)}</p>
    <p><b>${tr('recipeCard.expect')}</b> ${esc(step.expect)}</p>${step.fail ? `<p><b>${tr('recipeCard.if_fails')}</b> ${esc(step.fail)}</p>` : ''}<p><b>${tr('recipeCard.risk')}</b> ${esc(step.risk)}</p><p><b>${tr('recipeCard.when_to_stop')}</b> ${esc(recipe.stop)}</p>
    <div class="acts">${doButton('recipe', at + 1 === total ? tr('recipeCard.finish') : tr('recipeCard.next'), { icon: 'check', value: at + 1 })}${back}${leave}</div></section>`;
}
function setFollow(follow, undo = null) { Object.assign(seen, { recipeFailed: !writeFollow(follow), recipeUndo: undo }); refresh(); }
Object.assign(ACTS, {
  recipe: at => setFollow({ ...readFollow(), at: +at }),
  unfollow: () => setFollow(null, readFollow()), refollow: () => setFollow(seen.recipeUndo),
  routes: () => { seen.routes = !seen.routes; refresh(); }
});
