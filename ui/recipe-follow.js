/* o craft da liga que a pessoa segue, dividido entre a tela e o cartão sobre o jogo, que são da mesma origem */
const FOLLOW_KEY = 'exileway-recipe';
function readFollow() {
  try { const { id, at } = JSON.parse(localStorage.getItem(FOLLOW_KEY)); return id && Number.isInteger(at) && at >= 0 ? { id, at } : null; } catch { return null; }
}
function writeFollow(follow) {
  try { if (follow) localStorage.setItem(FOLLOW_KEY, JSON.stringify(follow)); else localStorage.removeItem(FOLLOW_KEY); return true; } catch { return false; }
}
/* o craft seguido e o passo; nulo quando nada é seguido ou o craft saiu da base. Em `at` igual ao total, acabou */
function followedRecipe(crafts, follow) {
  const recipe = follow && crafts.find(c => c.id === follow.id);
  return recipe ? { recipe, at: Math.min(follow.at, recipe.steps.length) } : null;
}
