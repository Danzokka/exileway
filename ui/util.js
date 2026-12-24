const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FORMATS = {};
const fmt = (n, d = 0) => n == null || isNaN(n) ? '—' : (FORMATS[d] ??= new Intl.NumberFormat('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: d })).format(n);
const sgn = (n, d = 0) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n), d);
const pct = (a, b) => b ? (a / b - 1) * 100 : 0;
const LIST = new Intl.ListFormat('pt-BR');

/* links may come from third-party files, so only https ones are rendered or opened */
function httpsUrl(url) {
  try { const parsed = new URL(url); return parsed.protocol === 'https:' ? parsed.href : ''; } catch { return ''; }
}
/* `label` is markup; without a safe address nothing is rendered */
function extLink(url, label, attrs = '') {
  const safe = httpsUrl(url);
  return safe && `<a ${attrs} href="${esc(safe)}" target="_blank" rel="noopener">${label}</a>`;
}
