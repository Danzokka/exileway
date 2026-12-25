/* passive and atlas trees, drawn with the art of the game */
const IMGS = {};
const loadImg = src => IMGS[src] ??= new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
function dimmed(img, amount = .62) {
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0); x.globalCompositeOperation = 'source-atop'; x.fillStyle = `rgba(10,11,13,${amount})`; x.fillRect(0, 0, c.width, c.height);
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
/* as cores saem dos tokens e seguem o tema; no alto contraste cada estado tem também forma e espessura */
const TREE_COLORS = { on: '--ac', plan: '--wa', next: '--ink', extra: '--no', off: '--tree-off', dot: '--tree-dot' };
const EDGE_WIDTH = { on: 1.5, plan: 2.6 };
function markPath(ctx, { x, y }, r, mark) {
  ctx.beginPath();
  if (mark === 'plan' || mark === 'next') { r *= 1.35; ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); }
  else if (mark === 'extra') ctx.rect(x - r, y - r, r * 2, r * 2);
  else ctx.arc(x, y, r, 0, Math.PI * 2);
}
/* pelas ligações, começando pelo que está alocado, então a próxima da lista costuma ser vizinha */
function walkOrder(nodes, edges) {
  const near = new Map(nodes.map(n => [n, []])), seen = new Set(), order = [], rank = n => n.on ? 2 : n.mark ? 1 : 0;
  edges.forEach(({ a, b }) => { near.get(a).push(b); near.get(b).push(a); });
  near.forEach(list => list.sort((a, b) => rank(a) - rank(b)));
  for (const first of [...nodes].sort((a, b) => rank(b) - rank(a))) for (const stack = [first]; stack.length;) {
    const n = stack.pop(); if (seen.has(n)) continue;
    seen.add(n); order.push(n); stack.push(...near.get(n).filter(m => !seen.has(m)));
  }
  return order;
}
const TREE_PAGE = 10;
function treeView(canvas, { nodes, edges, bgs = [], labels = [], onClick, describe, focus: shown, sheets }) {
  const ctx = canvas.getContext('2d');
  const colors = getComputedStyle(canvas), color = Object.fromEntries(Object.entries(TREE_COLORS).map(([k, token]) => [k, colors.getPropertyValue(token).trim()])), high = highContrast();
  let W = 0, H = 0, s = 1, tx = 0, ty = 0, moved = false, hover = null, held = null, dragging = null, query = false;
  const box = shown?.length > 3 ? shown : nodes, xs = box.map(n => n.x), ys = box.map(n => n.y);
  const bb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const fit = () => { s = Math.min(W / (bb[2] - bb[0] + 600), H / (bb[3] - bb[1] + 600)); tx = W / 2 - (bb[0] + bb[2]) / 2 * s; ty = H / 2 - (bb[1] + bb[3]) / 2 * s; };
  function stroke(e, color, w) {
    ctx.beginPath();
    if (e.arc) { const [cx, cy, r, a1, d] = e.arc; ctx.arc(cx, cy, r, a1, a1 + d, d < 0); } else { ctx.moveTo(e.a.x, e.a.y); ctx.lineTo(e.b.x, e.b.y); }
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.stroke();
  }
  function draw() {
    const dpr = devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = '#0a0b0d'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(tx, ty); ctx.scale(s, s);
    const vx0 = -tx / s, vy0 = -ty / s, vx1 = (W - tx) / s, vy1 = (H - ty) / s;
    for (const b of bgs) if (b.img) { ctx.globalAlpha = b.alpha ?? 1; ctx.drawImage(b.img, ...b.rect, b.x - b.r, b.y - b.r, b.r * 2, b.r * 2); }
    ctx.globalAlpha = 1; ctx.lineCap = 'round';
    const lw = Math.max(1.2 / s, 9);
    for (const e of edges) if (!e.state) stroke(e, color.off, lw);
    for (const e of edges) if (e.state) {
      const wide = high ? EDGE_WIDTH[e.state] : 1.15;
      stroke(e, '#000', lw * (wide + .75));
      if (high && e.state === 'plan') { ctx.lineCap = 'butt'; ctx.setLineDash([lw * 5, lw * 3]); }
      stroke(e, color[e.state], lw * wide); ctx.lineCap = 'round'; ctx.setLineDash([]);
    }
    const art = sheets && s * 54 >= 2.5;
    for (const n of nodes) {
      if (n.x + n.fr < vx0 || n.x - n.fr > vx1 || n.y + n.fr < vy0 || n.y - n.fr > vy1) continue;
      ctx.globalAlpha = query && !n.hit ? high ? .75 : .3 : 1;
      if (art && n.icon) ctx.drawImage(n.on ? sheets.icons : sheets.iconsDim, ...n.icon, n.x - n.ir, n.y - n.ir, n.ir * 2, n.ir * 2);
      if (art && n.frame) ctx.drawImage(n.on ? sheets.frames : sheets.framesDim, ...n.frame, n.x - n.fr, n.y - n.fr, n.fr * 2, n.fr * 2);
      if (!art) { ctx.beginPath(); ctx.arc(n.x, n.y, Math.max(n.ir, 1.8 / s), 0, Math.PI * 2); ctx.fillStyle = n.on ? color.on : n.mark === 'plan' ? color.plan : color.dot; ctx.fill(); }
      if (high) {
        const r = n.fr * (art ? 1.04 : 1.2), wide = n.on || n.mark ? Math.max(2.5 / s, n.fr * .16) : Math.max(1 / s, 4);
        markPath(ctx, n, r, n.mark); ctx.lineWidth = wide; ctx.strokeStyle = color[n.mark || (n.on ? 'on' : 'off')]; ctx.stroke();
        if (n.mark === 'next') { markPath(ctx, n, r + wide * 2, n.mark); ctx.stroke(); }
        if (n.hit) { ctx.beginPath(); ctx.arc(n.x, n.y, r + wide * 3, 0, Math.PI * 2); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(3 / s, 10); ctx.stroke(); }
        continue;
      }
      const ring = n.hit ? '#ffffff' : color[n.mark];
      if (ring) { ctx.beginPath(); ctx.arc(n.x, n.y, n.fr * (art ? 1.04 : 1.2), 0, Math.PI * 2); ctx.lineWidth = Math.max(2 / s, n.fr * .12); ctx.strokeStyle = ring; ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    for (const n of new Set([hover, held])) if (n) { ctx.beginPath(); ctx.arc(n.x, n.y, n.fr * (high ? 1.9 : 1.25), 0, Math.PI * 2); ctx.lineWidth = Math.max((high ? 4 : 2) / s, 8); ctx.strokeStyle = '#ffffff'; ctx.stroke(); }
    if (labels.length) { ctx.font = `600 ${15 / s}px "Red Hat Display", sans-serif`; ctx.textAlign = 'center'; labels.forEach(l => { ctx.fillStyle = l.color; ctx.fillText(l.text, l.x, l.y); }); }
    ctx.restore();
  }
  function resize() { const r = canvas.getBoundingClientRect(), dpr = devicePixelRatio || 1; if (!r.width) return; W = r.width; H = r.height; canvas.width = W * dpr; canvas.height = H * dpr; if (!moved) fit(); draw(); }
  watchSize(canvas, resize);
  const world = (px, py) => [(px - tx) / s, (py - ty) / s];
  function pick(e) { const r = canvas.getBoundingClientRect(), [wx, wy] = world(e.clientX - r.left, e.clientY - r.top); let best = null, bd = Infinity; for (const n of nodes) { const d = (n.x - wx) ** 2 + (n.y - wy) ** 2; if (d < bd) { bd = d; best = n; } } return best && Math.sqrt(bd) < Math.max(best.fr, 10 / s) ? best : null; }
  const zoomAt = (f, px, py) => { const ns = Math.max(.01, Math.min(3, s * f)); moved = true; tx = px - (px - tx) * ns / s; ty = py - (py - ty) * ns / s; s = ns; draw(); };
  canvas.addEventListener('wheel', e => { e.preventDefault(); const r = canvas.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  canvas.addEventListener('pointerdown', e => { dragging = { x: e.clientX, y: e.clientY, tx, ty, moved: false }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => {
    if (dragging) { const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y; if (Math.abs(dx) + Math.abs(dy) > 3) dragging.moved = moved = true; tx = dragging.tx + dx; ty = dragging.ty + dy; draw(); hideTip(); return; }
    const n = pick(e); if (n !== hover) { hover = n; draw(); }
    n ? showTip(e, describe(n)) : hideTip();
  });
  canvas.addEventListener('pointerup', e => { if (dragging && !dragging.moved) { const n = pick(e); if (n && onClick) onClick(n); } dragging = null; });
  canvas.addEventListener('pointerleave', () => { hover = null; hideTip(); draw(); });
  const focus = n => { moved = true; s = Math.max(s, .45); tx = W / 2 - n.x * s; ty = H / 2 - n.y * s; hover = n; draw(); };

  /* o caminho do teclado e do leitor de tela: um foco só, e no DOM só as passivas em volta da atual */
  const list = $(`#${canvas.id}-list`), field = $(`#${canvas.id}-q`), order = walkOrder(nodes, edges);
  let rows = order, at = 0;
  function paintRow() {
    const n = rows[at], from = Math.max(0, at - 1), optionId = m => `${canvas.id}-o${m.id}`;
    list.innerHTML = rows.slice(from, at + 2).map((m, i) => `<li role="option" id="${optionId(m)}" aria-selected="${m === n}" aria-posinset="${from + i + 1}" aria-setsize="${rows.length}">${describe(m)}${m.stats.slice(TIP_LINES).map(l => `<div>${esc(l)}</div>`).join('')}</li>`).join('');
    list.setAttribute('aria-activedescendant', optionId(n));
  }
  function walkTo(i) {
    at = Math.max(0, Math.min(rows.length - 1, i)); const n = rows[at], r = canvas.getBoundingClientRect();
    held = n; focus(n); hover = null; paintRow(); showTip({ clientX: r.left + W / 2 + n.fr * s, clientY: r.top + H / 2 }, describe(n));
  }
  list.onfocus = () => walkTo(at);
  list.onblur = () => { held = null; hideTip(); draw(); };
  list.onkeydown = e => {
    const to = { ArrowDown: at + 1, ArrowRight: at + 1, ArrowUp: at - 1, ArrowLeft: at - 1, PageDown: at + TREE_PAGE, PageUp: at - TREE_PAGE, Home: 0, End: rows.length - 1 }[e.key];
    if (to != null && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); walkTo(to); }
    else if (onClick && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onClick(rows[at]); walkTo(at); }
  };
  field.oninput = () => {
    const q = field.value.trim().toLowerCase(), was = rows[at]; query = q.length > 2;
    nodes.forEach(n => { n.hit = query && ((n.name || '').toLowerCase().includes(q) || n.stats.some(x => x.toLowerCase().includes(q))); });
    const hits = order.filter(n => n.hit); rows = hits.length ? hits : order;
    at = Math.max(0, hits.length ? hits.findIndex(n => (n.name || '').toLowerCase().includes(q)) : rows.indexOf(was));
    draw(); $(`#${canvas.id}-n`).textContent = query ? `${plural(hits.length, 'passiva')}${hits.length ? ', Enter vai até lá' : ''}` : '';
  };
  field.onkeydown = e => { if (e.key === 'Enter' && query && rows !== order) list.focus(); };
  paintRow();
  return { draw, fit: () => { moved = false; fit(); draw(); }, zoom: f => zoomAt(f, W / 2, H / 2), focus: n => { focus(n); at = Math.max(0, rows.indexOf(n)); } };
}

/* art of a node as the background of an element */
function spriteOn(el, img, [x, y, w, h], size) {
  if (!img) return;
  const k = size / w; el.style.backgroundImage = `url("${img.src}")`; el.style.backgroundSize = `${img.width * k}px ${img.height * k}px`; el.style.backgroundPosition = `${-x * k}px ${-y * k}px`; el.style.height = `${h * k}px`;
}
async function paintNodeArt(root = document) {
  const boxes = $$('[data-node-art]', root); if (!boxes.length) return;
  const img = await loadImg('img/tree/skills.webp'), rects = T.art.sprites['skills.webp'];
  boxes.forEach(el => { const rect = rects[T.art.icons[el.dataset.nodeArt]]; if (rect) spriteOn(el, img, rect, el.offsetWidth || 34); });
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
/* alguns pontos trazem o caminho do ícone no meio dos mods */
const nodeLines = ([, , , , lines]) => lines.filter(l => !l.includes('.dds') && !/\bArt\/2DArt/.test(l));
/* the points the game gives for free have no stats */
const isStart = ([, , kind, , stats]) => !stats.length && kind !== 'jewel';
const spentPoints = () => D.tree.mine.filter(id => T.nodes[id] && !isStart(T.nodes[id])).length;
function buildPassive(filterAsc, planIds, sheets) {
  const mine = new Set(D.tree.mine), plan = new Set(planIds), nodes = [], byId = {}, sp = sheets?.sp;
  for (const [id, n] of Object.entries(T.nodes)) {
    const [x, y, kind, name, lines, asc, g, o] = n, stats = nodeLines(n);
    if (filterAsc ? asc !== filterAsc : asc) continue;
    if (kind === 'start') continue;
    const m = mine.has(+id), p = plan.has(+id);
    const st = m && isStart(n) ? 'start' : m && p ? 'both' : m ? 'extra' : p ? 'plan' : 'none';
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
const NODE_STATES = { both: 'alocado, como no guia', extra: 'alocado, fora do guia', plan: 'o guia pede', start: '', none: '' };
const TIP_LINES = 8;
const nodeTip = (name, note, stats) => `<b>${esc(name || 'Passiva')}</b>${note ? `<div class="d">${esc(note)}</div>` : ''}${stats.slice(0, TIP_LINES).map(l => `<div class="Mexplicit">${esc(l)}</div>`).join('')}`;
const describePassive = n => nodeTip(n.name, NODE_STATES[n.st], n.stats);

const treeSearch = id => `<input class="inp xs" id="${id}-q" style="width:220px;margin-left:8px" placeholder="Buscar passiva" aria-label="Buscar passiva ou efeito"><span class="m xs" id="${id}-n" role="status"></span>`;
const treeBox = (id, label, { legend = '', act = '' } = {}) => `<section class="pan fill map"><ul class="tl" id="${id}-list" role="listbox" tabindex="0" aria-label="${label}, passivas" aria-describedby="${id}-keys"></ul><p class="tlk" id="${id}-keys">Setas andam pelas passivas, Page Up e Page Down pulam ${TREE_PAGE}${act ? `, Enter ${act}` : ""}</p><canvas id="${id}" aria-hidden="true"></canvas><div class="leg" id="${id}-leg">${legend}</div><div class="zoom">${button('', { icon: 'plus', name: 'Aproximar', data: 'data-z="in"' })}${button('', { icon: 'minus', name: 'Afastar', data: 'data-z="out"' })}${button('', { icon: 'fit', name: 'Ver tudo', data: 'data-z="fit"' })}</div></section>`;
const onZoom = view => $$('[data-z]').forEach(b => { b.onclick = () => b.dataset.z === 'fit' ? view.fit() : view.zoom(b.dataset.z === 'in' ? 1.4 : 1 / 1.4); });
const legendDot = (kind, text) => `<span><i class="tk-${kind}" style="background:var(${TREE_COLORS[kind]})"></i>${text}</span>`;
