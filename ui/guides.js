/* atlas recommendations and community references, both read from recommendations.json */
const goalName = goal => tr(`guides.goal_${goal}`);

/* points of a variant that still exist, what is gone and what no longer connects to the start */
function variantRoute(variant, atlas) {
  const nodes = new Map(atlas.filter(n => n.t === variant.tree).map(n => [n.id, n])), reached = new Set([...nodes.values()].filter(n => n.n.endsWith(' Start')).map(n => n.id));
  const touches = id => [...reached].some(r => nodes.get(r).c.includes(id) || nodes.get(id).c.includes(r));
  const gone = [], loose = [];
  const stages = variant.stages.map(stage => ({ ...stage, nodes: stage.nodes.filter(id => {
    if (!nodes.has(id)) { gone.push(id); return false; }
    if (!touches(id)) loose.push(id);
    reached.add(id); return true;
  }).map(id => nodes.get(id)) }));
  return { stages, order: stages.flatMap(s => s.nodes.map(n => n.id)), gone, loose };
}
/* why a recommendation cannot ship; an empty list means it can */
function variantProblems(variant, { sources }, atlas) {
  const { gone, loose, order } = variantRoute(variant, atlas), problems = [];
  if (!variant.version || !variant.checked) problems.push('no game version or date');
  if (!order.length) problems.push('no points');
  if (new Set(order).size !== order.length) problems.push('repeated point');
  gone.forEach(id => problems.push(`missing point ${id}`));
  loose.forEach(id => problems.push(`disconnected point ${id}`));
  variant.stages.forEach(s => {
    if (!s.why) problems.push(`no reason: ${s.title}`);
    if (!s.sources?.length) problems.push(`no source: ${s.title}`);
    s.sources?.forEach(id => { if (sources[id]?.checked !== 'read' || !httpsUrl(sources[id].url)) problems.push(`source not read: ${id}`); });
  });
  return problems;
}

const dayText = iso => new Date(`${iso}T00:00`).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
const olderPatch = source => !!source.patch && !source.patch.startsWith('1.');
const sourceRow = id => sourceFace(R.sources[id]);
function sourceFace(s) {
  const video = s.kind === 'video';
  const facts = [s.author ? `${s.author}${video ? '' : `, ${s.site}`}` : s.site, s.patch ? `patch ${s.patch}` : tr('guides.no_patch'), s.date ? dayText(s.date) : tr('guides.no_date'), s.checked === 'title' && tr('guides.title_only')].filter(Boolean);
  return extLink(s.url, `<p>${esc(s.title)}</p><small>${esc(facts.join(' · '))}</small><span class="acts">${tag('', tr(video ? 'guides.video' : 'guides.guide'))}${olderPatch(s) ? tag('warn', tr('guides.old_patch'), 'wa') : ''}</span>`, 'class="nd"');
}

const variantOptions = () => R.variants.map(v => [v.id, v.name, { group: goalName(v.goal) }]);
function variantSheet(variant, { stages, order, gone, loose }) {
  const cited = [...new Set(stages.flatMap(s => s.sources))]; let at = 0;
  return `<section class="sec">${select('atlas-goal', variantOptions(), variant.id, { label: tr('guides.goal'), full: true })}<p class="m" style="margin-top:10px">${esc(variant.note)}</p>
      <p class="d" style="margin-top:6px">${tr('guides.for_version', { version: esc(variant.version), date: dayText(variant.checked) })}</p>
      ${gone.length || loose.length ? `<div class="note">${tag('warn', gone.length ? tr('guides.outdated_gone', { n: gone.length }) : tr('guides.outdated'), 'wa')}</div>` : ''}
      ${variant.tree === 'Generic' ? `<div class="note">${tag('warn', tr('guides.no_refund'), 'wa')}</div>` : ''}
      <div id="atlas-use" style="margin-top:12px">${button(tr('guides.use_plan', { n: order.length }), { icon: 'check', kind: 'pri' })}</div></section>`
    + stages.map(s => `<section class="sec"><h3>${esc(s.title)}<span>${tr('guides.points', { n: s.nodes.length })}</span></h3><p class="m">${esc(s.why)}</p>
      ${s.nodes.map(n => `<button type="button" class="nd ndi" data-node="${n.id}"><i class="spr"></i><span><p>${++at}. ${esc(n.n)}</p><small>${esc(n.s.join(', '))}</small></span></button>`).join('')}
      <p class="d" style="margin-top:6px">${tr(s.sources.length === 1 ? 'guides.one_source' : 'guides.sources', { list: s.sources.map(id => { const { url, site } = R.sources[id]; return extLink(url, olderPatch(R.sources[id]) ? tr('guides.site_old', { site: esc(site) }) : esc(site)); }).join(', ') })}</p></section>`).join('')
    + `<section class="sec"><h3>${tr('guides.all_sources')}</h3>${cited.map(sourceRow).join('')}</section>`;
}

const referencesButton = () => button(tr('guides.community'), { icon: 'book', kind: 'gh', data: 'data-references' });
async function openReferences() {
  await needGuides();
  openSide(tr('guides.community'), `<section class="sec"><p class="m">${tr('guides.community_note')}</p></section>${R.references.map(r => `<section class="sec"><h3>${goalName(r.goal)}</h3>${r.sources.map(sourceRow).join('')}</section>`).join('')}`);
  $('#side a').focus();
}
document.addEventListener('click', e => { if (e.target.closest('[data-references]')) openReferences().catch(complain); });
