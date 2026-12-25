const ATLAS_NAMES = { Generic: 'Geral' };
const atlasTrees = () => [...new Set(A.map(n => n.t))].sort((a, b) => (b === 'Generic') - (a === 'Generic') || a.localeCompare(b)).map(t => [t, ATLAS_NAMES[t] || t]);
const atlasPlan = () => state.atlasPlans[state.atlasTree] || (state.atlasTree === 'Generic' ? variantRoute(R.variants.find(v => v.id === 'currency'), A).order : []);

PAGES.atlas = {
  title: 'Atlas', need: needAtlas,
  top: () => `${select('atlas-tree', atlasTrees(), state.atlasTree, { label: 'Árvore do atlas' })}<span class="m t2">${state.atlasTree === 'Generic' && !state.atlasPlans.Generic ? 'Sugestão para juntar moeda' : 'Seu plano'}</span>${treeSearch('atlas-canvas')}<span class="sp"></span>${button('Recomendações', { icon: 'book', kind: 'gh', data: 'id="atlas-guide"' })}${button('Notas', { icon: 'edit', kind: 'gh', data: 'data-go="areas"' })}${button('Lista', { icon: 'check', kind: 'gh', data: 'id="atlas-list"' })}${button('Limpar', { icon: 'trash', kind: 'gh', data: 'id="atlas-clear"' })}`,
  html: () => treeBox('atlas-canvas', 'Árvore do atlas', { legend: legendDot('on', 'feito') + legendDot('next', 'próximo') + legendDot('plan', 'depois'), act: 'põe ou tira do plano' }),
  async run(part) {
    const [sheet, frames] = await Promise.all([loadImg('img/atlas.webp'), loadImg('img/tree/frame.webp')]), art = T.art.sprites['frame.webp'];
    if (!$('#atlas-canvas')) return;
    const sheets = { icons: sheet, iconsDim: sheet && dimmed(sheet), frames, framesDim: frames && dimmed(frames, .35) }, SIZES = { keystone: [52, 76], notable: [40, 60] };
    const nodes = A.filter(n => n.t === state.atlasTree).map(n => { const [ir, fr] = SIZES[n.k] || [28, 41]; return { id: n.id, x: n.x, y: n.y, ir, fr, kind: n.k, name: n.n, stats: n.s, icon: n.i }; }), byId = new Map(nodes.map(n => [n.id, n]));
    const edges = A.filter(n => byId.has(n.id)).flatMap(n => n.c.filter(c => byId.has(c) && n.id < c).map(c => ({ a: byId.get(n.id), b: byId.get(c) })));
    let plan = atlasPlan().filter(id => byId.has(id)), done = new Set(state.atlasDone);
    const paint = () => {
      const next = plan.find(id => !done.has(id)), order = new Map(plan.map((id, i) => [id, i]));
      nodes.forEach(n => { const planned = order.has(n.id); n.on = planned && done.has(n.id); n.mark = !planned || n.on ? null : n.id === next ? 'next' : 'plan'; n.frame = art[n.kind === 'small' ? `PSSkillFrame${n.on ? 'Active' : ''}` : `${n.kind === 'keystone' ? 'KeystoneFrame' : 'NotableFrame'}${n.on ? 'Allocated' : 'Unallocated'}`]; });
      edges.forEach(e => { const both = order.has(e.a.id) && order.has(e.b.id); e.state = !both ? null : e.a.on && e.b.on ? 'on' : 'plan'; });
    };
    paint();
    const view = treeView($('#atlas-canvas'), { nodes, edges, sheets, focus: nodes.filter(n => plan.includes(n.id)), describe: n => nodeTip(n.name, plan.includes(n.id) ? `ponto ${plan.indexOf(n.id) + 1} do plano${n.on ? ', feito' : n.mark === 'next' ? ', o próximo' : ''}` : 'clique para pôr no plano', n.stats), onClick: n => { plan = plan.includes(n.id) ? plan.filter(id => id !== n.id) : [...plan, n.id]; keep(); } });
    onZoom(view);
    const list = () => {
      const count = plan.filter(id => done.has(id)).length, top = $('#side').scrollTop;
      openSide('Ordem dos pontos', plan.length ? `<div class="vals"><span><b>${count}</b> de ${plan.length} feitos</span><span style="flex:1">${meter(count / plan.length)}</span></div><section class="sec">${plan.map((id, i) => `<div class="nd stp" ${id === plan.find(x => !done.has(x)) ? 'aria-current="step"' : ''}><button type="button" role="checkbox" aria-checked="${done.has(id)}" aria-label="${esc(byId.get(id).name)} feito" data-done="${id}">${check(done.has(id))}</button><button type="button" class="go" data-node="${id}"><i class="spr"></i><span><p>${i + 1}. ${esc(byId.get(id).name)}</p><small>${esc(byId.get(id).stats.join(', '))}</small></span></button></div>`).join('')}</section>` : empty('Plano vazio', 'Clique nas passivas para montar a ordem.'));
      $$('#side .stp .go').forEach(b => { const n = byId.get(+b.dataset.node); if (n.icon) spriteOn($('.spr', b), sheet, n.icon, 34); });
      $('#side').scrollTop = top;
      $('#side').onclick = e => {
        const b = e.target.closest('button'); if (b?.dataset.node) return view.focus(byId.get(+b.dataset.node));
        const id = +b?.dataset.done; if (!id) return;
        done.has(id) ? done.delete(id) : done.add(id); state.atlasDone = [...done]; save(); paint(); view.draw(); list(); $(`#side [data-done="${id}"]`)?.focus();
      };
    };
    const keep = () => { state.atlasPlans[state.atlasTree] = plan; save(); paint(); view.draw(); list(); };
    const guide = () => {
      const variant = R.variants.find(v => v.id === state.atlasGoal && v.tree === state.atlasTree) || R.variants.find(v => v.tree === state.atlasTree), route = variantRoute(variant, A), own = state.atlasPlans[state.atlasTree];
      openSide('Recomendações', variantSheet(variant, route));
      $$('#side [data-node]').forEach(b => { const n = byId.get(+b.dataset.node); if (n.icon) spriteOn($('.spr', b), sheet, n.icon, 34); b.onclick = () => view.focus(n); });
      onSelect('atlas-goal', variantOptions(), id => { state.atlasGoal = id; state.atlasTree = R.variants.find(v => v.id === id).tree; save(); go('atlas', 'guide'); });
      const ask = () => {
        $('#atlas-use').innerHTML = `<p>${own?.length ? `Trocar o seu plano de ${plural(own.length, 'ponto')} por este, de ${fmt(route.order.length)}?` : `Usar ${plural(route.order.length, 'ponto')} desta recomendação como plano?`} O que já está feito continua marcado.</p><div class="acts">${button('Usar', { kind: 'pri', data: 'data-yes' })}${button('Cancelar', { kind: 'gh', data: 'data-no' })}</div>`;
        $('#atlas-use [data-no]').onclick = () => { guide(); $('#atlas-use button').focus(); };
        $('#atlas-use [data-yes]').onclick = () => {
          const tree = state.atlasTree; plan = route.order; keep(); $('#side button')?.focus();
          say({ icon: glyph('check'), text: 'Plano do atlas trocado', value: 'Desfazer', run: () => { if (own) state.atlasPlans[tree] = own; else delete state.atlasPlans[tree]; state.atlasTree = tree; save(); go('atlas'); } });
        };
        $('#atlas-use [data-yes]').focus();
      };
      $('#atlas-use button').onclick = ask;
    };
    if (part === 'guide') { guide(); $('#atlas-goal').focus(); } else if (innerWidth > 1180) list();
    $('#atlas-guide').onclick = () => { guide(); $('#atlas-goal').focus(); };
    $('#atlas-list').onclick = () => { list(); $('#side button')?.focus(); };
    onSelect('atlas-tree', atlasTrees(), k => { state.atlasTree = k; save(); go('atlas'); });
    $('#atlas-clear').onclick = () => { const was = plan, tree = state.atlasTree; if (!was.length) return; plan = []; keep(); say({ icon: glyph('trash'), text: 'Plano do atlas limpo', value: 'Desfazer', run: () => { state.atlasPlans[tree] = was; state.atlasTree = tree; save(); go('atlas'); } }); };
  }
};
