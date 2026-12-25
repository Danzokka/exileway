const guideOptions = () => D.stages.map(s => [s.name, stageName(s.name)]);

PAGES.tree = {
  title: 'Árvore', need: needTree,
  top: () => `<span class="m">${plural(spentPoints(), 'ponto')}</span><input class="inp xs" id="tree-q" style="width:220px;margin-left:8px" placeholder="Buscar passiva" aria-label="Buscar passiva ou efeito"><span class="m xs" id="tree-n" role="status"></span><span class="sp"></span>${D.stages.length ? `<span class="m xs">Comparar com</span>${select('tree-stage', guideOptions(), stageAt(state.treeStage)?.name || pickedStage().name, { label: 'Etapa do guia' })}` : ''}${button('Lista', { icon: 'check', kind: 'gh', data: 'id="tree-list"' })}${D.char.asc ? seg('tree-part', [['tree', 'Árvore'], ['asc', 'Ascendência']], state.treePart || 'tree') : ''}`,
  html: () => treeBox('tree-canvas', 'Árvore passiva'),
  async run() {
    const stage = stageAt(D.stages.length ? chosen('tree-stage') : ''), plan = stage ? D.tree.plans[stage.name] || [] : [], sheets = await treeSheets();
    if (!$('#tree-canvas')) return;
    const only = state.treePart === 'asc' ? D.char.asc : null, { nodes, edges } = buildPassive(only, plan, sheets), portrait = D.char.portrait?.rect || [0, 0, 1500, 1500], place = T.art.asc[D.char.asc];
    const behind = !only ? [{ img: sheets.cls, rect: portrait, x: 0, y: 0, r: 1500, alpha: .8 }, { img: sheets.center, rect: [0, 0, 2000, 2000], x: 0, y: 0, r: 2000 }] : place ? [{ img: sheets.cls, rect: portrait, x: place.x, y: place.y, r: place.r, alpha: .5 }] : [];
    const view = treeView($('#tree-canvas'), { nodes, edges, bgs: behind, sheets, describe: describePassive, focus: nodes.filter(n => n.st !== 'none') });
    onZoom(view);
    const of = st => nodes.filter(n => n.st === st), lack = of('plan'), extra = of('extra'), both = of('both');
    $('#tree-canvas-leg').innerHTML = stage ? legendDot(EDGE.on, `${both.length} iguais ao guia`) + legendDot(EDGE.plan, `${lack.length} a alocar`) + legendDot(RING.extra, `${extra.length} fora do guia`) : legendDot(EDGE.on, plural(extra.length, 'ponto alocado', 'pontos alocados'));
    const order = list => [...list].sort((a, b) => (a.kind === 'small') - (b.kind === 'small')), row = n => `<button type="button" class="nd ndi" data-node="${n.id}">${nodeSprite(n.id, n.kind === 'small' ? 28 : 34)}<span><p>${esc(n.name || (n.kind === 'jewel' ? 'Soquete de joia' : 'Passiva'))}</p><small>${esc(n.stats.slice(0, 2).join(', '))}</small></span></button>`;
    const list = () => {
      openSide(stage ? 'Diferenças para o guia' : 'Sua árvore', `${stage ? `<div class="vals"><span style="--k:var(--ac)">${glyph('k_dps')}Com essa árvore <b>${fmt(stage.dps)}</b> ${signed(pct(stage.dps, D.base.CombinedDPS), 1, '%')}</span></div>` : ''}${section('A alocar', order(lack).slice(0, 40).map(row), lack.length)}${stage ? section('Fora do guia', order(extra).slice(0, 40).map(row), extra.length) : ''}${section('Notáveis que você tem', (stage ? both : extra).filter(n => n.kind !== 'small' && n.kind !== 'jewel').map(row))}`);
      paintNodeArt($('#side'));
      $('#side').onclick = e => { const b = e.target.closest('[data-node]'); if (b) view.focus(nodes.find(n => n.id === +b.dataset.node)); };
    };
    if (innerWidth > 1180) list();
    $('#tree-list').onclick = () => { list(); $('#side button')?.focus(); };
    const again = () => { save(); go('tree'); };
    if (stage) onSelect('tree-stage', guideOptions(), k => { state.treeStage = k; again(); });
    if ($('#tree-part')) onSeg('tree-part', k => { state.treePart = k; again(); });
    $('#tree-q').oninput = e => {
      const q = e.target.value.trim().toLowerCase(), on = q.length > 2;
      nodes.forEach(n => { n.hit = on && ((n.name || '').toLowerCase().includes(q) || n.stats.some(x => x.toLowerCase().includes(q))); });
      view.setQuery(on); $('#tree-n').textContent = on ? plural(nodes.filter(n => n.hit).length, 'passiva') : '';
    };
  }
};
