/* o que importa em cada área, lido de areas.json; vale para o cartão sobre o jogo e para a tela Áreas */
const AREAS = { data: null };
async function needAreaData() { AREAS.data ??= await (await fetch('areas.json')).json(); }
const NO_PLACE = {
  ask: 'O app só sabe a sua área se você permitir a leitura do log do jogo, em Configurações.',
  off: 'A leitura do log está desligada, então o app não sabe a sua área.',
  missing: 'Não consegui ler o log do jogo, então o app não sabe a sua área.',
  on: 'O log ainda não disse em que área você está.'
};
/* o que falta pegar primeiro, depois as regras, da mais específica para a mais geral */
const areaEntries = (ids, done = []) => AREAS.data.entries.filter(e => !done.includes(e.id) && e.areas.some(a => ids.includes(a)))
  .sort((a, b) => (b.kind === 'reward') - (a.kind === 'reward') || a.areas.length - b.areas.length);
/* a frase de quando não há o que mostrar */
const areaNothing = (name, ids) => AREAS.data.entries.some(e => e.areas.some(a => ids.includes(a))) ? `Você já pegou tudo o que está anotado sobre ${name}.` : `Nada anotado sobre ${name}.`;
/* `link` transforma cada fonte em markup */
function areaSources({ sources }, link = s => esc(s.site)) {
  const sites = new Map(sources.map(id => [AREAS.data.sources[id].site, AREAS.data.sources[id]]));
  return `${sites.size === 1 ? 'Só uma fonte: ' : 'Fontes: '}${LIST.format([...sites.values()].map(link))}`;
}
const areaVersion = () => `Versão ${esc(AREAS.data.version)}, conferido em ${AREAS.data.checked.split('-').reverse().join('/')}`;
