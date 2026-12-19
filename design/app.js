const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NF = {};
const fmt = (n, d = 0) => n == null || isNaN(n) ? '—' : (NF[d] ??= new Intl.NumberFormat('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: d })).format(n);
const sgn = (n, d = 0) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n), d);
const pct = (a, b) => b ? (a / b - 1) * 100 : 0;
const tip = (...parts) => parts.map(p => String(p).replace(/\|/g, '/')).join('|');

let D, T, A;
const store = (() => { try { return JSON.parse(localStorage.getItem('poe2lab') || '{}') } catch { return {} } })();
const state = Object.assign({ stage: '1 Button (armour break)', slot: 'Weapon 1', gearSet: 'atual', wset: 1, treeStage: null, atlas: [], atlasFilter: null, buildTab: 'gemas', history: [] }, store, window.claude?.hot?.data || {});
if (!state.lab || typeof state.lab !== 'object') state.lab = {};
const save = () => { try { localStorage.setItem('poe2lab', JSON.stringify(state)) } catch {} };
window.claude?.hot?.snapshot?.(() => JSON.parse(JSON.stringify(state)));

const DMG = [['Physical', 'Físico', '--phys'], ['Cold', 'Frio', '--cold'], ['Lightning', 'Raio', '--light'], ['Chaos', 'Caos', '--chaos'], ['Fire', 'Fogo', '--fire']];
const RES = [['FireResist', 'Fogo', '--fire'], ['ColdResist', 'Frio', '--cold'], ['LightningResist', 'Raio', '--light'], ['ChaosResist', 'Caos', '--chaos']];
const GEMC = { Str: '--str', Dex: '--dex', Int: '--int', White: '--white' };
const RAR = { Unique: '--unique', Rare: '--rare', Magic: '--magic', Normal: '--ink' };
const SLOTPT = { 'Weapon 1': 'Arma principal', 'Weapon 2': 'Secundária', 'Weapon 1 Swap': 'Arma principal II', 'Weapon 2 Swap': 'Secundária II', Helmet: 'Elmo', 'Body Armour': 'Corpo', Gloves: 'Luvas', Boots: 'Botas', Amulet: 'Amuleto', 'Ring 1': 'Anel 1', 'Ring 2': 'Anel 2', Belt: 'Cinto', 'Flask 1': 'Frasco 1', 'Flask 2': 'Frasco 2', 'Charm 1': 'Charm 1', 'Charm 2': 'Charm 2', 'Charm 3': 'Charm 3' };
const STAGEPT = s => s.replace('Act ', 'Ato ').replace('Level', 'nível').replace('Early maps', 'Primeiros mapas');
const B = () => D.base;
const LIST = new Intl.ListFormat('pt-BR');
const stageOf = name => D.stages.find(s => s.name === name) || D.stages[D.stages.length - 2];
const mainGroup = () => D.groups[D.main - 1];
const myGems = () => new Set(D.groups.flatMap(g => g.gems.map(x => x.name)));
const allGems = () => [...D.groups.flatMap(g => g.gems), ...D.supports];

const NAVI = {
  personagem: '<circle cx="12" cy="7" r="4"/><path d="M4 21c1-5 4.5-7 8-7s7 2 8 7"/>',
  atributos: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  equipamento: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z"/>',
  dano: '<path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/>',
  gemas: '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6M2 9h20"/>',
  arvore: '<circle cx="12" cy="12" r="2.5"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="18" r="2"/><path d="m7 7 3.2 3.2M17 7.5l-3.3 3M7.5 17.5l3-3.5M16.5 16.5l-2.8-2.8"/>',
  atlas: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
  build: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8"/>',
  progressao: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="m19 9-5 5-4-4-3 3"/>',
  lab: '<path d="M10 2v7.31M14 9.3V1.99M8.5 2h7M14 9.3a6.5 6.5 0 1 1-4 0M5.52 16h12.96"/>',
  compras: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.6 12.4a1 1 0 0 0 1 .8h9.7a1 1 0 0 0 1-.8L21 7H6"/>',
  assistente: '<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5Z"/><path d="M9 11h.01M13 11h.01M17 11h.01"/>',
  config: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M4.9 4.9 7 7m10 10 2.1 2.1M2 12h3m14 0h3M4.9 19.1 7 17M17 7l2.1-2.1"/>'
};
const ICO = {
  ext: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  flask: NAVI.lab,
  copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>'
};
const svgI = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;

function gemIcon(color, support, cls = 'gem') {
  const c = `var(${GEMC[color] || '--white'})`;
  return support ? `<svg class="${cls}" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="${c}"/></svg>` : `<svg class="${cls}" viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 28 9v14l-12 7-12-7V9Z" fill="${c}"/></svg>`;
}
function gem(name, support, cls = 'gem') {
  const src = D.art?.gems?.[name];
  if (src) return `<img class="${cls}${support ? ' sup' : ''}" src="${esc(api.art(src))}" alt="" width="64" height="64">`;
  return gemIcon(allGems().find(g => g.name === name)?.color || 'White', support, cls);
}
function itemImg(name, base) {
  const src = D.art?.items?.[name] || D.art?.items?.[base];
  return src ? `<img src="${esc(api.art(src))}" alt="">` : '';
}

/* gráficos */
const ro = new ResizeObserver(es => es.forEach(e => e.target.isConnected && e.target._draw?.()));
function mount(el, draw) { el._draw = draw; ro.observe(el); draw(); }
let AFTER = [], UID = 0;
const box = (draw, cls = '') => { const id = 'ch' + ++UID; AFTER.push(() => draw($('#' + id))); return `<div class="chart ${cls}" id="${id}"></div>`; };
function scale(max, min = 0, n = 6) {
  const span = max - min || Math.abs(max) || 1, p = 10 ** Math.floor(Math.log10(span / n));
  const step = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => span / s <= n);
  return { step, lo: Math.floor(min / step) * step, hi: Math.ceil(max / step) * step };
}
const axf = v => Math.abs(v) >= 10000 ? fmt(v / 1000, v % 1000 ? 1 : 0) + ' mil' : fmt(v, v % 1 ? 1 : 0);
const tw = s => String(s).length * 6.9;
const vt = (v, lo, hi) => hi > lo ? Math.max(0, Math.min(1, (v - lo) / (hi - lo))) : null;

function xyChart(el, { xs, series, xfmt = String, xtip = xfmt, yfmt = v => fmt(v), endf, zero = true, ref, n = 5, dots = false, extra, band, L: fixL, R: fixR }) {
  mount(el, () => {
    const W = el.clientWidth, H = el.clientHeight || 220; if (W < 160) return;
    const refs = [].concat(ref || []), all = series.flatMap(s => s.values).concat(refs.map(r => r.value));
    const sc = scale(Math.max(...all), zero ? Math.min(0, ...all) : Math.min(...all), n);
    const ends = endf === false ? [] : series.map(s => (endf || yfmt)(s.values.at(-1), s));
    const L = fixL ?? Math.max(tw(axf(sc.lo)), tw(axf(sc.hi))) + 10, R = fixR ?? Math.max(14, ...ends.map(t => tw(t) + 14)), Tp = 12, Bt = 24, bw = (W - L - R) / xs.length;
    const x = i => band ? L + bw * (i + .5) : L + (W - L - R) * (xs.length < 2 ? .5 : i / (xs.length - 1));
    const y = v => Tp + (H - Tp - Bt) * (1 - (v - sc.lo) / (sc.hi - sc.lo));
    let g = '';
    for (let v = sc.lo; v <= sc.hi + 1e-9; v += sc.step) g += `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${esc(axf(v))}</text>`;
    const lw = Math.max(...xs.map(v => tw(xfmt(v)))) + 10; let lastX = -1e9;
    xs.forEach((v, i) => { if (x(i) - lastX >= lw && x(i) + lw / 2 <= W) { lastX = x(i); g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${esc(xfmt(v))}</text>`; } });
    refs.forEach(rf => g += `<line class="ref" x1="${L}" x2="${W - R}" y1="${y(rf.value)}" y2="${y(rf.value)}"/><text class="ref-t" x="${L + 6}" y="${y(rf.value) - 6}">${esc(rf.label)} ${esc(yfmt(rf.value))}</text>`);
    const base = y(Math.max(sc.lo, 0));
    series.forEach(s => {
      const pts = s.values.map((v, i) => [x(i), y(v)]), d = 'M' + pts.map(p => p.join(',')).join('L');
      if (s.area) g += `<path d="${d}L${pts.at(-1)[0]},${base}L${pts[0][0]},${base}Z" fill="var(${s.color})" opacity=".12"/>`;
      g += `<path d="${d}" fill="none" stroke="var(${s.color})" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (dots) g += pts.map(p => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="var(${s.color})" stroke="var(--panel2)" stroke-width="2"/>`).join('');
      else g += `<circle cx="${pts.at(-1)[0]}" cy="${pts.at(-1)[1]}" r="4" fill="var(${s.color})" stroke="var(--panel2)" stroke-width="2"/>`;
    });
    let prev = -1e9;
    series.map((s, k) => ({ yy: y(s.values.at(-1)), t: ends[k] })).filter(e => e.t != null).sort((a, z) => a.yy - z.yy).forEach(e => { if (e.yy - prev >= 14) { prev = e.yy; g += `<text class="lbl" x="${x(xs.length - 1) + 8}" y="${e.yy + 4}">${esc(e.t)}</text>`; } });
    g += `<g class="hv" style="display:none"><line y1="${Tp}" y2="${H - Bt}" stroke="var(--ink2)"/>${series.map(s => `<circle r="5" fill="var(${s.color})" stroke="var(--panel2)" stroke-width="2"/>`).join('')}</g>`;
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(series.map(s => s.name).join(', '))}">${g}<rect x="${L - 6}" y="0" width="${W - L - R + 12}" height="${H}" fill="transparent" class="hit"/></svg>`;
    const svg = el.firstChild, hv = $('.hv', svg), dts = hv.querySelectorAll('circle');
    const at = e => { const r = svg.getBoundingClientRect(); return Math.max(0, Math.min(xs.length - 1, Math.round(band ? (e.clientX - r.left - L) / bw - .5 : (e.clientX - r.left - L) / (W - L - R) * (xs.length - 1)))); };
    $('.hit', svg).onpointermove = e => {
      const i = at(e); hv.style.display = ''; hv.firstChild.setAttribute('x1', x(i)); hv.firstChild.setAttribute('x2', x(i));
      series.forEach((s, k) => { dts[k].setAttribute('cx', x(i)); dts[k].setAttribute('cy', y(s.values[i])); });
      showTip(e, [xtip(xs[i]), ...series.map(s => `${s.name}: ${(s.tipf || yfmt)(s.values[i], i)}`), ...(extra ? extra(i) : [])]);
    };
    $('.hit', svg).onpointerleave = () => { hv.style.display = 'none'; hideTip(); };
  });
}

function colChart(el, { labels, values, sel, vfmt = v => fmt(v), color = '--c1', dim, n = 4, tipf, xlab = true, L: fixL }) {
  mount(el, () => {
    const W = el.clientWidth, H = el.clientHeight || 160; if (W < 160) return;
    const vs = values.filter(v => v != null), sc = scale(Math.max(...vs), 0, n);
    const L = fixL ?? tw(axf(sc.hi)) + 10, R = 8, Tp = 16, Bt = xlab ? 22 : 6, band = (W - L - R) / labels.length, bw = Math.min(24, band * .62);
    const y = v => Tp + (H - Tp - Bt) * (1 - v / sc.hi), mx = Math.max(...vs);
    let g = '';
    for (let v = 0; v <= sc.hi + 1e-9; v += sc.step) g += `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${esc(axf(v))}</text>`;
    const fitAll = Math.max(...vs.map(v => tw(vfmt(v)))) <= band - 2;
    labels.forEach((lab, i) => {
      const v = values[i], cx = L + band * (i + .5), on = sel == null || lab === sel;
      if (v != null && v > 0) {
        const x0 = cx - bw / 2, yt = y(v), r = Math.min(4, (y(0) - yt) / 2);
        g += `<path d="M${x0},${y(0)}V${yt + r}Q${x0},${yt} ${x0 + r},${yt}H${x0 + bw - r}Q${x0 + bw},${yt} ${x0 + bw},${yt + r}V${y(0)}Z" fill="var(${on ? color : dim || '--tick'})"/>`;
        if (fitAll || lab === sel || v === mx) g += `<text class="${on && sel != null ? 'lbl' : ''}" x="${cx}" y="${yt - 5}" text-anchor="middle">${esc(vfmt(v))}</text>`;
      }
      if (xlab) g += `<text x="${cx}" y="${H - 5}" text-anchor="middle">${esc(lab)}</text>`;
      g += `<rect x="${cx - band / 2}" y="0" width="${band}" height="${H}" fill="transparent" data-tip="${esc(tip(...(tipf ? tipf(i) : [lab, v == null ? '—' : vfmt(v)])))}"/>`;
    });
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(labels.map((l, i) => `${l}: ${values[i] == null ? '—' : vfmt(values[i])}`).join(', '))}">${g}</svg>`;
  });
}

function radar(el, { axes, series, vfmt = v => fmt(v) }) {
  mount(el, () => {
    const W = el.clientWidth; if (W < 160) return;
    const r = Math.max(40, Math.min(W / 2 - 64, 104)), H = r * 2 + 44, cx = W / 2, cy = r + 22;
    const sc = scale(Math.max(...series.flatMap(s => s.values)), 0, 4), N = axes.length;
    const pt = (i, v) => { const a = -Math.PI / 2 + i * 2 * Math.PI / N, k = v / sc.hi * r; return [cx + k * Math.cos(a), cy + k * Math.sin(a)]; };
    let g = '';
    for (let v = sc.step; v <= sc.hi + 1e-9; v += sc.step) g += `<polygon points="${axes.map((_, i) => pt(i, v).join(',')).join(' ')}" fill="none" class="grid-l"/>`;
    g += `<text x="${pt(0, sc.hi / 2)[0] + 4}" y="${pt(0, sc.hi / 2)[1] + 4}" class="tk">${esc(axf(sc.hi / 2))}</text><text x="${pt(0, sc.hi)[0] + 4}" y="${pt(0, sc.hi)[1] + 12}" class="tk">${esc(axf(sc.hi))}</text>`;
    axes.forEach((a, i) => {
      const [ex, ey] = pt(i, sc.hi), [lx, ly] = pt(i, sc.hi * 1.12), anc = Math.abs(lx - cx) < 4 ? 'middle' : lx > cx ? 'start' : 'end';
      g += `<line class="grid-l" x1="${cx}" y1="${cy}" x2="${ex}" y2="${ey}"/><text x="${lx}" y="${ly + (ly < cy - 4 ? -2 : ly > cy + 4 ? 12 : 4)}" text-anchor="${anc}">${esc(a.label)} <tspan class="lbl">${esc(vfmt(series[0].values[i]))}</tspan></text>`;
    });
    series.forEach(s => {
      const pts = s.values.map((v, i) => pt(i, v));
      g += `<polygon points="${pts.map(p => p.join(',')).join(' ')}" fill="var(${s.color})" fill-opacity=".12" stroke="var(${s.color})" stroke-width="2" stroke-linejoin="round"/>`;
      g += pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="var(${s.color})" stroke="var(--panel2)" stroke-width="2"/><circle cx="${p[0]}" cy="${p[1]}" r="12" fill="transparent" data-tip="${esc(tip(axes[i].label, `${s.name}: ${vfmt(s.values[i])}`, ...(axes[i].tip || [])))}"/>`).join('');
    });
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(axes.map((a, i) => `${a.label} ${vfmt(series[0].values[i])}`).join(', '))}">${g}</svg>`;
  });
}

function gauge({ value, cap, max = 100, color, label, unit = '%', sub }) {
  const R = 42, cx = 60, cy = 54, p = a => [cx + R * Math.cos(a * Math.PI / 180), cy + R * Math.sin(a * Math.PI / 180)];
  const arc = (a1, a2) => { const [x1, y1] = p(a1), [x2, y2] = p(a2); return `M${x1} ${y1}A${R} ${R} 0 ${a2 - a1 > 180 ? 1 : 0} 1 ${x2} ${y2}`; };
  const t = Math.max(0, Math.min(1, value / max)), av = 150 + 240 * t, ac = 150 + 240 * cap / max, [t1, t2] = [p(ac), [cx + (R + 8) * Math.cos(ac * Math.PI / 180), cy + (R + 8) * Math.sin(ac * Math.PI / 180)]];
  const short = value < cap;
  return `<div class="gauge" data-tip="${esc(tip(label, `${fmt(value)}${unit}`, short ? `faltam ${fmt(cap - value)}${unit} para ${fmt(cap)}${unit}` : 'no limite'))}"><svg viewBox="0 0 120 92" role="img" aria-label="${esc(`${label} ${fmt(value)}${unit}, limite ${fmt(cap)}${unit}`)}">
    <path d="${arc(150, 390)}" fill="none" stroke="var(--track)" stroke-width="8" stroke-linecap="round"/>
    ${t > 0 ? `<path d="${arc(150, Math.max(151, av))}" fill="none" stroke="var(${color})" stroke-width="8" stroke-linecap="round"/>` : ''}
    <line x1="${t1[0] - (t2[0] - t1[0])}" y1="${t1[1] - (t2[1] - t1[1])}" x2="${t2[0]}" y2="${t2[1]}" stroke="var(--ink)" stroke-width="2"/>
    <text x="60" y="60" text-anchor="middle" class="gv">${fmt(value)}${unit}</text></svg>
    <span class="gl"><i style="background:var(${color})"></i>${esc(label)}</span><small class="${short ? 'short' : ''}">${esc(sub ?? (short ? `faltam ${fmt(cap - value)}` : 'no limite'))}</small></div>`;
}

function heat({ cols, rows, norm = 'col', scaleNote }) {
  const cells = rows.flatMap(r => cols.map(c => r.vals[c.key])).filter(v => v != null);
  const gl = Math.min(...cells), gh = Math.max(...cells);
  const rng = c => { const vs = rows.map(r => r.vals[c.key]).filter(v => v != null); return norm === 'global' ? [gl, gh] : norm === 'abs' ? [0, Math.max(...vs.map(Math.abs))] : [Math.min(...vs), Math.max(...vs)]; };
  const R = cols.map(rng);
  const cell = (r, c, k) => {
    const v = r.vals[c.key], [lo, hi] = R[k];
    if (v == null) return `<span class="hc z">—</span>`;
    const miss = c.bad ? c.bad(v) : 0, neg = norm === 'abs' && v < 0 || miss > 0, t = norm === 'abs' ? (hi ? Math.abs(v) / hi : 0) : vt(v, lo, hi), pc = miss > 0 ? Math.round(30 + 40 * Math.min(1, miss / 50)) : t == null ? 0 : Math.round(10 + 72 * t);
    const bg = neg ? `color-mix(in srgb,var(--loss) ${pc}%,var(--panel))` : t == null || v === 0 ? 'var(--panel)' : `color-mix(in srgb,var(--c1) ${pc}%,var(--panel))`;
    return `<span class="hc${pc > 58 && !neg ? ' dk' : ''}${v === 0 ? ' z' : ''}" style="background:${bg}" data-tip="${esc(tip(r.label, `${c.label}: ${(c.tipf || c.fmt || fmt)(v)}`, ...(miss > 0 ? [`faltam ${fmt(miss)}`] : []), ...(r.tip || [])))}">${esc((c.fmt || fmt)(v))}</span>`;
  };
  return `<div class="heat" style="grid-template-columns:minmax(64px,1.3fr) repeat(${cols.length},minmax(40px,1fr))" role="table">
    <span class="hh rh" role="columnheader"></span>${cols.map(c => `<span class="hh" role="columnheader">${esc(c.label)}</span>`).join('')}
    ${rows.map(r => `<span class="rl" role="rowheader">${r.icon || ''}<span>${esc(r.label)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span></span>${cols.map((c, k) => cell(r, c, k)).join('')}`).join('')}</div>
    <div class="heat-scale"><span>menor</span><i></i><span>maior</span>${scaleNote ? `<span>· ${esc(scaleNote)}</span>` : ''}</div>`;
}

function diverge(items, { vfmt = v => sgn(v, 1) + '%', max, tone } = {}) {
  const m = max ?? Math.max(...items.map(i => Math.abs(i.value)), 1e-9);
  return `<div class="div">${items.map(i => { const w = Math.abs(i.value) / m * 50, good = tone ? tone(i) : i.value >= 0; return `<div class="dr"${i.tip ? ` data-tip="${esc(tip(...i.tip))}"` : ''}><div class="dl">${i.icon || ''}<span>${esc(i.label)}${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</span></div><div class="dt">${Math.abs(i.value) > 1e-6 ? `<i class="${good ? 'up' : 'dn'}" style="${i.value < 0 ? `right:50%` : `left:50%`};width:${Math.max(.6, w)}%"></i>` : ''}</div><b class="dv">${esc(vfmt(i.value, i))}</b>${i.note ? `<span class="note">${esc(i.note)}</span>` : ''}</div>`; }).join('')}</div>`;
}

function spark(values, color = '--c1') {
  const lo = Math.min(...values), hi = Math.max(...values), w = 100, h = 26;
  const pts = values.map((v, i) => [i / (values.length - 1) * w, hi > lo ? h - 2 - (v - lo) / (hi - lo) * (h - 4) : h / 2]);
  const d = 'M' + pts.map(p => p.map(n => n.toFixed(1)).join(',')).join('L');
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}L${w},${h}L0,${h}Z" fill="var(${color})" opacity=".12"/><path d="${d}" fill="none" stroke="var(${color})" stroke-width="1.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>`;
}
const tile = ({ label, value, sub, sp, tone, tipl, color = '--c1' }) => `<div class="tile"${tipl ? ` data-tip="${esc(tip(...tipl))}"` : ''}><span class="tl">${label}</span><b class="tv${tone ? ' ' + tone : ''}">${value}</b>${sub ? `<small>${sub}</small>` : ''}${sp ? spark(sp, color) : ''}</div>`;
const pnl = (cls, title, side, body) => `<section class="pnl ${cls}"><div class="pnl-h"><h3>${title}</h3>${side ? `<p>${side}</p>` : ''}</div>${body}</section>`;

function rank(items, { vfmt = v => fmt(v), max, color = '--c1' } = {}) {
  const m = max ?? Math.max(...items.map(i => Math.abs(i.value)), 1e-9);
  return `<div class="rank">${items.map(i => `<div class="r"${i.tip ? ` data-tip="${esc(tip(...i.tip))}"` : ''}><div class="l">${i.icon || ''}<span>${esc(i.label)}${i.sub ? ` <small>${esc(i.sub)}</small>` : ''}</span></div><div class="v">${esc(vfmt(i.value))}</div><div class="t"><div class="f" style="width:${Math.max(.5, Math.abs(i.value) / m * 100)}%;background:var(${i.color || color})"></div></div>${i.note ? `<div class="note">${esc(i.note)}</div>` : ''}</div>`).join('')}</div>`;
}
function bullet(label, value, cap, max, color, unit = '%') {
  const short = value < cap;
  return `<div class="bullet" data-tip="${esc(tip(label, `${fmt(value)}${unit}`, short ? `faltam ${fmt(cap - value)}${unit} para ${fmt(cap)}${unit}` : 'no limite'))}"><span>${esc(label)}</span><div class="t"><div class="f" style="width:${Math.max(0, Math.min(value, max)) / max * 100}%;background:var(${color})"></div><div class="cap" style="left:${cap / max * 100}%"></div></div><b class="${short ? 'short' : ''}">${fmt(value)}${unit}</b></div>`;
}
function stack(items, { thin } = {}) {
  const live = items.filter(i => i.value > 0), total = live.reduce((a, i) => a + i.value, 0) || 1;
  return `<div class="stack${thin ? ' thin' : ''}" role="img" aria-label="${esc(live.map(i => `${i.label} ${fmt(i.value / total * 100, 1)}%`).join(', '))}">${live.map(i => `<i style="flex:${i.value};background:var(${i.color})" data-tip="${esc(tip(i.label, `${fmt(i.value, 1)} por golpe`, `${fmt(i.value / total * 100, 1)}%`))}"></i>`).join('')}</div><div class="stack-leg">${live.map(i => `<span><i style="background:var(${i.color})"></i>${esc(i.label)} <b>${fmt(i.value / total * 100, i.value / total < .1 ? 1 : 0)}%</b></span>`).join('')}</div>`;
}
const legend = items => `<div class="legend">${items.map(i => `<span><i style="background:var(${i.color})"></i>${esc(i.label)}</span>`).join('')}</div>`;
const tableView = (head, rows) => `<button type="button" class="table-toggle" data-toggle aria-expanded="false">Ver tabela</button><div class="scroll" hidden>${table(head, rows)}</div>`;
const table = (head, rows) => `<table class="tbl"><thead><tr>${head.map((h, i) => `<th class="${i ? 'n' : ''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td class="${i ? 'n' : ''}">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const sec = (title, side, body) => `<section class="sec"><div class="sec-h"><h2>${title}</h2>${side ? `<p>${side}</p>` : ''}</div>${body}</section>`;

/* tooltip */
const TIP = $('#tip');
function showTip(e, lines, game) {
  TIP.replaceChildren(); TIP.classList.toggle('game', !!game);
  lines.forEach((l, i) => { const el = document.createElement(i ? 'div' : 'b'); el.textContent = l; if (!i) el.style.display = 'block'; if (i === 1 && game) el.className = 'st'; TIP.append(el); });
  TIP.hidden = false;
  const r = TIP.getBoundingClientRect();
  TIP.style.left = Math.min(innerWidth - r.width - 8, e.clientX + 14) + 'px';
  TIP.style.top = Math.max(8, Math.min(innerHeight - r.height - 8, e.clientY + 14)) + 'px';
}
function hideTip() { TIP.hidden = true; }
document.addEventListener('pointermove', e => { const t = e.target.closest?.('[data-tip]'); if (t) showTip(e, t.dataset.tip.split('|')); });
document.addEventListener('pointerout', e => { if (e.target.closest?.('[data-tip]')) hideTip(); });

/* ficha do personagem; no laboratório mostra o cenário com a diferença */
function delta(now, base, d = 0, inv) {
  if (now == null || base == null || Math.abs(now - base) < (d ? .05 : .5)) return '';
  return `<span class="delta ${(now > base) !== !!inv ? 'up' : 'down'}">${sgn(now - base, d)}</span>`;
}
function portrait() {
  const p = D.char.portrait; if (!p) return '<span></span>';
  return `<svg class="face" viewBox="${p.rect[0] + 380} ${p.rect[1] + 260} 740 740" aria-hidden="true"><image href="img/tree/${esc(p.sheet)}"/></svg>`;
}
function renderHud() {
  const b = B(), s = location.hash.slice(1) === 'lab' && LAB.result ? LAB.result : null, v = k => s ? s[k] : b[k];
  const row = (l, k, c, cls = '') => `<div class="${cls}"><dt><i style="background:var(${c})"></i>${l}</dt><dd>${fmt(v(k))}${s ? delta(s[k], b[k]) : ''}</dd></div>`;
  const mh = D.maxhit[D.char.level], A = D.attributes, st = attrStage();
  const c = D.combined, adj = [['DPS', 'DPS'], ['Vida', 'Life'], ['EHP', 'TotalEHP'], ['Spirit livre', 'SpiritUnreserved']];
  $('#hud').innerHTML = `
    <div class="hud-id">${portrait()}<div><b>${esc(D.char.class)} · ${esc(D.char.asc)}</b><span>nível ${D.char.level}, ${esc(mainGroup().gems[0].name)}</span></div></div>
    ${s ? '<div class="scen hide-c">Mostrando o cenário do laboratório</div>' : ''}
    <div class="hud-dps"><span class="lab">DPS</span><span class="v num">${fmt(v('CombinedDPS'))}${s ? delta(s.CombinedDPS, b.CombinedDPS) : ''}</span></div>
    <dl class="hud-rows" style="margin:0">${row('Vida', 'Life', '--life')}${row('Escudo de energia', 'EnergyShield', '--es', 'opt')}${row('Vida efetiva', 'TotalEHP', '--c1')}${row('Mana', 'Mana', '--mana', 'opt')}
      <div><dt><i style="background:var(--spirit)"></i>Spirit livre</dt><dd style="${v('SpiritUnreserved') < 0 ? 'color:var(--loss)' : ''}">${fmt(v('SpiritUnreserved'))}${s ? delta(s.SpiritUnreserved, b.SpiritUnreserved) : ''}</dd></div></dl>
    <div class="hide-c"><h3>Resistências</h3><div class="bullets" style="margin-top:8px">${RES.map(([k, l, c]) => bullet(l, v(k), 75, 90, c)).join('')}</div></div>
    <div class="hide-c"><h3>Atributos: tem / hoje / build</h3><dl class="hud-rows" style="margin:8px 0 0">${ATTR.map(([k, l, col]) => { const have = v(k), mx = st.max[k]; return `<div data-tip="${esc(tip(l, `tem ${fmt(have)}`, `exigido hoje ${fmt(A.required[k])}`, `máximo da build ${fmt(mx)}${st.driver[k] ? ` (${st.driver[k]})` : ''}`))}"><dt><i style="background:var(${col})"></i>${l}</dt><dd><span style="${have < mx ? 'color:var(--loss)' : ''}">${fmt(have)}</span> <small>/ ${fmt(A.required[k])} / ${fmt(mx)}</small></dd></div>`; }).join('')}</dl></div>
    <div class="hide-c"><h3>Maior golpe que aguenta</h3><div class="rank sm" style="margin-top:8px">${DMG.map(([k, l, col]) => `<div class="r"><div class="l">${l}</div><div class="v">${fmt(mh[k + 'MaximumHitTaken'])}</div><div class="t"><div class="f" style="width:${mh[k + 'MaximumHitTaken'] / Math.max(...DMG.map(([q]) => mh[q + 'MaximumHitTaken'])) * 100}%;background:var(${col})"></div></div></div>`).join('')}</div></div>
    <div class="hide-c"><h3>Com os ajustes</h3><dl class="hud-rows" style="margin:8px 0 0">${adj.map(([l, k]) => `<div><dt>${l}</dt><dd><small>${fmt(c[k][0])} →</small> ${fmt(c[k][1])}</dd></div>`).join('')}<div><dt>Resist.</dt><dd><small>${esc(c.Resists[0])} →</small> ${esc(c.Resists[1])}</dd></div></dl></div>`;
}

/* atributos */
const ATTR = [['Str', 'Força', '--str'], ['Dex', 'Destreza', '--dex'], ['Int', 'Inteligência', '--int']];
const SRC = ['--src0', '--c1', '--c4', '--c8', '--c5'];
const attrStage = () => D.attributes.stages.find(s => s.name === state.stage) || D.attributes.stages.at(-2);
function attrBars({ compact } = {}) {
  const A = D.attributes, st = attrStage(), srcs = A.sources;
  const top = scale(Math.max(...ATTR.flatMap(([k]) => [A.current[k], A.required[k], st.max[k]])), 0, 6).hi, P = v => v / top * 100;
  const rows = ATTR.map(([k, l]) => {
    const have = A.current[k], req = A.required[k], mx = st.max[k], miss = mx - have;
    const segs = srcs.map((s, i) => ({ s, i, v: s[k] })).filter(x => x.v > 0);
    return `<div class="ab">
      <div class="ab-h"><b>${l} <span class="num">${fmt(have)}</span></b><span class="${miss > 0 ? 'short' : 'ok'}">${miss > 0 ? `faltam ${fmt(miss)} para a build` : mx ? `sobram ${fmt(-miss)} sobre a build` : 'a build não exige'}${st.driver[k] ? ` · ${esc(st.driver[k])}` : ''}</span></div>
      <div class="ab-t" role="img" aria-label="${esc(`${l}: tem ${have}, exigido hoje ${req}, máximo da build ${mx}`)}">
        ${segs.map(x => `<i style="width:${P(x.v)}%;background:var(${SRC[x.i]})" data-tip="${esc(tip(x.s.source, `${l} +${x.v}`))}"></i>`).join('')}
        ${miss > 0 ? `<i class="gap" style="width:${P(miss)}%" data-tip="${esc(tip('Falta para a build', `${l} ${fmt(miss)}`, st.driver[k] || ''))}"></i>` : ''}
        <span class="mk req" style="left:${P(req)}%" data-tip="${esc(tip('Exigido hoje', `${l} ${req}`))}"></span>
        ${mx ? `<span class="mk max" style="left:${P(mx)}%" data-tip="${esc(tip('Máximo da build', `${l} ${mx}`, st.driver[k] || ''))}"></span>` : ''}
      </div>
      <div class="ab-k"><span style="left:${P(req)}%">hoje ${fmt(req)}</span>${mx ? `<span class="mx" style="left:${P(mx)}%">build ${fmt(mx)}</span>` : ''}</div>
      ${compact ? '' : `<small class="ab-src">${segs.map(x => `${esc(x.s.source)} ${x.v}`).join(' · ')}</small>`}
    </div>`;
  }).join('');
  return `<div class="abars">${rows}</div><div class="legend">${srcs.map((s, i) => `<span><i style="background:var(${SRC[i]})"></i>${esc(s.source)}</span>`).join('')}<span><i class="gap"></i>falta</span><span><i class="tk"></i>hoje</span><span><i class="tk dash"></i>build</span></div>`;
}
function attrHeat() {
  const A = D.attributes;
  return heat({
    norm: 'global',
    cols: ATTR.map(([k, l]) => ({ key: k, label: l, bad: v => v - A.current[k], fmt: v => v ? fmt(v) : '0' })),
    rows: A.stages.map((s, i) => ({ label: `${i + 1}. ${STAGEPT(s.name)}`, vals: Object.fromEntries(ATTR.map(([k]) => [k, s.max[k]])), tip: ATTR.filter(([k]) => s.driver[k]).map(([k, l]) => `${l}: ${s.driver[k]}`) })),
    scaleNote: 'vermelho: acima do que você tem'
  });
}
function needsTable(list) {
  const A = D.attributes, seen = new Set();
  const rows = list.filter(n => { const id = n.what + n.kind + n.Str + n.Dex + n.Int; return !seen.has(id) && seen.add(id); }).sort((a, z) => Math.max(z.Str, z.Dex, z.Int) - Math.max(a.Str, a.Dex, a.Int));
  return `<div class="scroll"><table class="tbl"><thead><tr><th>Requisito</th>${ATTR.map(([, l]) => `<th class="n">${l.slice(0, 3)}</th>`).join('')}</tr></thead><tbody>${rows.map(n => `<tr><td><span class="nm">${n.kind === 'gema' ? gem(n.what, false, 'gem sm') : ''}${esc(n.what)} <small>${n.kind === 'gema' ? `gema ${n.level}` : `${esc(SLOTPT[n.slot] || SLOTPT[INV[n.slot]] || n.slot || 'item')}`}</small></span></td>${ATTR.map(([k]) => { const v = n[k], miss = v - A.current[k]; return `<td class="n${miss > 0 ? ' miss' : v ? '' : ' z'}">${v ? fmt(v) : '—'}${miss > 0 ? ` <small>−${fmt(miss)}</small>` : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function viewAttrs() {
  const A = D.attributes, st = attrStage(), si = A.stages.indexOf(st), mg = A.mainGem, cur = mainGroup().gems[0].level;
  const miss = ATTR.map(([k, l]) => [l, st.max[k] - A.current[k]]).filter(([, m]) => m > 0);
  return `
  <header class="head"><div><h1>${miss.length ? `Para a etapa ${esc(STAGEPT(st.name))} faltam ${LIST.format(miss.map(([l, m]) => `${fmt(m)} de ${l.toLowerCase()}`))}` : `Seus atributos cobrem a etapa ${esc(STAGEPT(st.name))}`}</h1>
  <p>Máximo exigido supondo as gemas no nível 20 e os itens do plano. Troque a etapa no seletor do topo.</p></div></header>
  <div class="tiles">${ATTR.map(([k, l, c]) => tile({ label: l, value: fmt(A.current[k]), tone: A.current[k] < st.max[k] ? 'short' : '', sub: `hoje ${fmt(A.required[k])} · build ${fmt(st.max[k])}`, tipl: [l, `tem ${A.current[k]}`, `exigido hoje ${A.required[k]}`, `máximo da build ${st.max[k]}`] })).join('')}
    ${ATTR.map(([k, l]) => { const m = st.max[k] - A.current[k]; return tile({ label: `${m > 0 ? 'Falta' : 'Sobra'} de ${l.toLowerCase()}`, value: fmt(Math.abs(m)), tone: m > 0 ? 'short' : 'ok', sub: st.driver[k] ? `puxado por ${esc(st.driver[k])}` : 'sem requisito' }); }).join('')}</div>
  <div class="dash">
    ${pnl('p7 m12', 'O que você tem contra o que a build pede', 'barra: de onde vem cada ponto; marcas: exigido hoje e máximo da etapa', attrBars())}
    ${pnl('p5 m12', 'Máximo exigido por etapa', 'cada atributo, gemas no 20', attrHeat())}
    ${pnl('p6', `Requisitos da etapa ${si + 1}`, 'ordenados pelo maior; em vermelho o que você não cumpre', needsTable(st.needs))}
    ${pnl('p6', 'Requisitos do que está equipado hoje', 'gemas no nível atual e bases dos itens', needsTable(A.needs))}
    ${pnl('p12', `Destreza e inteligência do ${esc(mainGroup().gems[0].name)} por nível da gema`, 'os dois sobem juntos; força não é exigida', box(el => xyChart(el, { xs: mg.map(m => m.level), series: [{ name: 'Exigido', color: '--c1', values: mg.map(m => m.Dex) }], ref: [{ value: A.current.Dex, label: 'sua destreza' }, { value: A.current.Int, label: 'sua inteligência' }], xfmt: v => String(v), xtip: v => `gema nível ${v}${v === cur ? ' (atual)' : ''}`, endf: v => fmt(v), extra: i => [`personagem nível ${mg[i].char}+`] }), 'h-m') + tableView(['Gema', 'Personagem', 'Destreza', 'Inteligência'], mg.map(m => [m.level, m.char, m.Dex, m.Int])))}
  </div>`;
}

/* telas */
function actionGains() {
  let dps = Math.round(B().CombinedDPS), ehp = Math.round(B().TotalEHP);
  const num = s => +s.replace(/\./g, '').replace(',', '.');
  return D.actions.map(a => {
    const out = {};
    a.effects.forEach(([k, v]) => {
      const m = /^(DPS|EHP)$/.test(k) && v.match(/(?:([\d.]+)\s*)?→\s*([\d.]+)/); if (!m) return;
      const key = k.toLowerCase(), from = m[1] ? num(m[1]) : key === 'dps' ? dps : ehp, to = num(m[2]);
      out[key] = { from, to, p: pct(to, from) }; if (key === 'dps') dps = to; else ehp = to;
    });
    return out;
  });
}
function stepsTable() {
  const G = actionGains(), mx = Math.max(...G.flatMap(g => [g.dps?.p || 0, g.ehp?.p || 0]));
  const bar = (g, l) => g ? `<span class="gb" data-tip="${esc(tip(l, `${fmt(g.from)} → ${fmt(g.to)}`, sgn(g.p, 1) + '%'))}"><small class="gk">${l}</small><i style="width:${g.p / mx * 100}%"></i><b>${sgn(g.p)}%</b></span>` : `<span class="gb z"><small class="gk">${l}</small>—</span>`;
  return `<div class="steps-t"><div class="st-h"><span></span><span>Passo</span><span>Custo</span><span>DPS</span><span>EHP</span><span></span></div>${D.actions.map((a, i) => `<div class="st-r"><span class="n">${i + 1}</span><span class="tt" data-tip="${esc(tip(a.title, a.why, ...a.effects.map(([k, v]) => `${k}: ${v}`)))}"><b>${esc(a.title)}</b><small>${a.effects.filter(([k]) => !/^(DPS|EHP)$/.test(k)).map(([k, v]) => `${esc(k)} ${esc(v)}`).join(' · ') || esc(a.why)}</small></span><span><span class="chip ${a.cost === 'grátis' ? 'good' : ''}">${esc(a.cost)}</span></span>${bar(G[i].dps, 'DPS')}${bar(G[i].ehp, 'EHP')}<span class="ac">${(a.links || []).map(([l, u]) => `<a class="btn trade sm" href="${esc(u)}" target="_blank" rel="noopener">${svgI(ICO.ext)}${esc(l)}</a>`).join('')}${a.go ? `<a class="btn sm" href="${a.go}">Ver</a>` : ''}</span></div>`).join('')}</div>`;
}
function gearHeat() {
  const rows = Object.entries(D.gear).filter(([, i]) => i.drop && Object.values(i.drop).some(v => Math.abs(v) > .5))
    .sort((x, y) => (x[1].drop.CombinedDPS / B().CombinedDPS + x[1].drop.TotalEHP / B().TotalEHP) - (y[1].drop.CombinedDPS / B().CombinedDPS + y[1].drop.TotalEHP / B().TotalEHP));
  return heat({
    norm: 'abs',
    cols: [['CombinedDPS', 'DPS'], ['Life', 'Vida'], ['EnergyShield', 'ES'], ['TotalEHP', 'EHP']].map(([key, label]) => ({ key, label, fmt: v => Math.abs(v) < .5 ? '0' : fmt(v) })),
    rows: rows.map(([s, i]) => ({ label: i.name, sub: SLOTPT[s], icon: `<span class="hi">${itemImg(i.name, i.base)}</span>`, vals: Object.fromEntries(Object.entries(i.drop).map(([k, v]) => [k, -v])) })),
    scaleNote: 'escala por coluna; vermelho: a peça tira'
  });
}
function skillRank() {
  const sk = D.groups.filter(g => g.dps > 1 && g.gems.length).sort((a, z) => z.dps - a.dps), out = sk.filter(g => g !== mainGroup() && g.gems.length === 1 && g.dps > mainGroup().dps * 2);
  return rank(sk.filter(g => !out.includes(g)).map(g => ({ label: g.gems[0].name, value: g.dps, icon: gem(g.gems[0].name, false, 'gem sm'), color: g === mainGroup() ? '--c1' : '--tick' }))) + out.map(g => `<p class="sample">Fora da escala: ${esc(g.gems[0].name)} ${fmt(g.dps)} DPS, sem suporte nenhum: é o ataque padrão da arma, que o PoB calcula sem as penalidades da skill principal.</p>`).join('');
}
function viewOverview() {
  const b = B(), c = D.combined, L = D.levels, mh = D.maxhit[D.char.level], st = stageOf(state.stage), dm = b.damage;
  const res = RES.map(([k, l, col]) => gauge({ value: b[k], cap: 75, max: 90, color: col, label: l }));
  const kv = [['Armadura', fmt(b.Armour)], ['Evasão', fmt(b.Evasion)], ['Chance de evasão', fmt(b.EvadeChance) + '%'], ['Bloqueio', fmt(b.BlockChance) + '%'], ['Regen. de vida', fmt(b.LifeRegenRecovery, 1) + '/s'], ['Leech de vida', fmt(b.LifeLeechGainRate, 1) + '/s'], ['Regen. de mana', fmt(b.ManaRegenRecovery, 1) + '/s'], ['Leech de mana', fmt(b.ManaLeechGainRate, 1) + '/s'], ['Custo de mana', fmt(b.ManaCost)], ['Movimento', sgn((b.EffectiveMovementSpeedMod - 1) * 100) + '%'], ['Chance de acerto', fmt(b.HitChance) + '%'], ['Crítico', `${fmt(b.CritChance, 1)}% × ${fmt(b.CritMultiplier * 100)}%`]];
  return `
  <header class="head"><div><h1>${c.parts.length ? `Os ajustes testados juntos levam o DPS de ${fmt(c.DPS[0])} para ${fmt(c.DPS[1])} e o EHP de ${fmt(c.TotalEHP[0])} para ${fmt(c.TotalEHP[1])}` : `${fmt(b.CombinedDPS)} de DPS e ${fmt(b.TotalEHP)} de vida efetiva`}</h1>
  <p>${c.parts.length ? `Conta do Path of Building com ${esc(LIST.format(c.parts))}.` : 'Nenhum dos ajustes que testo no Path of Building melhora este personagem.'}</p></div></header>
  <div class="tiles">
    ${tile({ label: 'DPS', value: fmt(b.CombinedDPS), sub: `${fmt(c.DPS[1])} com os ajustes`, sp: D.stages.map(s => s.dps), tipl: ['DPS', `hoje ${fmt(b.CombinedDPS)}`, `com os ajustes ${fmt(c.DPS[1])}`, 'linha: DPS nas ' + D.stages.length + ' etapas da build'] })}
    ${tile({ label: 'Vida', value: fmt(b.Life), sub: `${fmt(c.Life[1])} com os ajustes`, sp: L.map(l => l.Life), color: '--life', tipl: ['Vida', `hoje ${fmt(b.Life)}`, `com os ajustes ${fmt(c.Life[1])}`, `linha: nível ${L[0].level} a 100, ${fmt(L[0].Life)} → ${fmt(L.at(-1).Life)}`] })}
    ${tile({ label: 'Escudo de energia', value: fmt(b.EnergyShield), sub: 'não muda com o nível', sp: L.map(l => l.EnergyShield), color: '--es' })}
    ${tile({ label: 'Vida efetiva (EHP)', value: fmt(b.TotalEHP), sub: `${fmt(c.TotalEHP[1])} com os ajustes`, sp: L.map(l => l.TotalEHP), tipl: ['EHP', `hoje ${fmt(b.TotalEHP)}`, `com os ajustes ${fmt(c.TotalEHP[1])}`, `linha: nível ${L[0].level} a 100, ${fmt(L[0].TotalEHP)} → ${fmt(L.at(-1).TotalEHP)}`] })}
    ${tile({ label: 'Mana', value: fmt(b.Mana), sub: `custo ${fmt(b.ManaCost)} por uso`, sp: L.map(l => l.Mana), color: '--mana', tipl: ['Mana', `linha: nível ${L[0].level} a 100, ${fmt(L[0].Mana)} → ${fmt(L.at(-1).Mana)}`] })}
    ${tile({ label: 'Spirit livre', value: fmt(b.SpiritUnreserved), tone: b.SpiritUnreserved < 0 ? 'short' : '', sub: `${fmt(b.Spirit - b.SpiritUnreserved)} reservado de ${fmt(b.Spirit)}`, tipl: ['Spirit livre', `${fmt(b.Spirit)} de Spirit`, `${fmt(b.Spirit - b.SpiritUnreserved)} reservado`, `com os ajustes ${fmt(c.SpiritUnreserved[1])}`] })}
  </div>
  <div class="dash">
    ${pnl('p4 m12', 'Resistências', 'limite de 75%; marca branca', `<div class="gauges">${res.join('')}</div>` + table(['Tipo', 'Hoje', 'Com ajustes', 'Maior golpe'], RES.map(([k, l], i) => [l, b[k] + '%', i < 3 ? String(c.Resists[1]).split('/')[i].trim() + '%' : '—', fmt(b[k.replace('Resist', 'MaximumHitTaken')])])))}
    ${pnl('p4', 'Maior golpe que aguenta', `por tipo de dano, nível ${D.char.level}`, box(el => radar(el, { axes: DMG.map(([k, l]) => ({ label: l, tip: [`nível 90: ${fmt(D.maxhit['90'][k + 'MaximumHitTaken'])}`, `nível 100: ${fmt(D.maxhit['100'][k + 'MaximumHitTaken'])}`] })), series: [{ name: `Nível ${D.char.level}`, color: '--c1', values: DMG.map(([k]) => mh[k + 'MaximumHitTaken']) }] })))}
    ${pnl('p4', 'Defesa, recuperação e ataque', 'valores do PoB', `<dl class="kv">${kv.map(([l, v]) => `<div><dt>${l}</dt><dd class="num">${v}</dd></div>`).join('')}</dl>`)}
    ${pnl('p8', 'DPS nas etapas da build', 'árvore de cada etapa com o seu equipamento; tracejado: o seu DPS hoje', box(el => xyChart(el, { xs: D.stages.map((s, i) => i + 1), series: [{ name: 'DPS da etapa', color: '--c1', area: true, values: D.stages.map(s => s.dps) }], ref: { value: b.CombinedDPS, label: 'você hoje' }, dots: true, xtip: i => `${i}. ${STAGEPT(D.stages[i - 1].name)}`, extra: i => [`${D.stages[i].points} pontos de passiva`, `${sgn(pct(D.stages[i].dps, b.CombinedDPS))}% sobre você`] }), 'grow'))}
    ${pnl('p4 m12', 'Atributos', `tem, exigido hoje e máximo da etapa ${D.stages.indexOf(st) + 1} · <a href="#atributos">detalhes</a>`, attrBars({ compact: true }))}
    ${pnl('p7 m12', 'Quanto cada peça soma', 'o que você perde ao tirar a peça, o resto igual', gearHeat())}
    ${pnl('p5 m12', 'DPS por skill e composição do golpe', 'cada grupo como skill principal', skillRank() + `<div class="mini-h">Composição do golpe médio, ${fmt(DMG.reduce((a, [k]) => a + (dm[k] || 0), 0))} por acerto</div>` + stack(DMG.map(([k, l, col]) => ({ label: l, value: dm[k] || 0, color: col })), { thin: true }))}
    ${pnl('p12', 'Próximos passos', 'na ordem em que rendem mais por esforço; barras na mesma escala de %', stepsTable())}
  </div>`;
}

const DOLL = [['Weapon 1', 'w1'], ['Helmet', 'hm'], ['Amulet', 'am'], ['Weapon 2', 'w2'], ['Body Armour', 'ba'], ['Ring 1', 'r1'], ['Ring 2', 'r2'], ['Gloves', 'gl'], ['Belt', 'bt'], ['Boots', 'bo'], ['Flask 1', 'f1'], ['Flask 2', 'f2'], ['Charm 1', 'c1'], ['Charm 2', 'c2'], ['Charm 3', 'c3']];
const INV = { Weapon1: 'Weapon 1', Offhand1: 'Weapon 2', Weapon2: 'Weapon 1 Swap', Offhand2: 'Weapon 2 Swap', Helm1: 'Helmet', BodyArmour1: 'Body Armour', Gloves1: 'Gloves', Boots1: 'Boots', Amulet1: 'Amulet', Belt1: 'Belt', Ring1: 'Ring 1', Ring2: 'Ring 2' };
function stageGear(st) {
  const out = {};
  st.slots.forEach(s => {
    let slot = INV[s.inventory_id];
    if (s.inventory_id === 'Flask1') slot = `Flask ${s.slot_x + 1}`;
    if (s.inventory_id === 'Charm1') slot = `Charm ${s.slot_x + 1}`;
    if (!slot) return;
    const lines = (s.additional_text || '').split('\n');
    out[slot] = { rarity: s.unique_name ? 'Unique' : 'Rare', name: s.unique_name || lines[0] || 'Item', base: s.unique_name ? '' : lines[0], mods: lines.slice(1).map(l => l.replace(/^\d+\.\s*/, '')), implicits: [], req: s.level_interval?.[0], trade: s.trade, rec: true };
  });
  return out;
}
function gearMap() {
  const g = state.gearSet === 'build' ? stageGear(stageOf(state.stage)) : D.gear;
  return state.wset === 2 ? Object.assign({}, g, { 'Weapon 1': g['Weapon 1 Swap'], 'Weapon 2': g['Weapon 2 Swap'] }) : g;
}
function itemCard(it, slot) {
  if (!it) return `<div class="item Normal"><div class="ih"><div>${esc(SLOTPT[slot] || slot)}<span>vazio</span></div></div><div class="ib"><span class="meta">Nada equipado neste espaço.</span></div></div>`;
  const def = Object.entries(it.defence || {}).map(([k, v]) => `<div class="meta">${esc({ Evasion: 'Evasão', 'Energy Shield': 'Escudo de energia', Armour: 'Armadura' }[k] || k)}: <b>${esc(v)}</b></div>`).join('');
  return `<div class="item ${esc(it.rarity)}"><div class="ih">${itemImg(it.name, it.base)}<div>${esc(it.name)}${it.base && it.base !== it.name ? `<span>${esc(it.base)}</span>` : ''}</div></div><div class="ib">
    ${def}${it.quality && it.quality !== '0' ? `<div class="meta">Qualidade: <b>+${esc(it.quality)}%</b></div>` : ''}
    ${it.req ? `<div class="meta">Requer nível <b>${esc(it.req)}</b>${it.ilvl ? `, item nível <b>${esc(it.ilvl)}</b>` : ''}</div>` : ''}
    ${it.implicits?.length ? '<div class="sep"></div>' + it.implicits.map(m => `<div class="imp">${esc(m)}</div>`).join('') : ''}
    ${it.mods?.length ? '<div class="sep"></div>' + it.mods.map(m => `<div class="mod">${esc(m)}</div>`).join('') : ''}</div></div>`;
}
function gearHeadline() {
  const by = k => Object.entries(D.gear).filter(([, i]) => i.drop?.[k] < -.5).sort((x, y) => x[1].drop[k] - y[1].drop[k]);
  const [dps] = by('CombinedDPS'), ehp = by('TotalEHP').slice(0, 3).map(([s]) => SLOTPT[s].toLowerCase());
  return [dps && `${esc(dps[1].name)} carrega o dano`, ehp.length && `${LIST.format(ehp)} ${ehp.length > 1 ? 'carregam' : 'carrega'} a defesa`].filter(Boolean).join('; ') || 'Seu equipamento';
}
function viewGear() {
  const st = stageOf(state.stage), g = gearMap(), sel = g[state.slot];
  return `
  <header class="head"><div><h1>${gearHeadline()}</h1>
  <p>Clique numa peça para ver os mods, o quanto ela vale e buscar parecidas no trade.</p></div>
  <div class="cmp"><div class="seg" role="group" aria-label="Conjunto">${[['atual', 'Equipado'], ['build', 'Da build: ' + STAGEPT(st.name)]].map(([k, l]) => `<button type="button" data-set="${k}" aria-pressed="${state.gearSet === k}">${esc(l)}</button>`).join('')}</div>
  <div class="seg" role="group" aria-label="Set de armas">${[1, 2].map(k => `<button type="button" data-wset="${k}" aria-pressed="${state.wset === k}">Armas ${k === 1 ? 'I' : 'II'}</button>`).join('')}</div></div></header>
  <div class="inv">
    <div class="doll" role="group" aria-label="Equipamento">${DOLL.map(([s, c]) => { const it = g[s]; return `<button type="button" class="slot ${c} ${it ? '' : 'empty'}" data-slot="${s}" aria-pressed="${state.slot === s}" aria-label="${esc(SLOTPT[s])}: ${esc(it?.name || 'vazio')}">${it ? itemImg(it.name, it.base) || `<span>${esc(it.name)}</span>` : `<span class="cap">${esc(SLOTPT[s])}</span>`}${it ? `<i class="rb" style="background:var(${RAR[it.rarity]})" aria-hidden="true"></i>` : ''}<span class="sl">${esc(SLOTPT[s])}</span></button>`; }).join('')}</div>
      <div class="pane pmain">
        <h3>${state.gearSet === 'build' ? 'O que a build pede' : 'Equipado'}</h3>
        ${itemCard(sel, state.slot)}
        ${state.gearSet === 'atual' && sel?.drop ? `<div class="worth"><div><span>DPS sem a peça</span><b>${sgn(sel.drop.CombinedDPS)}</b></div><div><span>Vida sem a peça</span><b>${sgn(sel.drop.Life)}</b></div><div><span>EHP sem a peça</span><b>${sgn(sel.drop.TotalEHP)}</b></div></div>` : ''}
        ${state.gearSet === 'build' && sel ? `<p class="cap">A partir do nível ${esc(sel.req ?? '—')}, etapa ${esc(STAGEPT(st.name))}.</p>` : ''}
        <div class="row-acts">${sel ? `<a class="btn trade" href="${esc(sel.trade || 'https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast')}" target="_blank" rel="noopener">${svgI(ICO.ext)}Buscar no trade</a><a class="btn" href="#lab" data-labslot="${esc(state.slot)}">${svgI(ICO.flask)}Testar no laboratório</a>` : ''}</div>
      </div>
      <div class="pane pcmp">
        <h3>${state.gearSet === 'build' ? 'O que você usa hoje' : `O que a build pede em ${esc(STAGEPT(st.name))}`}</h3>
        ${(() => { const o = state.gearSet === 'build' ? D.gear[state.slot] : stageGear(st)[state.slot]; return o ? itemCard(o, state.slot).replace('class="item ', 'class="item mini ') : `<p class="cap">${state.gearSet === 'build' ? 'Nada equipado neste espaço.' : 'A build não define este espaço.'}</p>`; })()}
      </div>
  </div>
  ${sec('Quanto cada peça soma', 'o que você perde ao tirar a peça, o resto igual; só as peças que mexem em algum número', gearHeat() + '<p class="sample">A Sorrow Scratch aparece tirando DPS só no PoB: ele não conta os 35% de projéteis extras de quem usa duas armas.</p>')}`;
}

function viewDamage() {
  const b = B(), dmg = b.damage, total = DMG.reduce((a, [k]) => a + (dmg[k] || 0), 0);
  const mods = D.mods.map(m => ({ label: m.mod, value: pct(m.dps, b.CombinedDPS), sub: `${fmt(m.dps)} DPS`, tip: [m.mod, `${fmt(m.dps)} DPS`, `${sgn(pct(m.dps, b.CombinedDPS), 1)}% sobre ${fmt(b.CombinedDPS)}`] })).sort((a, z) => z.value - a.value);
  const live = DMG.filter(([k]) => dmg[k] > 0), zero = DMG.filter(([k]) => !(dmg[k] > 0)).map(([, l]) => l.toLowerCase());
  const topType = DMG.reduce((x, y) => (dmg[y[0]] || 0) > (dmg[x[0]] || 0) ? y : x);
  const spend = b.ManaCost * b.Speed, rec = b.ManaRegenRecovery + b.ManaLeechGainRate, mm = Math.max(spend, rec);
  return `
  <header class="head"><div><h1>${fmt(dmg[topType[0]] / total * 100)}% do golpe é dano ${topType[0] === 'Physical' ? 'físico' : 'de ' + topType[1].toLowerCase()}, e é isso que escala</h1>
  <p>${esc(mainGroup().gems[0].name)}${D.gear['Weapon 1'] ? ` com ${esc(D.gear['Weapon 1'].name)} na mão principal` : ''}. Cada mod de teste foi somado sozinho ao personagem.</p></div></header>
  <div class="tiles">${[['DPS', fmt(b.CombinedDPS)], ['Dano por uso', fmt(b.AverageDamage)], ['Usos por segundo', fmt(b.Speed, 2)], ['Chance de crítico', fmt(b.CritChance, 1) + '%'], ['Multiplicador crítico', fmt(b.CritMultiplier * 100) + '%'], ['Custo de mana', fmt(b.ManaCost)]].map(([l, v]) => tile({ label: l, value: v })).join('')}</div>
  <div class="dash">
    ${pnl('p7 m12', 'O que cada mod soma', 'ganho de DPS com o mod sozinho; DPS final ao lado do nome', rank(mods, { vfmt: v => sgn(v, 1) + '%' }).replace('class="rank"', 'class="rank thin"') + tableView(['Mod', 'DPS', 'Ganho'], D.mods.map(m => [m.mod, fmt(m.dps), sgn(pct(m.dps, b.CombinedDPS), 1) + '%'])))}
    ${pnl('p5 m12', 'Do que é feito o golpe', `${fmt(total)} de dano médio por acerto${zero.length ? `; ${zero.join(' e ')}: zero` : ''}`, stack(live.map(([k, l, c]) => ({ label: l, value: dmg[k], color: c })), { thin: true }) + table(['Tipo', 'Por acerto', 'Parte'], live.map(([k, l]) => [l, fmt(dmg[k], 1), fmt(dmg[k] / total * 100, 1) + '%'])) +
      `<div class="mini-h">Mana: gasto contra recuperação, por segundo</div><div class="bullets">${[['Gasto', spend, '--mana', `${fmt(b.ManaCost)} × ${fmt(b.Speed, 2)} usos/s`], ['Regen.', b.ManaRegenRecovery, '--tick', 'regeneração'], ['Leech', b.ManaLeechGainRate, '--tick', 'roubo de mana']].map(([l, v, c, t]) => `<div class="bullet" data-tip="${esc(tip(l, fmt(v, 1) + '/s', t))}"><span>${l}</span><div class="t"><div class="f" style="width:${v / mm * 100}%;background:var(${c})"></div></div><b>${fmt(v, 1)}</b></div>`).join('')}</div><p class="sample">Atacando sem parar, faltam ${fmt(spend - rec, 1)} de mana por segundo sem frasco.</p>`)}
    ${pnl('p6', 'DPS por skill', 'cada grupo como skill principal', skillRank())}
    ${pnl('p6', 'DPS pelo nível da gema', `${esc(mainGroup().gems[0].name)}; destaque no nível atual`, box(el => colChart(el, { labels: D.gemLevels.map(g => g.level), values: D.gemLevels.map(g => g.dps), sel: mainGroup().gems[0].level, dim: '--tick', tipf: i => [`gema nível ${D.gemLevels[i].level}`, `${fmt(D.gemLevels[i].dps)} DPS`, `${sgn(pct(D.gemLevels[i].dps, b.CombinedDPS), 1)}%`] }), 'h-m'))}
  </div>`;
}

function viewGems() {
  const b = B(), mg = mainGroup(), st = stageOf(state.stage), have = myGems();
  const items = [
    ...D.without.map(w => ({ label: w.name, sub: 'tirar', value: pct(w.dps, b.CombinedDPS), icon: gem(w.name, true, 'gem sm'), tip: [`Tirar ${w.name}`, `${fmt(w.dps)} DPS`] })),
    ...D.swaps.map(s => ({ label: `${s.from} → ${s.to}`, sub: 'trocar', value: pct(s.dps, b.CombinedDPS), icon: gem(s.to, true, 'gem sm'), note: s.note, tip: [`Trocar ${s.from} por ${s.to}`, `${fmt(s.dps)} DPS`, s.note || ''] })),
    ...D.supports.slice(0, 8).map(s => ({ label: s.name, sub: 'adicionar', value: pct(s.dps, b.CombinedDPS), icon: gem(s.name, true, 'gem sm'), note: D.caveats[s.name] && `ressalva: ${D.caveats[s.name]}`, tip: [`Adicionar ${s.name}`, `${fmt(s.dps)} DPS`] }))
  ].sort((a, z) => z.value - a.value);
  return `
  <header class="head"><div><h1>${D.swaps.length ? `Trocar ${esc(D.swaps[0].from)} por ${esc(D.swaps[0].to)} rende ${sgn(pct(D.swaps[0].dps, b.CombinedDPS))}% de DPS` : 'Nenhuma troca de suporte testada melhora o DPS'}</h1>
  <p>As trocas e adições foram testadas uma a uma no PoB.</p></div></header>
  <div class="link-main">${(() => { const a = mg.gems[0]; return `<div class="act">${gem(a.name, false, 'gem lg')}<div><b>${esc(a.name)}</b><small>nível ${a.level}, ${fmt(mg.dps)} DPS</small></div></div>${mg.gems.slice(1).map(s => `<span class="wire" aria-hidden="true"></span><span class="sgem" data-tip="${esc(tip(s.name, `nível ${s.level}`))}">${gem(s.name, true, 'gem sm')}${esc(s.name)}</span>`).join('')}`; })()}</div>
  <div class="dash">
    ${pnl('p7 m12', 'Tirar, trocar ou adicionar um suporte', 'variação do DPS, mesma escala; à esquerda perde, à direita ganha', diverge(items, { vfmt: v => Math.abs(v) < .05 ? '0%' : sgn(v, 1) + '%' }))}
    ${pnl('p5 m12', 'Seus outros grupos', `${D.groups.filter(g => g.gems.length).length - 1} grupos`, `<div class="groups">${D.groups.filter(g => g.gems.length && g !== mg).map(g => { const a = g.gems[0]; return `<div class="group">${gem(a.name, false)}<div><b>${esc(a.name)}</b><div class="sups">${g.gems.slice(1).map(s => `<span data-tip="${esc(tip(s.name, `nível ${s.level}`))}">${gem(s.name, true, 'gem sm')}</span>`).join('') || '<small>sem suporte</small>'}</div></div><span class="v">${g.dps > 1 ? fmt(g.dps) : ''}</span></div>`; }).join('')}</div>`)}
  </div>
  ${sec(`Gemas da etapa ${esc(STAGEPT(st.name))}`, `${st.skills.filter(s => have.has(s.name)).length} de ${st.skills.length} skills engastadas`, `<div class="checks">${st.skills.map(s => `<div class="check" data-tip="${esc(tip(s.name, ...s.supports.map(n => `${have.has(n) ? '✓' : '·'} ${n}`)))}">${gem(s.name, false)}<div><b>${esc(s.name)}</b><small>${s.supports.filter(n => have.has(n)).length} de ${s.supports.length} suportes${s.level ? `, nível ${esc(s.level[0])}+` : ''}</small></div><span class="chip ${have.has(s.name) ? 'good' : 'bad'}">${have.has(s.name) ? 'tem' : 'falta'}</span></div>`).join('')}</div>`)}`;
}

function viewBuild() {
  if (!D.plan) return `<header class="head"><div><h1>Você ainda não segue uma build</h1><p>Com uma build do planner do jogo, o app mostra o que falta em cada etapa e mede cada árvore com o seu equipamento.</p></div></header>
    <ol class="panel sec" style="padding-left:36px"><li>Abra um guia no Mobalytics e clique em Download Build File.</li><li>Ponha o arquivo em Documentos, My Games, Path of Exile 2, BuildPlanner.</li><li>Clique em Recalcular. Se tiver mais de uma, escolha em <a href="#config">Configurações</a>.</li></ol>`;
  const b = B(), st = stageOf(state.stage), si = D.stages.indexOf(st), have = myGems(), tab = state.buildTab, A = attrStage(), S = D.stages;
  const LL = 52, RR = 12;
  return `
  <header class="head"><div><h1>${esc(D.plan.title)}, de ${esc(D.plan.author)}</h1>
  <p>${S.length} etapas. O DPS de cada uma usa a árvore da etapa com o seu equipamento atual. ${D.plan.link ? `<a href="${esc(D.plan.link)}" target="_blank" rel="noopener">Abrir o guia</a>` : ''}</p></div></header>
  <div class="stepper" role="group" aria-label="Etapas" style="--n:${S.length}">${S.map((s, i) => `<button type="button" data-stage="${esc(s.name)}" aria-pressed="${s.name === st.name}" data-tip="${esc(tip(`${i + 1}. ${STAGEPT(s.name)}`, `${fmt(s.dps)} DPS`, `${s.points} pontos`))}"><span class="sn">${i + 1}</span><b>${fmt(s.dps)}</b><span class="nm">${esc(STAGEPT(s.name))}</span></button>`).join('')}</div>
  <div class="dash">
    ${pnl('p8 m12', 'DPS e pontos de passiva por etapa', 'tracejado: o seu DPS hoje; mesmas etapas nos dois gráficos', box(el => xyChart(el, { xs: S.map((s, i) => i + 1), band: true, L: LL, R: RR, endf: false, series: [{ name: 'DPS', color: '--c1', area: true, values: S.map(s => s.dps) }], ref: { value: b.CombinedDPS, label: 'você hoje' }, dots: true, xtip: i => `${i}. ${STAGEPT(S[i - 1].name)}`, extra: i => [`${S[i].points} pontos`, `${sgn(pct(S[i].dps, b.CombinedDPS))}% sobre você`] }), 'h-m') + `<div class="mini-h">Pontos de passiva</div>` + box(el => colChart(el, { labels: S.map((s, i) => i + 1), values: S.map(s => s.points), sel: si + 1, dim: '--tick', L: LL, n: 3, tipf: i => [`${i + 1}. ${STAGEPT(S[i].name)}`, `${S[i].points} pontos`] }), 'h-s'))}
    ${pnl('p4 m12', `Etapa ${si + 1}: ${esc(STAGEPT(st.name))}`, 'contra o seu personagem', `<dl class="kv">${[['DPS da etapa', fmt(st.dps)], ['Contra você', sgn(pct(st.dps, b.CombinedDPS)) + '%'], ['Pontos de passiva', fmt(st.points)], ['Vida', fmt(st.life)], ['Escudo de energia', fmt(st.es)], ['Skills', `${st.skills.filter(s => have.has(s.name)).length} de ${st.skills.length} engastadas`], ...ATTR.map(([k, l]) => [`${l} máxima`, `${fmt(A.max[k])}${A.max[k] > D.attributes.current[k] ? ` <span class="short">faltam ${fmt(A.max[k] - D.attributes.current[k])}</span>` : ''}`])].map(([l, v]) => `<div><dt>${l}</dt><dd class="num">${v}</dd></div>`).join('')}</dl>`)}
  </div>
  <section class="sec">
    <div class="tabs" role="tablist">${[['gemas', 'Gemas'], ['equip', 'Equipamento']].map(([k, l]) => `<button type="button" role="tab" data-btab="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}<a class="btn ghost sm" style="margin-left:auto;align-self:center" href="#arvore" data-tree-stage="${esc(st.name)}">Ver a árvore desta etapa</a></div>
    ${tab === 'gemas'
      ? `<div class="checks">${st.skills.map(s => `<div class="check">${gem(s.name, false)}<div><b>${esc(s.name)}</b><small>${s.supports.map(n => `${have.has(n) ? '✓' : '✗'} ${esc(n)}`).join(', ') || 'sem suporte'}</small></div><span class="chip ${have.has(s.name) ? 'good' : 'bad'}">${have.has(s.name) ? 'tem' : 'falta'}</span></div>`).join('')}</div>`
      : `<div class="recs">${Object.entries(stageGear(st)).map(([slot, it]) => `<div class="rec-item"><div class="ico">${itemImg(it.name, it.base)}</div><div><span class="lv">${esc(SLOTPT[slot] || slot)}${it.req ? `, nível ${esc(it.req)}+` : ''}</span><br><b style="color:var(${RAR[it.rarity]})">${esc(it.name)}</b>${it.mods.length ? `<ul>${it.mods.slice(0, 4).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${it.trade ? `<a class="btn trade sm" style="margin-top:8px" href="${esc(it.trade)}" target="_blank" rel="noopener">${svgI(ICO.ext)}Buscar no trade</a>` : ''}</div></div>`).join('')}</div>`}
  </section>`;
}

function viewProgress() {
  const b = B(), L = D.levels, top = L.at(-1), G = D.gemLevels, cur = mainGroup().gems[0].level, g20 = G.find(g => g.level === 20), g21 = G.at(-1), M = D.maxhit, lv = Object.keys(M);
  const gl = 52, d = G.map((g, i) => i ? g.dps - G[i - 1].dps : null);
  const idx = k => L.map(l => l[k] / L[0][k] * 100);
  return `
  <header class="head"><div><h1>Subir de nível dá vida; o dano vem da gema, e o nível 20 rende ${sgn(pct(g20.dps, b.CombinedDPS))}%</h1>
  <p>Mesmo equipamento em todos os pontos. Do nível ${D.char.level} ao ${top.level} a vida sobe ${fmt(pct(top.Life, b.Life))}% e o DPS não muda.</p></div></header>
  <div class="tiles">
    ${tile({ label: `Vida no ${top.level}`, value: fmt(top.Life), sub: `${fmt(b.Life)} hoje · ${sgn(pct(top.Life, b.Life))}%`, sp: L.map(l => l.Life), color: '--life' })}
    ${tile({ label: `EHP no ${top.level}`, value: fmt(top.TotalEHP), sub: `${fmt(b.TotalEHP)} hoje · ${sgn(pct(top.TotalEHP, b.TotalEHP))}%`, sp: L.map(l => l.TotalEHP) })}
    ${tile({ label: `Mana no ${top.level}`, value: fmt(top.Mana), sub: `${fmt(b.Mana)} hoje · ${sgn(pct(top.Mana, b.Mana))}%`, sp: L.map(l => l.Mana), color: '--mana' })}
    ${tile({ label: 'Escudo de energia', value: fmt(top.EnergyShield), sub: 'igual em todos os níveis', sp: L.map(l => l.EnergyShield), color: '--es' })}
    ${tile({ label: 'DPS com a gema 20', value: fmt(g20.dps), sub: `${sgn(pct(g20.dps, b.CombinedDPS), 1)}% sobre a ${cur}`, sp: G.map(g => g.dps) })}
    ${tile({ label: 'Gema 21 (corrompida)', value: fmt(g21.dps), sub: `${sgn(pct(g21.dps, b.CombinedDPS), 1)}% sobre a ${cur}` })}
  </div>
  <div class="dash">
    ${pnl('p6 m12', 'DPS pelo nível da gema', `${esc(mainGroup().gems[0].name)}, o resto igual; destaque no nível ${cur}`, box(el => colChart(el, { labels: G.map(g => g.level), values: G.map(g => g.dps), sel: cur, dim: '--tick', L: gl, xlab: false, tipf: i => [`gema nível ${G[i].level}`, `${fmt(G[i].dps)} DPS`, `${sgn(pct(G[i].dps, b.CombinedDPS), 1)}% sobre a ${cur}`] }), 'h-s') + '<div class="mini-h">Ganho de DPS a cada nível</div>' + box(el => colChart(el, { labels: G.map(g => g.level), values: d, vfmt: v => '+' + fmt(v), L: gl, n: 2, tipf: i => [`gema ${G[i].level}`, d[i] == null ? 'primeiro nível medido' : `+${fmt(d[i])} DPS sobre a ${G[i - 1].level}`] }), 'h-xs') + '<p class="sample">O nível 21 só existe com gema corrompida.</p>')}
    ${pnl('p6 m12', 'Vida, EHP e mana pelo nível', 'mesmo equipamento em todos os níveis', legend([{ label: 'EHP', color: '--c1' }, { label: 'Vida', color: '--life' }, { label: 'Mana', color: '--mana' }]) + box(el => xyChart(el, { xs: L.map(l => l.level), series: [{ name: 'EHP', color: '--c1', area: true, values: L.map(l => l.TotalEHP) }, { name: 'Vida', color: '--life', area: true, values: L.map(l => l.Life) }, { name: 'Mana', color: '--mana', values: L.map(l => l.Mana) }], xtip: v => `nível ${v}`, n: 7 }), 'h-l'))}
    ${pnl('p4', 'Quanto cada um cresce', `índice: nível ${L[0].level} = 100`, legend([{ label: 'Vida', color: '--life' }, { label: 'EHP', color: '--c1' }, { label: 'Mana', color: '--mana' }]) + box(el => xyChart(el, { xs: L.map(l => l.level), zero: false, series: [{ name: 'Vida', color: '--life', values: idx('Life'), tipf: (v, i) => `${fmt(L[i].Life)} (${sgn(v - 100)}%)` }, { name: 'EHP', color: '--c1', values: idx('TotalEHP'), tipf: (v, i) => `${fmt(L[i].TotalEHP)} (${sgn(v - 100)}%)` }, { name: 'Mana', color: '--mana', values: idx('Mana'), tipf: (v, i) => `${fmt(L[i].Mana)} (${sgn(v - 100)}%)` }], endf: v => sgn(v - 100) + '%', xtip: v => `nível ${v}`, n: 4 }), 'grow'))}
    ${pnl('p4', 'Nível × métrica', 'escala por coluna; ES e DPS não mudam', heat({ cols: [['Life', 'Vida'], ['Mana', 'Mana'], ['EnergyShield', 'ES'], ['TotalEHP', 'EHP'], ['CombinedDPS', 'DPS']].map(([key, label]) => ({ key, label })), rows: L.map(l => ({ label: `nível ${l.level}`, vals: l })) }))}
    ${pnl('p4', 'Maior golpe por nível', 'por tipo de dano; mesma escala', heat({ norm: 'global', cols: lv.map(k => ({ key: k, label: `nível ${k}` })), rows: DMG.map(([k, l, c]) => ({ label: l, icon: `<i class="sw" style="background:var(${c})"></i>`, vals: Object.fromEntries(lv.map(n => [n, M[n][k + 'MaximumHitTaken']])) })) }))}
    ${pnl('p8 m12', 'Etapas da build × métrica', 'árvore de cada etapa com o seu equipamento; escala por coluna', heat({ cols: [['dps', 'DPS'], ['life', 'Vida'], ['es', 'ES'], ['points', 'Pontos'], ['Str', 'Força máx.'], ['Dex', 'Destreza máx.'], ['Int', 'Int. máx.']].map(([key, label]) => ({ key, label, bad: /^(Str|Dex|Int)$/.test(key) ? v => v - D.attributes.current[key] : null })), rows: D.stages.map((s, i) => ({ label: `${i + 1}. ${STAGEPT(s.name)}`, vals: { ...s, ...D.attributes.stages[i].max } })), scaleNote: 'atributo em vermelho: acima do que você tem' }))}
    ${pnl('p4', 'Tabela por nível', 'valores do PoB', table(['Nível', 'Vida', 'Mana', 'ES', 'EHP'], L.map(l => [l.level, fmt(l.Life), fmt(l.Mana), fmt(l.EnergyShield), fmt(l.TotalEHP)])))}
  </div>`;
}

/* motor: comandos do app em Tauri; fora dele, só os dados já coletados */
const TAURI = window.__TAURI__?.core;
const ENGINE_OFF = TAURI ? 'O motor do PoB não subiu. Confira a pasta vendor/ e o build salvo, e reabra o app.' : 'Abra pelo aplicativo.';
const api = TAURI ? {
  data: () => TAURI.invoke('character'),
  tree: () => TAURI.invoke('tree'),
  art: src => TAURI.convertFileSrc(src, 'art'),
  recollect: () => TAURI.invoke('recollect'),
  tool: (name, args) => TAURI.invoke('tool', { name, args }),
  choices: () => TAURI.invoke('choices'),
  choose: settings => TAURI.invoke('choose', { settings }),
  ask: (agent, text, session) => TAURI.invoke('ask', { agent, text, session }),
  stop: () => TAURI.invoke('stop_answer'),
  copied: () => TAURI.invoke('copied_item'),
  updateCheck: () => TAURI.invoke('update_check'),
  updateInstall: () => TAURI.invoke('update_install'),
  health: () => TAURI.invoke('health'),
  calc: jobs => TAURI.invoke('calc', { jobs }),
} : {
  data: async () => (await fetch('data.json')).json(),
  tree: async () => (await fetch('tree.json')).json(),
  art: src => src,
  health: async () => null,
};
if (TAURI) document.addEventListener('click', e => {
  const a = e.target.closest('a[target="_blank"]'); if (!a) return;
  e.preventDefault();
  TAURI.invoke('open_link', { url: a.href }).catch(() => toast('Não consegui abrir o navegador.'));
});

/* laboratório em tempo real */
const LAB = { live: false, busy: false, result: null, error: '', timer: 0, seq: 0, modified: null };
async function detectEngine() {
  let health = null; try { health = await api.health(); } catch {}
  LAB.live = !!health;
  const el = $('#engine'); el.className = 'engine' + (LAB.live ? ' on' : ''); el.lastChild.textContent = LAB.live ? 'Motor local ligado' : 'Motor local desligado';
  if (health && health.modified !== LAB.modified) { LAB.modified = health.modified; await refreshBase(); }
}
async function refreshBase() {
  let now; try { [now] = await api.calc([{ name: 'base' }]); } catch { return; }
  if (!now || now.error || !['CombinedDPS', 'Life', 'TotalEHP'].some(k => Math.abs(now[k] - D.base[k]) >= 1)) return;
  D.base = now; route();
  toast('Seu build mudou no PoB. A ficha e o laboratório já usam os números novos; os outros painéis ainda são da última coleta. ' + 'Clique em Recalcular para atualizar tudo.', 8000);
}
function labJob() {
  const l = state.lab, mg = mainGroup(), job = { name: 'lab' };
  if (l.mods.trim()) job.mods = l.mods;
  if (l.item.trim()) job.items = { [l.slot]: l.item };
  if (+l.level !== D.char.level) job.level = +l.level;
  if (+l.gem !== mg.gems[0].level || (l.swapFrom && l.swapTo))
    job.skill = mg.gems.map((g, i) => `${i && g.name === l.swapFrom && l.swapTo ? l.swapTo : g.name} ${i ? g.level : l.gem}/${g.quality}  1`).join('\n');
  return job;
}
function labOffline() {
  const l = state.lab, b = B();
  const m = D.mods.find(x => x.mod === l.mods.trim()), gl = D.gemLevels.find(g => g.level === +l.gem), sw = D.swaps.find(s => s.from === l.swapFrom && s.to === l.swapTo);
  const pts = [...D.levels.filter(x => x.level !== D.char.level), { level: D.char.level, Life: b.Life, TotalEHP: b.TotalEHP, Mana: b.Mana }].sort((p, q) => p.level - q.level);
  const hi = pts.find(p => p.level >= l.level) || pts[pts.length - 1], lo = [...pts].reverse().find(p => p.level <= l.level) || pts[0];
  const t = hi.level === lo.level ? 0 : (l.level - lo.level) / (hi.level - lo.level), mix = k => lo[k] + (hi[k] - lo[k]) * t;
  const known = (!l.mods.trim() || m) && !l.item.trim() && (!l.swapFrom || !l.swapTo || sw);
  return { ...b, CombinedDPS: (m ? m.dps : b.CombinedDPS) * (gl ? gl.dps / b.CombinedDPS : 1) * (sw ? sw.dps / b.CombinedDPS : 1), Life: mix('Life'), TotalEHP: mix('TotalEHP'), Mana: mix('Mana'), _unknown: !known };
}
function runLab() {
  clearTimeout(LAB.timer);
  LAB.timer = setTimeout(async () => {
    const seq = ++LAB.seq, job = labJob();
    LAB.error = '';
    if (!LAB.live) { LAB.result = labOffline(); paintLab(); return; }
    LAB.busy = true; paintLab();
    try {
      const [res] = await api.calc([job]);
      if (seq !== LAB.seq) return;
      if (res.error) LAB.error = 'O PoB recusou o cenário: ' + String(res.error).replace(/^.*calc\.lua:\d+: /, '').replace('item nao reconhecido em', 'item não reconhecido em');
      else { LAB.result = res; pushHistory(res); }
    } catch { if (seq !== LAB.seq) return; LAB.error = 'O motor local não respondeu. ' + ENGINE_OFF; }
    LAB.busy = false; paintLab();
  }, 450);
}
function scenarioLabel() {
  const l = state.lab, out = [];
  if (l.mods.trim()) out.push(l.mods.trim().split('\n')[0]);
  if (l.item.trim()) out.push(`${SLOTPT[l.slot]}: ${l.item.trim().split('\n').find(x => !/^(Rarity|Item Class)/i.test(x)) || 'item'}`);
  if (+l.gem !== mainGroup().gems[0].level) out.push(`gema ${l.gem}`);
  if (+l.level !== D.char.level) out.push(`nível ${l.level}`);
  if (l.swapFrom && l.swapTo) out.push(`${l.swapFrom} → ${l.swapTo}`);
  return out.join(', ') || 'personagem atual';
}
function pushHistory(res) {
  const label = scenarioLabel();
  state.history = [{ label, lab: { ...state.lab }, dps: res.CombinedDPS }, ...state.history.filter(h => h.label !== label)].slice(0, 8);
  save();
}
function cliLine() {
  const l = state.lab, a = [];
  if (l.mods.trim()) a.push(`--mod "${l.mods.trim().split('\n')[0]}"`);
  if (l.item.trim()) a.push(`--item "${l.slot}=item.txt"`);
  if (+l.gem !== mainGroup().gems[0].level) a.push(`--gem-level ${l.gem}`);
  if (+l.level !== D.char.level) a.push(`--level ${l.level}`);
  if (l.swapFrom && l.swapTo) a.push(`--swap "${l.swapFrom}=${l.swapTo}"`);
  return 'poe2lab calc ' + a.join(' ');
}
function paintLab() {
  const out = $('#lab-out'); if (!out) return;
  const b = B(), r = LAB.result || b;
  const rows = [['DPS', 'CombinedDPS'], ['Vida', 'Life'], ['Escudo de energia', 'EnergyShield'], ['Vida efetiva', 'TotalEHP'], ['Spirit livre', 'SpiritUnreserved'], ['Fogo', 'FireResist'], ['Frio', 'ColdResist'], ['Raio', 'LightningResist'], ['Destreza', 'Dex'], ['Destreza exigida', 'ReqDex', true]];
  const dv = rows.map(([l, k, inv]) => { const d = (r[k] ?? 0) - (b[k] ?? 0); return { label: l, inv, d, value: Math.abs(d) < .5 ? 0 : Math.max(-100, Math.min(100, b[k] ? d / Math.abs(b[k]) * 100 : Math.sign(d) * 100)), tip: [l, `${fmt(b[k])} → ${fmt(r[k])}`, Math.abs(d) < .5 ? 'sem mudança' : sgn(d)] }; });
  const hmax = Math.max(b.CombinedDPS, ...state.history.map(h => h.dps));
  const st = $('#lab-status'); st.className = 'status ' + (LAB.busy ? 'busy' : LAB.live ? 'live' : ''); st.lastChild.textContent = LAB.busy ? 'Calculando…' : LAB.live ? 'Ao vivo no seu PoB' : 'Sem motor local: valores pré-calculados';
  out.innerHTML = `
    ${LAB.error ? `<p class="err" role="alert">${esc(LAB.error)}</p>` : ''}
    ${r.Dex < r.ReqDex ? `<p class="err">Faltam ${fmt(r.ReqDex - r.Dex)} de destreza para usar este cenário.</p>` : ''}
    ${r._unknown ? `<p class="sample">Este cenário só sai com o motor local. ${esc(ENGINE_OFF)}</p>` : ''}
    <table class="cmp-table"><thead><tr><th>Stat</th><th class="n">Hoje</th><th class="n">Cenário</th><th class="n">Diferença</th></tr></thead><tbody>${rows.map(([l, k]) => { const d = (r[k] ?? 0) - (b[k] ?? 0), z = Math.abs(d) < .5; return `<tr><td>${l}</td><td class="n">${fmt(b[k])}</td><td class="n">${fmt(r[k])}</td><td class="n" style="color:${z ? 'var(--ink2)' : (d > 0) !== !!rows.find(x => x[1] === k)[2] ? 'var(--gain)' : 'var(--loss)'}">${z ? '—' : sgn(d) + (k === 'CombinedDPS' || k === 'TotalEHP' ? ` (${sgn(pct(r[k], b[k]), 1)}%)` : '')}</td></tr>`; }).join('')}</tbody></table>
    <div class="sec-h"><h3>Diferença por stat</h3><p>% sobre hoje; verde melhora, vermelho piora</p></div>
    ${diverge(dv, { max: Math.max(5, ...dv.map(x => Math.abs(x.value))), tone: i => (i.value >= 0) !== !!i.inv, vfmt: (v, i) => Math.abs(i.d) < .5 ? '—' : sgn(v, 1) + '%' })}
    <div class="sec-h"><h3>A mesma conta no terminal</h3><button type="button" class="btn sm" id="copy-cli">${svgI(ICO.copy)}<span>Copiar comando</span></button></div>
    <pre class="term"><span class="p">$</span> ${esc(cliLine())}</pre>
    ${state.history.length ? `<div class="sec-h"><h3>Cenários recentes</h3><p>DPS; a marca é o personagem atual</p></div><div class="hist">${state.history.map((h, i) => `<button type="button" data-hist="${i}" data-tip="${esc(tip(h.label, `${fmt(h.dps)} DPS`, `${sgn(pct(h.dps, b.CombinedDPS), 1)}% sobre hoje`))}"><span>${esc(h.label)}</span><span class="hb"><i style="width:${h.dps / hmax * 100}%"></i><em style="left:${b.CombinedDPS / hmax * 100}%"></em></span><b class="num">${fmt(h.dps)}</b></button>`).join('')}</div>` : ''}`;
  $('#copy-cli').onclick = async e => { const s = e.currentTarget.lastChild; try { await navigator.clipboard.writeText(cliLine()); s.textContent = 'Copiado'; } catch { s.textContent = 'Não deu para copiar'; } };
  renderHud();
}
function viewLab() {
  const l = state.lab, mg = mainGroup(), cand = [...new Set([...D.swaps.map(s => s.to), ...D.supports.map(s => s.name)])];
  return `
  <header class="head"><div><h1>Laboratório</h1><p>Mude qualquer coisa e o resultado sai do seu Path of Building enquanto você digita. A ficha à direita mostra a diferença.</p></div>
  <span class="status" id="lab-status"><i></i><span>…</span></span></header>
  <div class="lab">
    <form class="lab-form" id="lab-form" autocomplete="off">
      <div class="field"><label for="lab-mods">Mods somados ao personagem, um por linha</label><textarea id="lab-mods" name="mods" spellcheck="false" placeholder="30% increased Attack Speed…">${esc(l.mods)}</textarea>
        <div class="cmp">${D.mods.slice(0, 4).map(m => `<button type="button" class="chip" data-mod="${esc(m.mod)}">${esc(m.mod)}</button>`).join('')}</div></div>
      <div class="field"><label for="lab-slot">Item no lugar de</label>
        <select id="lab-slot" name="slot">${Object.keys(D.gear).map(s => `<option value="${esc(s)}" ${s === l.slot ? 'selected' : ''}>${esc(SLOTPT[s] || s)}: ${esc(D.gear[s].name)}</option>`).join('')}</select>
        <textarea id="lab-item" name="item" aria-label="Texto do item" spellcheck="false" placeholder="Cole o texto do item (Ctrl+C no jogo ou no trade)…">${esc(l.item)}</textarea></div>
      <div class="field"><label for="lab-swap-from">Trocar um suporte do ${esc(mg.gems[0].name)}</label>
        <div class="cmp"><select id="lab-swap-from" name="swapFrom"><option value="">nenhum</option>${mg.gems.slice(1).map(g => `<option ${g.name === l.swapFrom ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select><span class="cap">por</span>
        <select id="lab-swap-to" name="swapTo" aria-label="Novo suporte"><option value="">nenhum</option>${cand.map(n => `<option ${n === l.swapTo ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div></div>
      <div class="field"><label for="lab-gem">Nível do ${esc(mg.gems[0].name)}</label><div class="range-row"><input type="range" id="lab-gem" name="gem" min="${D.gemLevels[0].level}" max="21" value="${l.gem}"><b>${l.gem}</b></div></div>
      <div class="field"><label for="lab-level">Nível do personagem</label><div class="range-row"><input type="range" id="lab-level" name="level" min="${D.levels[0].level}" max="100" value="${l.level}"><b>${l.level}</b></div></div>
      <div class="cmp"><button type="button" class="btn" id="lab-reset">Voltar ao personagem atual</button></div>
    </form>
    <div id="lab-out"></div>
  </div>`;
}
function mountLab() {
  const f = $('#lab-form');
  const set = () => { const fd = new FormData(f); Object.assign(state.lab, { mods: fd.get('mods'), item: fd.get('item'), slot: fd.get('slot'), swapFrom: fd.get('swapFrom'), swapTo: fd.get('swapTo'), gem: +fd.get('gem'), level: +fd.get('level') }); f.querySelectorAll('.range-row').forEach(r => r.lastChild.textContent = r.firstChild.value); save(); runLab(); };
  f.addEventListener('input', set); f.addEventListener('submit', e => e.preventDefault());
  f.querySelectorAll('[data-mod]').forEach(b => b.onclick = () => { $('#lab-mods').value = b.dataset.mod; set(); });
  $('#lab-reset').onclick = () => { state.lab = { mods: '', slot: state.lab.slot, item: '', gem: mainGroup().gems[0].level, level: D.char.level, swapFrom: '', swapTo: '' }; LAB.result = null; save(); route(); };
  $('#lab-out').setAttribute('aria-live', 'polite');
  detectEngine().then(runLab);
}

/* rotas */
const ROUTES = [
  ['personagem', 'Visão geral', viewOverview], ['atributos', 'Atributos', viewAttrs], ['equipamento', 'Equipamento', viewGear], ['dano', 'Dano', viewDamage], ['gemas', 'Gemas', viewGems],
  ['arvore', 'Árvore passiva', viewTree, needTree, mountTree], ['atlas', 'Atlas', viewAtlas, needAtlas, mountAtlas],
  ['build', 'Build seguida', viewBuild], ['progressao', 'Progressão', viewProgress],
  ['lab', 'Laboratório', viewLab, null, mountLab], ['compras', 'Compras', () => viewBuy(), null, () => mountBuy()], ['assistente', 'Assistente', () => viewChat(), () => needAgents(), () => mountChat()],
  ['config', 'Configurações', () => viewSettings(), () => needChoices(), () => mountSettings()]
];
const GRPS = ['Personagem', 'Personagem', 'Personagem', 'Personagem', 'Personagem', 'Árvores', 'Árvores', 'Build', 'Build', 'Ferramentas', 'Ferramentas', 'Ferramentas', 'App'];
$('#nav').innerHTML = ROUTES.map(([id, l], i) => `${GRPS[i] !== GRPS[i - 1] ? `<div class="grp">${GRPS[i]}</div>` : ''}<a href="#${id}" data-r="${id}">${svgI(NAVI[id])}<span>${l}</span></a>`).join('');

async function route() {
  if (!D) return;
  const id = location.hash.slice(1) || 'personagem', i = Math.max(0, ROUTES.findIndex(x => x[0] === id)), r = ROUTES[i];
  document.querySelectorAll('#nav a').forEach(a => a.dataset.r === r[0] ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('#crumbs').innerHTML = `${GRPS[i]} › <b>${esc(r[1])}</b>`;
  hideTip();
  const view = $('#view');
  if (r[3]) { view.innerHTML = '<p class="loading">Carregando…</p>'; await r[3](); }
  const same = view.dataset.r === r[0], y = scrollY;
  ro.disconnect(); AFTER = [];
  view.innerHTML = r[2](); view.dataset.r = r[0];
  AFTER.forEach(f => f());
  scrollTo(0, same ? y : 0);
  renderHud();
  r[4]?.();
}
addEventListener('hashchange', route);

document.addEventListener('click', e => {
  const tg = e.target.closest('[data-toggle]');
  if (tg) { const box = tg.nextElementSibling; box.hidden = !box.hidden; tg.textContent = box.hidden ? 'Ver tabela' : 'Ocultar tabela'; tg.setAttribute('aria-expanded', String(!box.hidden)); return; }
  const t = e.target.closest('button,a'); if (!t) return;
  const d = t.dataset;
  if (d.slot) { state.slot = d.slot; save(); route(); }
  else if (d.set) { state.gearSet = d.set; save(); route(); }
  else if (d.wset) { state.wset = +d.wset; save(); route(); }
  else if (d.stage) { state.stage = d.stage; $('#stage-pick').value = d.stage; save(); route(); }
  else if (d.btab) { state.buildTab = d.btab; save(); route(); }
  else if (d.tstage) { state.treeStage = d.tstage; save(); route(); }
  else if (d.treeStage) { state.treeStage = d.treeStage; save(); }
  else if (d.sub) { state.atlasFilter = state.atlasFilter === d.sub ? null : d.sub; save(); route(); }
  else if (d.labslot) { state.lab.slot = d.labslot; save(); }
  else if (d.hist) { state.lab = { ...state.history[+d.hist].lab }; save(); route(); }
});

function toast(msg, ms = 4200) { let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); t.style.cssText = 'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);z-index:60;background:var(--panel);border:1px solid var(--line2);box-shadow:var(--shadow-dd);border-radius:10px;padding:12px 16px;max-width:min(92vw,520px)'; document.body.append(t); } t.textContent = msg; clearTimeout(t._h); t._h = setTimeout(() => t.remove(), ms); }
function stepLabel({ step, done, total }) {
  return step === 'engine' ? 'Carregando o PoB…' : done < total ? `Calculando ${Math.round(done / total * 100)}%` : 'Finalizando…';
}
/* o laboratório parte do personagem atual sempre que ele muda */
function adopt(data) {
  D = data; T = null; document.body.classList.remove('blank');
  if (state.labOf !== `${D.build}|${D.modified}`) {
    state.labOf = `${D.build}|${D.modified}`; state.history = [];
    state.lab = { mods: '', slot: Object.keys(D.gear)[0], item: '', gem: mainGroup().gems[0].level, level: D.char.level, swapFrom: '', swapTo: '' };
  }
  if (!D.gear[state.slot]) state.slot = Object.keys(D.gear)[0];
  LAB.modified = D.modified; LAB.result = null;
  $('#league').textContent = D.char.league; save(); fillStages(); route();
}
async function recollect() {
  if (!TAURI) return toast(ENGINE_OFF);
  const button = $('#btn-calc'), label = button.lastChild, first = $('#first-step');
  button.disabled = true; button.setAttribute('aria-busy', 'true');
  const stop = await window.__TAURI__.event.listen('coleta', e => { label.textContent = stepLabel(e.payload); const f = $('#first-step'); if (f) f.textContent = label.textContent; });
  try { await api.recollect(); adopt(await api.data()); toast('Todas as telas estão atualizadas.'); detectEngine(); }
  catch (e) { toast(String(e), 12000); if (first) first.textContent = ''; }
  stop(); label.textContent = 'Recalcular'; button.removeAttribute('aria-busy'); button.disabled = false;
}
$('#btn-calc').onclick = recollect;
$('#update').onclick = () => { location.hash = 'config'; };

function fillStages() {
  const pick = $('#stage-pick');
  pick.innerHTML = D.stages.map(s => `<option value="${esc(s.name)}">${D.plan ? esc(D.plan.author) + ' · ' : ''}${esc(STAGEPT(s.name))}</option>`).join('');
  if (!D.stages.some(s => s.name === state.stage)) state.stage = (D.stages.at(-2) || D.stages[0]).name;
  pick.value = state.stage; pick.hidden = !D.plan;
  pick.onchange = () => { state.stage = pick.value; state.treeStage = null; save(); route(); };
}

async function start() {
  const data = await api.data().catch(() => null);
  if (TAURI) { checkUpdate(); setInterval(checkUpdate, 6 * 3600e3); }
  // sem `tree` é coleta de uma versão antiga do app: refaz com o build que já estava em uso
  if (data?.tree) { adopt(data); detectEngine(); }
  else { await welcome(); if (data) recollect(); }
}
