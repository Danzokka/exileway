const atlasTrees = () => [...new Set(A.map(n => n.t))].sort((a, b) => (b === 'Generic') - (a === 'Generic') || a.localeCompare(b)).map(t => [t, t === 'Generic' ? tr('atlas.generic') : t]);
const atlasPlan = () => state.atlasPlans[state.atlasTree] || (state.atlasTree === 'Generic' ? variantRoute(R.variants.find(v => v.id === 'currency'), A).order : []);

PAGES.atlas = {
  need: needAtlas,
  top: () => `${select('atlas-tree', atlasTrees(), state.atlasTree, { label: tr('atlas.tree') })}<span class="m t2">${tr(state.atlasTree === 'Generic' && !state.atlasPlans.Generic ? 'atlas.suggestion' : 'atlas.your_plan')}</span>${treeSearch('atlas-canvas')}<span class="sp"></span>${button(tr('atlas.recommended'), { icon: 'book', kind: 'gh', data: 'id="atlas-guide"' })}${button(tr('atlas.notes'), { icon: 'edit', kind: 'gh', data: 'data-go="areas"' })}${button(tr('atlas.list'), { icon: 'check', kind: 'gh', data: 'id="atlas-list"' })}${button(tr('atlas.clear'), { icon: 'trash', kind: 'gh', data: 'id="atlas-clear"' })}`,
  html: () => treeBox('atlas-canvas', tr('atlas.tree'), { legend: legendDot('on', tr('atlas.done')) + legendDot('next', tr('atlas.next')) + legendDot('plan', tr('atlas.later')), act: true }),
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
    const view = treeView($('#atlas-canvas'), { nodes, edges, sheets, focus: nodes.filter(n => plan.includes(n.id)), describe: n => nodeTip(n.name, plan.includes(n.id) ? tr(n.on ? 'atlas.point_done' : n.mark === 'next' ? 'atlas.point_next' : 'atlas.point', { at: plan.indexOf(n.id) + 1 }) : tr('atlas.click_to_add'), n.stats), onClick: n => { plan = plan.includes(n.id) ? plan.filter(id => id !== n.id) : [...plan, n.id]; keep(); } });
    onZoom(view);
    const list = () => {
      const count = plan.filter(id => done.has(id)).length, top = $('#side').scrollTop;
      openSide(tr('atlas.order'), plan.length ? `<div class="vals"><span>${tr('atlas.progress', { done: count, all: plan.length })}</span><span style="flex:1">${meter(count / plan.length)}</span></div><section class="sec">${plan.map((id, i) => `<div class="nd stp" ${id === plan.find(x => !done.has(x)) ? 'aria-current="step"' : ''}><button type="button" role="checkbox" aria-checked="${done.has(id)}" aria-label="${tr('atlas.point_check', { name: esc(byId.get(id).name) })}" data-done="${id}">${check(done.has(id))}</button><button type="button" class="go" data-node="${id}"><i class="spr"></i><span><p>${i + 1}. ${esc(byId.get(id).name)}</p><small>${esc(byId.get(id).stats.join(', '))}</small></span></button></div>`).join('')}</section>` : empty(tr('atlas.plan_empty'), tr('atlas.plan_empty_note')));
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
      openSide(tr('atlas.recommended'), variantSheet(variant, route));
      $$('#side [data-node]').forEach(b => { const n = byId.get(+b.dataset.node); if (n.icon) spriteOn($('.spr', b), sheet, n.icon, 34); b.onclick = () => view.focus(n); });
      onSelect('atlas-goal', variantOptions(), id => { state.atlasGoal = id; state.atlasTree = R.variants.find(v => v.id === id).tree; save(); go('atlas', 'guide'); });
      const ask = () => {
        $('#atlas-use').innerHTML = `<p>${own?.length ? tr('atlas.replace', { n: own.length, count: route.order.length }) : tr('atlas.adopt', { n: route.order.length })}</p><div class="acts">${button(tr('atlas.use'), { kind: 'pri', data: 'data-yes' })}${button(tr('common.cancel'), { kind: 'gh', data: 'data-no' })}</div>`;
        $('#atlas-use [data-no]').onclick = () => { guide(); $('#atlas-use button').focus(); };
        $('#atlas-use [data-yes]').onclick = () => {
          const tree = state.atlasTree; plan = route.order; keep(); $('#side button')?.focus();
          say({ icon: glyph('check'), text: tr('atlas.replaced'), value: tr('common.undo'), run: () => { if (own) state.atlasPlans[tree] = own; else delete state.atlasPlans[tree]; state.atlasTree = tree; save(); go('atlas'); } });
        };
        $('#atlas-use [data-yes]').focus();
      };
      $('#atlas-use button').onclick = ask;
    };
    if (part === 'guide') { guide(); $('#atlas-goal').focus(); } else if (innerWidth > 1180) list();
    $('#atlas-guide').onclick = () => { guide(); $('#atlas-goal').focus(); };
    $('#atlas-list').onclick = () => { list(); $('#side button')?.focus(); };
    onSelect('atlas-tree', atlasTrees(), k => { state.atlasTree = k; save(); go('atlas'); });
    $('#atlas-clear').onclick = () => { const was = plan, tree = state.atlasTree; if (!was.length) return; plan = []; keep(); say({ icon: glyph('trash'), text: tr('atlas.cleared'), value: tr('common.undo'), run: () => { state.atlasPlans[tree] = was; state.atlasTree = tree; save(); go('atlas'); } }); };
  }
};
