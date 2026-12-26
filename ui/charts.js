/* line chart with an area below and a reading under the mouse */
const LIVE = [];
const PAD = { top: 8, right: 10, bottom: 24, left: 46 }, PAD_DOTS = { top: 24, right: 40, bottom: 24, left: 72 };
/* the diamond of the logo marks every measured point */
const mark = (x, y, r, fill) => `<path d="M${x} ${y - r}l${r * .75} ${r}l${-r * .75} ${r}l${-r * .75} ${-r}z" fill="${fill}" stroke="var(--bg1)" stroke-width="2" paint-order="stroke"/>`;
const lineOf = points => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

function niceScale(values, steps) {
  const low = Math.min(...values), high = Math.max(...values), span = high - low || Math.abs(high) * .1 || 1;
  const raw = span * 1.3 / steps, power = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(m => m * power).find(s => s >= raw);
  const from = Math.max(low >= 0 ? 0 : -Infinity, Math.floor((low - span * .12) / step) * step);
  return { from, to: Math.max(Math.ceil((high + span * .06) / step) * step, from + step), step };
}

/* `on` is the reached point: what comes after it stays dim; `zero` starts the scale at 0 and `every` spaces the labels */
function lineChart(id, { labels, values, on, dots, color = 'var(--ac)', tip, format = v => fmt(v), pick, zero, every: spaced }) {
  const box = $('#' + id); box.innerHTML = '<svg aria-hidden="true"></svg>';
  const svg = $('svg', box), chart = { on, values };
  let points = [];
  chart.draw = () => {
    const w = box.clientWidth, h = box.clientHeight, room = Math.max(60, Math.max(...labels.map(l => l.length)) * 7 + 16); if (!w || !h) return;
    const pad = dots ? PAD_DOTS : PAD, count = chart.values.length, { from, to, step } = niceScale(zero ? [0, ...chart.values] : chart.values, 4), reached = chart.on ?? count - 1;
    const x = i => count < 2 ? (pad.left + w - pad.right) / 2 : pad.left + i * (w - pad.left - pad.right) / (count - 1), y = v => pad.top + (to - v) / (to - from) * (h - pad.top - pad.bottom), floor = h - pad.bottom;
    points = chart.values.map((v, i) => [x(i), y(v)]);
    const closed = list => `${lineOf(list)}L${list.at(-1)[0]} ${floor}L${list[0][0]} ${floor}Z`, done = points.slice(0, reached + 1);
    let out = '';
    for (let v = from; v <= to + step / 1e6; v += step) out += `<path d="M${dots ? 48 : pad.left} ${y(v)}H${w - (dots ? 6 : pad.right)}" stroke="var(--ln)"/><text x="${(dots ? 48 : pad.left) - 8}" y="${y(v) + 4}" text-anchor="end">${format(v)}</text>`;
    const every = spaced || Math.ceil(count / Math.max(2, Math.floor((w - pad.left) / (dots ? room : 64))));
    labels.forEach((l, i) => { if (i % every === 0) out += `<text x="${x(i)}" y="${h - 4}" text-anchor="${dots || count < 2 ? 'middle' : i === 0 ? 'start' : i === count - 1 ? 'end' : 'middle'}">${esc(l)}</text>`; });
    if (reached < count - 1) out += `<path d="${closed(points)}" fill="${color}" opacity=".16"/><path d="${lineOf(points)}" fill="none" stroke="#53709e" stroke-width="2" stroke-linejoin="round"/>`;
    if (done.length > 1) out += `<path d="${closed(done)}" fill="${color}" opacity=".24"/><path d="${lineOf(done)}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round"/>`;
    if (dots) points.forEach(([px, py], i) => { out += `${mark(px, py, i === reached ? 8 : 6, i <= reached ? color : 'var(--ln2)')}${i % every === 0 ? `<text class="v${i === reached ? ' on' : ''}" x="${px}" y="${py - 13}" text-anchor="middle">${format(chart.values[i])}</text>` : ''}`; });
    else if (chart.on != null) points.forEach(([px, py], i) => { out += mark(px, py, i === reached ? 8 : 5, i <= reached ? color : 'var(--ink3)'); });
    svg.innerHTML = `${out}<g class="hov" opacity="0"><path d="M0 ${pad.top}V${floor}" stroke="#5b616b"/><g class="at">${mark(0, 0, 7, 'var(--ink)')}</g></g>`;
  };
  const near = e => { const at = e.clientX - box.getBoundingClientRect().left; return points.reduce((best, p, i) => Math.abs(p[0] - at) < Math.abs(points[best][0] - at) ? i : best, 0); };
  box.onpointermove = e => {
    if (!points.length) return;
    const i = near(e), hover = $('.hov', svg);
    hover.setAttribute('opacity', 1); $('path', hover).setAttribute('transform', `translate(${points[i][0]})`);
    $('.at', hover).setAttribute('transform', `translate(${points[i]})`);
    showTip(e, tipLines(...tip(i)));
  };
  box.onpointerleave = () => { hideTip(); $('.hov', svg)?.setAttribute('opacity', 0); };
  if (pick) { box.style.cursor = 'pointer'; box.onclick = e => pick(near(e)); }
  watchSize(box, chart.draw);
  return chart;
}
function watchSize(box, draw) { const watcher = new ResizeObserver(draw); watcher.observe(box); LIVE.push(watcher); draw(); }
const dropCharts = () => LIVE.splice(0).forEach(w => w.disconnect());

/* columns drawn by CSS: [{ label, value, text, tone, tip }] */
const columns = items => {
  const top = Math.max(...items.map(i => i.value), 1e-9);
  return `<div class="cols">${items.map(i => `<span class="${i.tone || ''}" style="--f:${i.value / top}" data-tip="${esc(i.tip)}"><b>${i.text ?? ''}</b><i></i>${i.label}</span>`).join('')}</div>`;
};
