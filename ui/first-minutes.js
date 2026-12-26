/* a primeira abertura: o personagem de exemplo e o guia que leva até o primeiro número medido */
const OWN_BUILD_KEY = 'exileway-own-build', TOUR_KEY = 'exileway-tour-done';
/* o Rust troca de pasta e a página recarrega, para nada do exemplo ficar na memória dos dados da pessoa, nem o contrário */
function reopen() { history.replaceState(null, '', location.pathname); location.reload(); }
async function enterExample() {
  if (LIVE_ENGINE.collecting) return say({ icon: glyph('k_clock'), text: tr('shell.wait_measure') });
  // shortcut: o nome fica no idioma de quando o exemplo abriu; trocar junto quando der para renomear um build
  try { await api.useExample(tr('example.name')); sessionStorage.clear(); sessionStorage.setItem(EXAMPLE_KEY, '1'); } catch (e) { return complain(e); }
  reopen();
}
/* `own` é o personagem que a pessoa acabou de trazer, para medir assim que os dados dela voltarem */
async function leaveExample(own = '') {
  try { await api.useExample(null); } catch (e) { return complain(e); }
  sessionStorage.clear(); if (own) sessionStorage.setItem(OWN_BUILD_KEY, own);
  reopen();
}
const exampleOffer = () => button(tr('example.see'), { icon: 'k_node', id: 'see-example' });
function measureOwn() {
  const own = sessionStorage.getItem(OWN_BUILD_KEY); if (!own) return;
  sessionStorage.removeItem(OWN_BUILD_KEY); $(`#builds [data-name="${CSS.escape(own)}"]`)?.click();
}
async function openExample() {
  $('#app').classList.add('blank'); $('#top').innerHTML = `<h1>${tr('example.name')}</h1>`;
  $('#page').innerHTML = `<div class="void first"><h2>${tr('example.measuring')}</h2><p>${tr('example.measuring_note')}</p><p id="wait" role="status">${tr('settings.measuring')}${meter(0)}</p></div>`;
  TOUR.welcomed = true; await recollect(); if (D) return;
  $('#page').innerHTML = empty(tr('example.failed'), tr('example.failed_note'), `<div class="acts">${button(tr('example.again'), { icon: 'refresh', kind: 'pri', id: 'example-again' })}${button(tr('example.leave'), { id: 'example-leave' })}</div>`);
  $('#example-again').onclick = openExample; $('#example-leave').onclick = () => leaveExample();
}
function paintExample() {
  const box = $('#example-bar'); box.hidden = !IN_EXAMPLE; if (!IN_EXAMPLE) return;
  box.setAttribute('aria-label', tr('example.name'));
  box.innerHTML = `${navIcon('character')}<span><b>${tr('example.name')}</b><small>${tr('example.note')}</small></span><div class="acts">${button(tr('example.leave'), { icon: 'import', id: 'example-out' })}</div>`;
  $('#example-out').onclick = () => leaveExample();
}

/* `at` é o passo na tela; `welcomed` diz que a pessoa chegou pelas boas-vindas, e não com um personagem já em uso */
const TOUR = { steps: [], at: -1, welcomed: false, aimed: '', html: '' };
const tourId = () => TOUR.steps[TOUR.at];
// sem onde guardar que já terminou, o guia não insiste
const tourDone = () => { try { return !!localStorage.getItem(TOUR_KEY); } catch { return true; } };
const keepTourDone = () => { try { localStorage.setItem(TOUR_KEY, '1'); } catch {} };
/* só na primeira vez: quem já mediu um personagem tem `labOf` guardado */
const tourDue = () => TOUR.welcomed && !state.labOf && !tourDone();
/* a melhor mudança ainda desligada, de preferência uma que mexe no DPS */
function tourChange() {
  const off = D.path.map(p => p.action).filter(i => D.actions[i]?.apply && !actionOn(i));
  return off.find(i => D.actions[i].effects.some(e => e.stat === 'CombinedDPS')) ?? off[0];
}
/* a tela, o que ganha contorno e o nome dele */
const TOUR_AT = { limits: ['character', '#next-pan', 'character.improve'], defence: ['character', '#defence-pan', 'character.defence'], change: ['lab', '#lab-acts', 'lab.ready'], result: ['lab', '#lab-side', 'lab.result'], own: [] };
function startTour() {
  const change = tourChange() != null || LAB.result;
  TOUR.steps = [D.path.length ? 'limits' : 'defence', ...change ? ['change', 'result'] : [], ...IN_EXAMPLE ? ['own'] : []];
  Object.assign(TOUR, { at: 0, aimed: '', html: '' }); go(TOUR_AT[tourId()][0]);
}
function endTour() { keepTourDone(); TOUR.at = -1; const held = $('#tour').contains(document.activeElement); syncTour(); if (held) $('#page').focus(); }
/* o número que mudou: DPS ou, quando a mudança é só de defesa, a vida efetiva */
function tourResult(now) {
  const stat = ['CombinedDPS', 'TotalEHP'].find(k => Math.round(now[k]) !== Math.round(D.base[k])); const panel = tr('lab.result'); if (!stat) return tr('tour.result_same', { panel });
  return tr('tour.result_note', { panel, stat: stat === 'TotalEHP' ? tr('common.ehp') : measureName(), from: Math.round(D.base[stat]), to: Math.round(now[stat]), by: `${sgn(pct(now[stat], D.base[stat]), 1)}%` });
}
/* o resultado leva ao passo dele, e desligar a mudança volta */
function followResult() {
  if (tourId() === 'change' && LAB.result) TOUR.at++; else if (tourId() === 'result' && !LAB.result) TOUR.at--;
  if (tourId() === 'result') keepTourDone();
}
function tourHtml(id, there) {
  const last = TOUR.at === TOUR.steps.length - 1, [page, , panel] = TOUR_AT[id];
  const next = !there ? tr('tour.go', { page: tr(`nav.${page}`) }) : tr({ change: 'tour.turn_on', own: 'example.leave' }[id] || (last ? 'tour.finish' : 'tour.next'));
  return `${glyph('k_node')}<span><b>${tr(`tour.${id}`)}</b><small>${id === 'result' ? tourResult(LAB.result) : tr(`tour.${id}_note`, { panel: panel && tr(panel) })}</small></span><div class="acts"><span class="m">${tr('tour.step', { n: TOUR.at + 1, of: TOUR.steps.length })}</span>${last && id !== 'own' ? '' : button(tr(id === 'own' ? 'tour.stay' : 'tour.skip'), { kind: 'gh', id: 'tour-skip' })}${button(next, { kind: 'pri', id: 'tour-next' })}</div>`;
}
function nextTour(there) {
  const id = tourId(), [page] = TOUR_AT[id];
  if (!there) return go(page);
  if (id === 'change') return $(`#lab-acts [data-a="${tourChange()}"]`)?.click();
  if (id === 'own') { endTour(); return leaveExample(); }
  if (TOUR.at === TOUR.steps.length - 1) return endTour();
  TOUR.at++; const to = TOUR_AT[tourId()][0]; if (to && to !== ROUTE.id) go(to); else syncTour();
}
/* chamado a cada tela pintada e a cada medição do E se; só escreve quando algo muda, para o leitor de tela não repetir */
function syncTour() {
  const box = $('#tour'), on = TOUR.at >= 0 && !!D; box.hidden = !on;
  $$('.aim').forEach(e => e.classList.remove('aim')); if (!on) { TOUR.html = ''; return; }
  followResult();
  const id = tourId(), [page, target] = TOUR_AT[id], there = !page || page === ROUTE.id, html = tourHtml(id, there), aim = there && target && $(target);
  if (html !== TOUR.html) {
    const held = $('#tour').contains(document.activeElement);
    TOUR.html = html; box.setAttribute('aria-label', tr('tour.title')); box.innerHTML = html;
    $('#tour-next').onclick = () => nextTour(there); if ($('#tour-skip')) $('#tour-skip').onclick = endTour;
    if (held) $('#tour-next').focus();
  }
  if (!aim) return;
  aim.classList.add('aim');
  if (TOUR.aimed === id) return;
  TOUR.aimed = id;
  // a tela recém-pintada só acerta a altura no quadro seguinte
  requestAnimationFrame(() => requestAnimationFrame(() => aim.scrollIntoView({ block: aim.offsetHeight > $('#page').clientHeight ? 'start' : 'nearest' })));
}
