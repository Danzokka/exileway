const guideOptions = () => D.stages.map(s => [s.name, stageName(s.name)]);

PAGES.tree = {
  need: needTree,
  top: () => `<span class="m">${tr('tree.points', { n: spentPoints() })}</span>${treeSearch('tree-canvas')}<span class="sp"></span>${D.stages.length ? `<span class="m xs">${tr('tree.compare_with')}</span>${select('tree-stage', guideOptions(), stageAt(state.treeStage)?.name || pickedStage().name, { label: tr('tree.guide_stage') })}` : ''}${button(tr('tree.list'), { icon: 'check', kind: 'gh', data: 'id="tree-list"' })}${D.char.asc ? seg('tree-part', [['tree', tr('tree.part_tree')], ['asc', tr('tree.ascendancy')]], state.treePart || 'tree') : ''}`,
  html: () => treeBox('tree-canvas', tr('tree.passive_tree')),
  async run() {
    const stage = stageAt(D.stages.length ? chosen('tree-stage') : ''), plan = stage ? D.tree.plans[stage.name] || [] : [], sheets = await treeSheets();
    if (!$('#tree-canvas')) return;
    const only = state.treePart === 'asc' ? D.char.asc : null, { nodes, edges } = buildPassive(only, plan, sheets), portrait = D.char.portrait?.rect || [0, 0, 1500, 1500], place = T.art.asc[D.char.asc];
    const behind = !only ? [{ img: sheets.cls, rect: portrait, x: 0, y: 0, r: 1500, alpha: .8 }, { img: sheets.center, rect: [0, 0, 2000, 2000], x: 0, y: 0, r: 2000 }] : place ? [{ img: sheets.cls, rect: portrait, x: place.x, y: place.y, r: place.r, alpha: .5 }] : [];
    const view = treeView($('#tree-canvas'), { nodes, edges, bgs: behind, sheets, describe: describePassive, focus: nodes.filter(n => n.st !== 'none') });
    onZoom(view);
    const of = st => nodes.filter(n => n.st === st), lack = of('plan'), extra = of('extra'), both = of('both');
    $('#tree-canvas-leg').innerHTML = stage ? legendDot('on', tr('tree.same', { n: both.length })) + legendDot('plan', tr('tree.lacking', { count: lack.length })) + legendDot('extra', tr('tree.extra', { count: extra.length })) : legendDot('on', tr('tree.allocated', { n: extra.length }));
    const order = list => [...list].sort((a, b) => (a.kind === 'small') - (b.kind === 'small')), row = n => `<button type="button" class="nd ndi" data-node="${n.id}">${nodeSprite(n.id, n.kind === 'small' ? 28 : 34)}<span><p>${esc(n.name || tr(n.kind === 'jewel' ? 'tree.jewel_socket' : 'tree.passive'))}</p><small>${esc(n.stats.slice(0, 2).join(', '))}</small></span></button>`;
    const list = () => {
      openSide(tr(stage ? 'tree.differences' : 'tree.yours'), `${stage ? `<div class="vals"><span style="--k:var(--ac)">${glyph('k_dps')}${tr('tree.with_this', { dps: fmt(stage.dps), change: signed(pct(stage.dps, D.base.CombinedDPS), 1, '%') })}</span></div>` : ''}${section(tr('tree.to_allocate'), order(lack).slice(0, 40).map(row), lack.length)}${stage ? section(tr('tree.outside'), order(extra).slice(0, 40).map(row), extra.length) : ''}${section(tr('tree.notables'), (stage ? both : extra).filter(n => n.kind !== 'small' && n.kind !== 'jewel').map(row))}`);
      paintNodeArt($('#side'));
      $('#side').onclick = e => { const b = e.target.closest('[data-node]'); if (b) view.focus(nodes.find(n => n.id === +b.dataset.node)); };
    };
    if (innerWidth > 1180) list();
    $('#tree-list').onclick = () => { list(); $('#side button')?.focus(); };
    const again = () => { save(); go('tree'); };
    if (stage) onSelect('tree-stage', guideOptions(), k => { state.treeStage = k; again(); });
    if ($('#tree-part')) onSeg('tree-part', k => { state.treePart = k; again(); });
  }
};
