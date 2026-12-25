/* o que um passo de craft mudou e quanto a sequência custou, para o cartão e para a tela Crafts */
const RARITY_WORDS = { normal: 'normal', magic: 'mágico', rare: 'raro' };
/* cada linha com o ícone, a palavra que diz o que houve e o texto pronto */
const stepLines = d => [
  ...d.rarity ? [['swap', 'mudou', `de ${RARITY_WORDS[d.rarity[0]] || esc(d.rarity[0])} para ${RARITY_WORDS[d.rarity[1]] || esc(d.rarity[1])}`]] : [],
  ...d.gone.map(line => ['minus', 'saiu', esc(line)]), ...d.came.map(line => ['plus', 'entrou', esc(line)]),
  ...d.changed.map(([from, to]) => ['swap', 'mudou', `${esc(from)} → ${esc(to)}`]), ...d.fractured.map(line => ['lock', 'fraturou', esc(line)]),
  ...d.sockets ? [['swap', 'mudou', `soquetes: ${d.sockets.join(' → ')}`]] : []
];
/* o que não tem preço, ou não se sabe qual foi, fica fora do total e aparece ao lado dele */
function spentOn(steps) {
  const coins = steps.flatMap(s => s.used);
  return { total: coins.reduce((n, c) => n + (c.divine || 0) * c.count, 0), priced: coins.some(c => c.divine != null), unpriced: [...new Set(coins.filter(c => c.divine == null).map(c => c.name))], unknown: steps.filter(s => !s.used.length).length };
}
const missingText = ({ unpriced, unknown }) => [unpriced.length && `${LIST.format(unpriced)} sem preço`, unknown && `${fmt(unknown)} ${unknown === 1 ? 'passo' : 'passos'} sem moeda informada`].filter(Boolean).join(' e ');
