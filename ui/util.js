const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FORMATS = {};
const fmt = (n, d = 0) => n == null || isNaN(n) ? '—' : (FORMATS[language + d] ??= new Intl.NumberFormat(locale(), { maximumFractionDigits: d, minimumFractionDigits: d })).format(n);
const sgn = (n, d = 0) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n), d);
const pct = (a, b) => b ? (a / b - 1) * 100 : 0;
/* três algarismos que contam, porque uma gema pode valer 0,0006 divine */
const exact = n => n >= 100 ? fmt(n) : n.toLocaleString(locale(), { maximumSignificantDigits: 3 });
const LIST = { format: items => new Intl.ListFormat(locale()).format(items) };
/* número para um campo ou para a planilha, sem separar o milhar */
const plainNumber = n => n.toLocaleString(locale(), { useGrouping: false, maximumFractionDigits: 8 });
const decimalMark = () => plainNumber(.5)[1];

/* o que cada tela esquece quando chega outro personagem, com o que ainda estava a caminho; recebe se o build é outro */
const FORGET = [];

/* links may come from third-party files, so only https ones are rendered or opened */
function httpsUrl(url) {
  try { const parsed = new URL(url); return parsed.protocol === 'https:' ? parsed.href : ''; } catch { return ''; }
}
/* `label` is markup; without a safe address nothing is rendered */
function extLink(url, label, attrs = '') {
  const safe = httpsUrl(url);
  return safe && `<a ${attrs} href="${esc(safe)}" target="_blank" rel="noopener">${label}</a>`;
}
