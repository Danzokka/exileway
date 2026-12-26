/* cartão de craft: o que mudou desde a leitura anterior, com a moeda e o gasto até aqui */
const MOST_LINES = 5, MOST_COINS = 4;
const divText = (divine, prices) => prices?.exalted ? priceText(divine, prices) : `${fmt(divine, 3)} div`;
const sinceText = at => { const n = minutes(at / 1000); return n < 1 ? tr('craftDiff.now') : n < 60 ? tr('craftDiff.minutes_ago', { count: n }) : n < 1440 ? tr('craftDiff.hours_ago', { count: Math.round(n / 60) }) : tr('craftDiff.days_ago', { count: Math.round(n / 1440) }); };
const isTwin = (a, b) => ['name', 'base', 'level', 'rarity'].every(k => a[k] === b[k]) && String(a.mods) === String(b.mods);
/* o item da rota fixada, quando a pergunta dela já é a mesma que a daqui */
const routeTwin = ({ pin, track }) => pin?.match === 'maybe' ? track?.ask?.find(c => isTwin(c.item, pin.pinned.item)) : null;

/* a diferença e a conta da rota não cabem juntas sem esconder os passos: uma abre no lugar da outra */
const hasStep = ({ track }) => !!track?.track?.steps.length;
const foldBar = (label, what = 'fold') => `<div class="acts fold">${doButton(what, label)}</div>`;
function lastStep({ track: { track } }, prices) {
  const step = track.steps.at(-1), lines = stepLines(track.diffs.at(-1)), rest = lines.length - MOST_LINES, { effect } = step, spent = spentOn(track.steps), missing = missingText(spent);
  const names = step.options.slice(0, MOST_COINS), used = step.used.map(c => `<b>${esc(c.name)}</b>${c.count > 1 ? ` × ${fmt(c.count)}` : ''}, ${c.divine == null ? tr('common.no_price') : divText(c.divine * c.count, prices)}`).join('; ');
  const coins = used ? `<p>${step.guessed ? tr('craftDiff.guessed', { coins: used }) : used}</p>`
    : names.length ? `<p>${tr(step.options.length > names.length ? 'craftDiff.which_more' : 'craftDiff.which')}</p>` : `<p>${tr('craftDiff.none_explains')}</p>`;
  const total = spent.priced ? divText(spent.total, prices) : '—', n = track.steps.length;
  return `<section class="pin dif"><p><b>${tr('craftDiff.since')}</b> ${effect ? gains(effect) || tr('craftDiff.no_change') : tr('craftDiff.not_measured')}.${effect && effect.level[0] !== effect.level[1] ? ` ${tr('craftDiff.level', { levels: effect.level.join(' → ') })}` : ''}</p>
    <ul>${lines.slice(0, MOST_LINES).map(([icon, word, text]) => `<li class="${icon}">${glyph(icon)}<b>${word}</b><span>${text}</span></li>`).join('')}${rest > 0 ? `<li><span></span><span></span><span class="d">${tr('craftDiff.more', { count: rest })}</span></li>` : ''}</ul>${coins}
    ${used || !names.length ? '' : `<div class="acts">${names.map(c => doButton('coin', esc(c.name), { value: c.name })).join('')}</div>`}
    <div class="acts end"><span>${missing ? tr('craftDiff.spent_missing', { n, total, missing: esc(missing) }) : tr('craftDiff.spent', { n, total })}</span>${doButton('split', tr('craftDiff.other_item'))}</div></section>`;
}
function trackBar(view) {
  const { track, trackUndo, trackFailed } = view, problem = track?.error || trackFailed;
  if (!track) return '';
  const failure = problem ? `<section class="pin"><p>${esc(errorText(problem))}</p></section>` : '';
  const back = trackUndo ? `<section class="pin"><p>${tr('craftDiff.own_track')}</p><div class="acts">${doButton('rejoin', tr('common.undo'))}</div></section>` : '';
  // quem já disse que não é o da rota não precisa dizer de novo
  const left = track.ask?.filter(c => view.pin?.match !== 'other' || !isTwin(c.item, view.pin.pinned.item)), ask = left?.length ? left : track.ask;
  if (ask?.length && !routeTwin(view)) {
    const [first] = ask, one = ask.length === 1, choices = ask.map(c => doButton('link', one ? tr('craftDiff.same') : `${esc(c.item.name)}, ${sinceText(c.at)}`, { value: c.id }));
    return `${failure}<section class="pin"><p>${one ? tr('craftDiff.looks_like', { name: esc(first.item.name), when: sinceText(first.at) }) : tr('craftDiff.looks_like_many')}</p><div class="acts">${choices.join('')}${doButton('fresh', one ? tr('craftDiff.not_same') : tr('craftDiff.none_of_them'))}</div></section>`;
  }
  return failure + back + (!hasStep(view) ? '' : view.costs ? foldBar(tr('craftDiff.what_changed')) : lastStep(view, view.item.prices));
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
