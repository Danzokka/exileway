/* cartão de craft: o que mudou desde a leitura anterior, com a moeda e o gasto até aqui */
const MOST_LINES = 5, MOST_COINS = 4;
const divText = (divine, prices) => prices?.exalted ? priceText(divine, prices) : `${fmt(divine, 3)} div`;
const sinceText = at => { const n = minutes(at / 1000); return n < 1 ? 'agora' : n < 60 ? `há ${n} min` : n < 1440 ? `há ${Math.round(n / 60)} h` : `há ${Math.round(n / 1440)} d`; };
const isTwin = (a, b) => ['name', 'base', 'level', 'rarity'].every(k => a[k] === b[k]) && String(a.mods) === String(b.mods);
/* o item da rota fixada, quando a pergunta dela já é a mesma que a daqui */
const routeTwin = ({ pin, track }) => pin?.match === 'maybe' ? track?.ask?.find(c => isTwin(c.item, pin.pinned.item)) : null;

/* a diferença e a conta da rota não cabem juntas sem esconder os passos: uma abre no lugar da outra */
const hasStep = ({ track }) => !!track?.track?.steps.length;
const foldBar = (label, what = 'fold') => `<div class="acts fold">${doButton(what, label)}</div>`;
function lastStep({ track: { track } }, prices) {
  const step = track.steps.at(-1), lines = stepLines(track.diffs.at(-1)), rest = lines.length - MOST_LINES, { effect } = step, spent = spentOn(track.steps), missing = missingText(spent);
  const names = step.options.slice(0, MOST_COINS), used = step.used.map(c => `<b>${esc(c.name)}</b>${c.count > 1 ? ` × ${fmt(c.count)}` : ''}, ${c.divine == null ? 'sem preço' : divText(c.divine * c.count, prices)}`).join('; ');
  const coins = used ? `<p>${used}${step.guessed ? '. Pela mudança, só ela explica. Se foi outra, corrija em Crafts, no app.' : ''}</p>`
    : names.length ? `<p>Qual moeda você usou?${step.options.length > names.length ? ' Há outras em Crafts, no app.' : ''}</p>` : '<p>Nenhuma moeda sozinha explica a mudança. Diga quais usou em Crafts, no app.</p>';
  return `<section class="pin dif"><p><b>Desde a leitura anterior.</b> ${effect ? gains(effect) || 'Não muda o personagem' : 'O motor não mediu a diferença'}${effect && effect.level[0] !== effect.level[1] ? `. Nível exigido: ${effect.level.join(' → ')}` : ''}.</p>
    <ul>${lines.slice(0, MOST_LINES).map(([icon, word, text]) => `<li class="${word}">${glyph(icon)}<b>${word}</b><span>${text}</span></li>`).join('')}${rest > 0 ? `<li><span></span><span></span><span class="d">e mais ${fmt(rest)}</span></li>` : ''}</ul>${coins}
    ${used || !names.length ? '' : `<div class="acts">${names.map(c => doButton('coin', esc(c.name), { value: c.name })).join('')}</div>`}
    <div class="acts end"><span>Gasto em ${track.steps.length === 1 ? '1 passo' : `${fmt(track.steps.length)} passos`}: <b>${spent.priced ? divText(spent.total, prices) : '—'}</b>${missing && `. Falta: ${esc(missing)}`}</span>${doButton('split', 'É outro item')}</div></section>`;
}
function trackBar(view) {
  const { track, trackUndo, trackFailed } = view, problem = track?.error || trackFailed;
  if (!track) return '';
  const failure = problem ? `<section class="pin"><p>${esc(errorText(problem))}</p></section>` : '';
  const back = trackUndo ? `<section class="pin"><p>Este item agora tem a própria sequência.</p><div class="acts">${doButton('rejoin', 'Desfazer')}</div></section>` : '';
  // quem já disse que não é o da rota não precisa dizer de novo
  const left = track.ask?.filter(c => view.pin?.match !== 'other' || !isTwin(c.item, view.pin.pinned.item)), ask = left?.length ? left : track.ask;
  if (ask?.length && !routeTwin(view)) {
    const [first] = ask, one = ask.length === 1, choices = ask.map(c => doButton('link', one ? 'É o mesmo' : `${esc(c.item.name)}, ${sinceText(c.at)}`, { value: c.id }));
    return `${failure}<section class="pin"><p>${one ? `Parece um item que você já leu: <b>${esc(first.item.name)}</b>, ${sinceText(first.at)}. É o mesmo?` : 'Parece um destes, que você já leu. Qual é?'}</p><div class="acts">${choices.join('')}${doButton('fresh', one ? 'Não é' : 'Nenhum deles')}</div></section>`;
  }
  return failure + back + (!hasStep(view) ? '' : view.costs ? foldBar('O que mudou no item') : lastStep(view, view.item.prices));
}

async function changeTrack(change, undo = null) {
  const view = seen;
  try { Object.assign(view, { track: await core.invoke('craft_history', { text: view.text, item: view.item, change }), trackUndo: undo, trackFailed: null }); }
  catch (e) { view.trackFailed = e; }
  if (seen === view) refresh();
}
async function startTrack() {
  await changeTrack('new');
  const { track } = seen.track || {};
  if (track && !seen.trackFailed) { seen.trackUndo = { drop: track.id }; refresh(); }
}
/* a resposta à pergunta da rota vale também para a sequência, sem perguntar duas vezes */
async function answerRoute(answer) {
  const view = seen, twin = routeTwin(view), alone = view.track?.ask?.length === 1;
  await changePin(answer);
  if (seen !== view || !twin || view.failed) return;
  if (answer === 'same') await changeTrack({ link: twin.id }); else if (alone) await startTrack();
}
Object.assign(ACTS, {
  same: () => answerRoute('same'), other: () => answerRoute('other'),
  fold: () => { seen.costs = !seen.costs; refresh(); },
  link: id => changeTrack({ link: +id }), fresh: startTrack, rejoin: () => changeTrack(seen.trackUndo),
  coin: name => { const { id, steps } = seen.track.track; return changeTrack({ use: { id, at: steps.at(-1).at, coins: [[name, 1]] } }); },
  split: () => { const { diffs, ...track } = seen.track.track, { at } = track.steps.at(-1); return changeTrack({ split: { id: track.id, at } }, { restore: { track, from: at } }); }
});
