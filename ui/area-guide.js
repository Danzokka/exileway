/* o que importa em cada área, lido de areas.json; vale para o cartão sobre o jogo e para a tela Áreas */
const AREAS = { data: null };
async function needAreaData() { AREAS.data ??= await readContent('areas.json'); }
const noPlace = state => tr(`areaGuide.place_${state}`);
/* o que falta pegar primeiro, depois as regras, da mais específica para a mais geral */
const areaEntries = (ids, done = []) => AREAS.data.entries.filter(e => !done.includes(e.id) && e.areas.some(a => ids.includes(a)))
  .sort((a, b) => (b.kind === 'reward') - (a.kind === 'reward') || a.areas.length - b.areas.length);
/* a frase de quando não há o que mostrar */
const areaNothing = (name, ids) => tr(AREAS.data.entries.some(e => e.areas.some(a => ids.includes(a))) ? 'areaGuide.all_taken' : 'areaGuide.nothing', { name });
/* `link` transforma cada fonte em markup */
function areaSources({ sources }, link = s => esc(s.site)) {
  const sites = new Map(sources.map(id => [AREAS.data.sources[id].site, AREAS.data.sources[id]]));
  return tr(sites.size === 1 ? 'areaGuide.one_source' : 'areaGuide.sources', { sites: LIST.format([...sites.values()].map(link)) });
}
const areaVersion = () => tr('areaGuide.version', { version: esc(AREAS.data.version), date: new Date(`${AREAS.data.checked}T00:00`).toLocaleDateString(locale()) });
