/* o que um passo de craft mudou e quanto a sequência custou, para o cartão e para a tela Crafts */
const RARITY_WORDS = () => ({ normal: tr('craftSteps.normal'), magic: tr('craftSteps.magic'), rare: tr('craftSteps.rare') });
const rarityWord = name => RARITY_WORDS()[name] || esc(name);
const stepLine = (icon, what, text) => [icon, tr(`craftSteps.${what}`), text, what];
/* cada linha com o ícone, a palavra que diz o que houve, o texto pronto e o código do que houve */
const stepLines = d => [
  ...d.rarity ? [stepLine('swap', 'changed', tr('craftSteps.rarity', { from: rarityWord(d.rarity[0]), to: rarityWord(d.rarity[1]) }))] : [],
  ...d.gone.map(line => stepLine('minus', 'gone', esc(line))), ...d.came.map(line => stepLine('plus', 'came', esc(line))),
  ...d.changed.map(([from, to]) => stepLine('swap', 'changed', `${esc(from)} → ${esc(to)}`)), ...d.fractured.map(line => stepLine('lock', 'fractured', esc(line))),
  ...d.sockets ? [stepLine('swap', 'changed', tr('craftSteps.sockets', { counts: d.sockets.join(' → ') }))] : []
];
/* o que não tem preço, ou não se sabe qual foi, fica fora do total e aparece ao lado dele */
function spentOn(steps) {
  const coins = steps.flatMap(s => s.used);
  return { total: coins.reduce((n, c) => n + (c.divine || 0) * c.count, 0), priced: coins.some(c => c.divine != null), unpriced: [...new Set(coins.filter(c => c.divine == null).map(c => c.name))], unknown: steps.filter(s => !s.used.length).length };
}
function missingText({ unpriced, unknown }) {
  const first = unpriced.length ? tr('craftSteps.unpriced', { names: LIST.format(unpriced) }) : '', second = unknown ? tr('craftSteps.untold', { n: unknown }) : '';
  return first && second ? tr('craftSteps.both', { first, second }) : first || second;
}
