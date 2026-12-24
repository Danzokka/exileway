/* ---------- tree renderer (game art) ---------- */
const IMGS = {};
const loadImg = src => IMGS[src] ??= new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
function dimmed(img, amount = .62) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(6,7,9,${amount})`; x.fillRect(0, 0, c.width, c.height);
  return c;
}
function arcOf(A, B, orb) {
  const r = T.radii[Math.abs(orb)]; if (!orb || !r) return null;
  const dx = B.x - A.x, dy = B.y - A.y, dist = Math.hypot(dx, dy); if (!dist || dist >= 2 * r) return null;
  const perp = Math.sqrt(r * r - dist * dist / 4) * (orb > 0 ? 1 : -1);
  const cx = A.x + dx / 2 + perp * (dy / dist), cy = A.y + dy / 2 - perp * (dx / dist);
  const a1 = Math.atan2(A.y - cy, A.x - cx), a2 = Math.atan2(B.y - cy, B.x - cx);
  let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
  return [cx, cy, r, a1, d];
}
const EDGE = { on: '#7fb2ff', plan: '#f2c14e', off: '#2c3444' };
const RING = { plan: '#f2c14e', extra: '#ff7a6b', hit: '#ffffff' };
function treeView(canvas, { nodes, edges, bgs = [], labels = [], onClick, describe, focus, sheets }) {
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, s = 1, tx = 0, ty = 0, hover = null, dragging = null, query = false;
  const box = focus?.length > 3 ? focus : nodes, xs = box.map(n => n.x), ys = box.map(n => n.y);
  const bb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const fit = () => { s = Math.min(W / (bb[2] - bb[0] + 600), H / (bb[3] - bb[1] + 600)); tx = W / 2 - (bb[0] + bb[2]) / 2 * s; ty = H / 2 - (bb[1] + bb[3]) / 2 * s; };
  function stroke(e, color, w) {
    ctx.beginPath();
    if (e.arc) { const [cx, cy, r, a1, d] = e.arc; ctx.arc(cx, cy, r, a1, a1 + d, d < 0); } else { ctx.moveTo(e.a.x, e.a.y); ctx.lineTo(e.b.x, e.b.y); }
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  }
  function draw() {
    const dpr = devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#0a0d13'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(tx, ty); ctx.scale(s, s);
    const vx0 = -tx / s, vy0 = -ty / s, vx1 = (W - tx) / s, vy1 = (H - ty) / s;
    for (const b of bgs) if (b.img) { ctx.globalAlpha = b.alpha ?? 1; ctx.drawImage(b.img, ...b.rect, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2); }
    ctx.globalAlpha = 1; ctx.lineCap = 'round';
    const lw = Math.max(1.2 / s, 9);
    for (const e of edges) if (!e.state) stroke(e, EDGE.off, lw);
    for (const e of edges) if (e.state) { stroke(e, '#000', lw * 1.9); stroke(e, EDGE[e.state], lw * 1.15); }
    const art = sheets && s * 54 >= 5;
    for (const n of nodes) {
      if (n.x + n.fr < vx0 || n.x - n.fr > vx1 || n.y + n.fr < vy0 || n.y - n.fr > vy1) continue;
      ctx.globalAlpha = query && !n.hit ? .3 : 1;
      if (art && n.icon) ctx.drawImage(n.on ? sheets.icons : sheets.iconsDim, ...n.icon, n.x - n.ir, n.y - n.ir, n.ir * 2, n.ir * 2);
      if (art && n.frame) ctx.drawImage(n.on ? sheets.frames : sheets.framesDim, ...n.frame, n.x - n.fr, n.y - n.fr, n.fr * 2, n.fr * 2);
      if (!art) { ctx.beginPath(); ctx.arc(n.x, n.y, Math.max(n.ir, 1.8 / s), 0, Math.PI * 2); ctx.fillStyle = n.on ? EDGE.on : n.mark === 'plan' ? EDGE.plan : '#4d5a70'; ctx.fill(); }
      const ring = n.hit && n.showHit !== false ? RING.hit : RING[n.mark];
      if (ring) { ctx.beginPath(); ctx.arc(n.x, n.y, n.fr * (art ? 1.04 : 1.2), 0, Math.PI * 2); ctx.lineWidth = Math.max(2 / s, n.fr * .12); ctx.strokeStyle = ring; ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    if (hover) { ctx.beginPath(); ctx.arc(hover.x, hover.y, hover.fr * 1.25, 0, Math.PI * 2); ctx.lineWidth = Math.max(2 / s, 8); ctx.strokeStyle = '#ffffff'; ctx.stroke(); }
    if (labels.length) { ctx.font = `600 ${15 / s}px "Red Hat Display", Inter, sans-serif`; ctx.textAlign = 'center'; labels.forEach(l => { ctx.fillStyle = l.color; ctx.fillText(l.text, l.x, l.y); }); }
    ctx.restore();
  }
  function resize() { const r = canvas.getBoundingClientRect(), dpr = devicePixelRatio || 1; if (!r.width) return; const first = !W; W = r.width; H = r.height; canvas.width = W * dpr; canvas.height = H * dpr; if (first) fit(); draw(); }
  canvas._draw = resize; ro.observe(canvas); resize();
  const world = (px, py) => [(px - tx) / s, (py - ty) / s];
  function pick(e) { const r = canvas.getBoundingClientRect(), [wx, wy] = world(e.clientX - r.left, e.clientY - r.top); let best = null, bd = Infinity; for (const n of nodes) { const d = (n.x - wx) ** 2 + (n.y - wy) ** 2; if (d < bd) { bd = d; best = n; } } return best && Math.sqrt(bd) < Math.max(best.fr, 10 / s) ? best : null; }
  const zoomAt = (f, px, py) => { const ns = Math.max(.01, Math.min(3, s * f)); tx = px - (px - tx) * ns / s; ty = py - (py - ty) * ns / s; s = ns; draw(); };
  canvas.addEventListener('wheel', e => { e.preventDefault(); const r = canvas.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  canvas.addEventListener('pointerdown', e => { dragging = { x: e.clientX, y: e.clientY, tx, ty, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (dragging) { const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y; if (Math.abs(dx) + Math.abs(dy) > 3) dragging.moved = true; tx = dragging.tx + dx; ty = dragging.ty + dy; draw(); hideTip(); return; }
    const n = pick(e); if (n !== hover) { hover = n; draw(); }
    n ? showTip(e, describe(n), true) : hideTip();
  });
  canvas.addEventListener('pointerup', e => { if (dragging && !dragging.moved) { const n = pick(e); if (n && onClick) onClick(n); } dragging = null; });
  canvas.addEventListener('pointerleave', () => { hover = null; hideTip(); draw(); });
  return { draw, setQuery: q => { query = q; draw(); }, fit: () => { fit(); draw(); }, zoom: f => zoomAt(f, W / 2, H / 2), focus: n => { s = Math.max(s, .45); tx = W / 2 - n.x * s; ty = H / 2 - n.y * s; hover = n; draw(); } };
}

async function treeSheets() {
  const sp = T.art.sprites;
  const [icons, frames, cls, center] = await Promise.all(['img/tree/skills.webp', 'img/tree/frame.webp', 'img/tree/' + (D.char.portrait?.sheet || 'background-shadow.webp'), 'img/tree/center.webp'].map(loadImg));
  return { icons, frames, iconsDim: icons && dimmed(icons), framesDim: frames && dimmed(frames, .35), cls, center, sp };
}
const SIZE = { small: [37, 54], notable: [54, 80], keystone: [82, 120], jewel: [60, 76], start: [37, 37] };
const FRAME = { small: 'PSSkillFrame', notable: 'NotableFrame', keystone: 'KeystoneFrame', jewel: 'JewelFrame' };
function frameRect(sp, kind, asc, id, on) {
  const ov = T.art.overlays[id];
  let name;
  if (ov) name = on ? ov : ov.replace('Allocated', 'Unallocated');
  else if (kind === 'small') name = on ? 'PSSkillFrameActive' : 'PSSkillFrame';
  else if (FRAME[kind]) name = FRAME[kind] + (on ? 'Allocated' : 'Unallocated');
  return name && sp['frame.webp'][name];
}
function buildPassive(filterAsc, planIds, sheets) {
  const mine = new Set(D.tree.mine), plan = new Set(planIds), nodes = [], byId = {}, sp = sheets?.sp;
  for (const [id, n] of Object.entries(T.nodes)) {
    const [x, y, kind, name, stats, asc, g, o] = n;
    if (filterAsc ? asc !== filterAsc : asc) continue;
    if (kind === 'start') continue;
    const m = mine.has(+id), p = plan.has(+id);
    const st = m && p ? 'both' : m ? 'extra' : p ? 'plan' : 'none';
    let [ir, fr] = SIZE[kind] || SIZE.small;
    if (asc) fr = kind === 'notable' ? 100 : 80;
    const icon = sp && kind !== 'jewel' ? sp['skills.webp'][T.art.icons[id]] : null;
    const node = { id: +id, x, y, ir, fr, kind, name, stats, st, g, o, on: m, mark: st === 'plan' ? 'plan' : st === 'extra' ? 'extra' : null, icon, frame: sp && frameRect(sp, kind, asc, id, m) };
    nodes.push(node); byId[id] = node;
  }
  const edges = [];
  for (const [a, b, orb] of T.edges) {
    const A_ = byId[a], B_ = byId[b];
    if (!A_ || !B_) continue;
    const on = A_.on && B_.on, pl = plan.has(A_.id) && plan.has(B_.id);
    edges.push({ a: A_, b: B_, arc: arcOf(A_, B_, orb), state: on ? 'on' : pl ? 'plan' : null });
  }
  return { nodes, edges };
}
const NODE_STATES = { both: 'alocado, o plano pede', extra: 'alocado, fora do plano', plan: 'o plano pede, falta pegar', none: 'não alocado' };
const describePassive = n => [n.name || 'Nó', NODE_STATES[n.st], ...n.stats.slice(0, 6)];

async function needTree() { if (!T) T = await api.tree(); }
async function needAtlas() { if (!A) A = await (await fetch('atlas.json')).json(); }

function viewTree() {
  const stage = state.treeStage || state.stage, plan = D.tree.plans[stage] || [];
  const mine = new Set(D.tree.mine), planS = new Set(plan);
  const main = id => T.nodes[id] && !T.nodes[id][5];
  const both = D.tree.mine.filter(i => planS.has(i) && main(i)).length, extra = D.tree.mine.filter(i => !planS.has(i) && main(i)).length, miss = plan.filter(i => !mine.has(i) && main(i)).length;
  return `
  <div class="page-h"><div><h1>${miss ? `Faltam ${miss} nós para a etapa ${esc(stageName(stage))}` : `Sua árvore cobre a etapa ${esc(stageName(stage))}`}</h1>
  <p>${fmt(D.tree.mine.length)} pontos alocados. Arraste para mover, role para aproximar, passe o mouse num nó para ver os stats.</p></div>
  <label class="field" style="min-width:260px"><span>Buscar nó ou stat</span><input type="search" id="tree-q" placeholder="attack speed, evasion…"></label></div>
  <div class="stagebar" role="group" aria-label="Etapas da build">${D.stages.map(s => `<button type="button" data-tstage="${esc(s.name)}" aria-pressed="${s.name === stage}"><b>${esc(stageName(s.name))}</b>${s.points} pontos</button>`).join('')}</div>
  <section class="tree-box"><canvas id="tree-canvas" aria-label="Árvore passiva"></canvas>
    <div class="tree-legend"><span class="chip"><i style="color:${EDGE.on}"></i>${both} alocados no plano</span><span class="chip"><i style="color:${RING.plan}"></i>${miss} faltam</span><span class="chip"><i style="color:${RING.extra}"></i>${extra} fora do plano</span></div>
    <div class="zoom"><button type="button" data-z="in" aria-label="Aproximar">+</button><button type="button" data-z="out" aria-label="Afastar">−</button><button type="button" data-z="fit" aria-label="Enquadrar">⤢</button></div>
  </section>
  <section class="grid">
    <article class="card s5"><div class="card-h"><div><h2>Ascendência ${esc(D.char.asc)}</h2><p>Mesmas cores do plano</p></div></div>
      <div class="tree-box" style="height:340px"><canvas id="asc" aria-label="Árvore da ascendência"></canvas></div>
    </article>
    <article class="card s7"><div class="card-h"><div><h2>Notáveis que faltam</h2><p>Clique para achar na árvore</p></div></div>
      <div class="steps" id="missing">${plan.filter(i => !mine.has(i) && main(i) && T.nodes[i][2] !== 'small').map(i => `<button type="button" class="check" data-node="${i}" style="cursor:pointer"><canvas class="gem" width="64" height="64" data-icon="${i}"></canvas><div><b>${esc(T.nodes[i][3])}</b><small>${esc(T.nodes[i][4].slice(0, 2).join(' · '))}</small></div><span class="chip plan">${T.nodes[i][2] === 'keystone' ? 'keystone' : 'notável'}</span></button>`).join('') || '<p class="cap">Nenhum notável faltando.</p>'}</div>
    </article>
  </section>`;
}
async function mountTree() {
  const stage = state.treeStage || state.stage, sheets = await treeSheets(), sp = sheets.sp;
  const ascImg = D.char.portrait?.rect || [0, 0, 1500, 1500];
  const { nodes, edges } = buildPassive(null, D.tree.plans[stage] || [], sheets);
  const bgs = [{ img: sheets.cls, rect: ascImg, x: 0, y: 0, r: 1500, alpha: .9 }, { img: sheets.center, rect: [0, 0, 2000, 2000], x: 0, y: 0, r: 2000 }];
  const tv = treeView($('#tree-canvas'), { nodes, edges, bgs, sheets, describe: describePassive, focus: nodes.filter(n => n.st !== 'none') });
  const asc = buildPassive(D.char.asc, D.tree.plans[stage] || [], sheets), ab = T.art.asc[D.char.asc];
  treeView($('#asc'), { ...asc, sheets, describe: describePassive, bgs: ab ? [{ img: sheets.cls, rect: ascImg, x: ab.x, y: ab.y, r: ab.r, alpha: .55 }] : [] });
  document.querySelectorAll('[data-z]').forEach(b => b.onclick = () => b.dataset.z === 'fit' ? tv.fit() : tv.zoom(b.dataset.z === 'in' ? 1.4 : 1 / 1.4));
  document.querySelectorAll('[data-node]').forEach(b => b.onclick = () => { const n = nodes.find(x => x.id === +b.dataset.node); tv.focus(n); $('#tree-canvas').scrollIntoView({ block: 'center' }); });
  document.querySelectorAll('canvas[data-icon]').forEach(c => { const r = sp['skills.webp'][T.art.icons[c.dataset.icon]]; if (r && sheets.icons) c.getContext('2d').drawImage(sheets.icons, ...r, 0, 0, 64, 64); });
  $('#tree-q').oninput = e => {
    const q = e.target.value.trim().toLowerCase(), on = q.length > 2;
    nodes.forEach(n => n.hit = on && ((n.name || '').toLowerCase().includes(q) || n.stats.some(x => x.toLowerCase().includes(q))));
    tv.setQuery(on);
  };
}

const SUB = { Abyss: '--c5', Breach: '--c6', Delirium: '--ink2', Expedition: '--c4', Incursion: '--c3', Ritual: '--c8', Generic: '--c1' };
function viewAtlas() {
  const counts = {}; A.forEach(n => counts[n.t] = (counts[n.t] || 0) + 1);
  const alloc = new Set(state.atlas);
  return `
  <div class="page-h"><div><h1 id="atlas-h">Atlas: ${alloc.size} pontos planejados</h1>
  <p>As ${A.length} passivas do atlas com a arte do jogo. Clique num nó para marcar no plano.</p></div>
  <div class="cmp"><button type="button" class="btn sm" id="atlas-clear">Limpar plano</button></div></div>
  <div class="stagebar" role="group" aria-label="Mecânicas">${Object.keys(SUB).map(k => `<button type="button" data-sub="${k}" aria-pressed="${state.atlasFilter === k}"><b>${k}</b>${counts[k] || 0} nós · ${A.filter(n => n.t === k && alloc.has(n.id)).length} marcados</button>`).join('')}</div>
  <section class="tree-box"><canvas id="atlas-canvas" aria-label="Árvore do atlas"></canvas>
    <div class="zoom"><button type="button" data-z="in" aria-label="Aproximar">+</button><button type="button" data-z="out" aria-label="Afastar">−</button><button type="button" data-z="fit" aria-label="Enquadrar">⤢</button></div>
  </section>`;
}
async function mountAtlas() {
  const alloc = new Set(state.atlas), byId = {};
  const [sheet, frames] = await Promise.all([loadImg('img/atlas.webp'), loadImg('img/tree/frame.webp')]);
  if (!T) await needTree();
  const fsp = T.art.sprites['frame.webp'];
  const sheets = { icons: sheet, iconsDim: sheet && dimmed(sheet), frames, framesDim: frames && dimmed(frames, .35) };
  const nodes = A.map(n => { const [ir, fr] = n.k === 'keystone' ? [52, 76] : n.k === 'notable' ? [40, 60] : [28, 41]; const o = { id: n.id, x: n.x, y: n.y, ir, fr, kind: n.k, name: n.n, stats: n.s, t: n.t, icon: n.i, showHit: false }; byId[n.id] = o; return o; });
  const paint = () => nodes.forEach(o => { o.on = alloc.has(o.id); o.frame = fsp[(o.kind === 'keystone' ? 'KeystoneFrame' : o.kind === 'notable' ? 'NotableFrame' : 'PSSkillFrame') + (o.kind === 'small' ? (o.on ? 'Active' : '') : (o.on ? 'Allocated' : 'Unallocated'))]; o.hit = false; });
  paint();
  const edges = [];
  A.forEach(n => n.c.forEach(c => { if (byId[c] && n.id < c) edges.push({ a: byId[n.id], b: byId[c] }); }));
  const paintEdges = () => edges.forEach(e => e.state = e.a.on && e.b.on ? 'on' : null);
  paintEdges();
  const labels = Object.keys(SUB).map(k => { const ns = nodes.filter(n => n.t === k); return { text: k, color: '#e8eaed', x: ns.reduce((a, n) => a + n.x, 0) / ns.length, y: Math.min(...ns.map(n => n.y)) - 110 }; });
  const tv = treeView($('#atlas-canvas'), { nodes, edges, labels, sheets, describe: n => [n.name, n.t + (alloc.has(n.id) ? ' · marcado' : ''), ...n.stats], onClick: n => { alloc.has(n.id) ? alloc.delete(n.id) : alloc.add(n.id); state.atlas = [...alloc]; save(); paint(); paintEdges(); applyFilter(); tv.draw(); $('#atlas-h').textContent = `Atlas: ${alloc.size} pontos planejados`; } });
  const applyFilter = () => { nodes.forEach(n => n.hit = !!state.atlasFilter && n.t === state.atlasFilter); tv.setQuery(!!state.atlasFilter); };
  applyFilter();
  document.querySelectorAll('[data-z]').forEach(b => b.onclick = () => b.dataset.z === 'fit' ? tv.fit() : tv.zoom(b.dataset.z === 'in' ? 1.4 : 1 / 1.4));
  $('#atlas-clear').onclick = () => { alloc.clear(); state.atlas = []; save(); route(); };
}

