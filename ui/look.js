/* idioma, contraste, fonte e tamanho do texto; o app e o overlay usam a mesma escolha, e a ampliação é da janela */
const LOOK = { contrast: 'system', easyFont: false, textSize: 100, language: 'system' };
const CONTRAST_ASKED = matchMedia('(prefers-contrast: more), (forced-colors: active)');
const highContrast = () => LOOK.contrast === 'on' || LOOK.contrast === 'system' && CONTRAST_ASKED.matches;
/* os textos fixos do HTML: data-tr="atributo=bloco.chave ..." */
const paintFixed = () => $$('[data-tr]').forEach(el => el.dataset.tr.split(' ').forEach(pair => { const [name, key] = pair.split('='); el.setAttribute(name, tr(key)); }));
function applyLook(next) {
  const page = document.documentElement, before = JSON.stringify(page.dataset);
  Object.assign(LOOK, next);
  page.dataset.contrast = highContrast() ? 'high' : LOOK.contrast === 'off' ? 'off' : 'normal';
  page.dataset.font = LOOK.easyFont ? 'easy' : 'normal'; page.dataset.text = LOOK.textSize > 100 ? 'large' : 'normal';
  useLanguage(LOOK.language);
  if (page.lang !== locale()) { page.lang = locale(); paintFixed(); return paintContent().then(() => { if (typeof repaint === 'function') return repaint(); }); }
  // a árvore e os gráficos leem as cores e as larguras ao desenhar
  if (JSON.stringify(page.dataset) !== before && typeof route === 'function') document.fonts.ready.then(route);
}
applyLook();
let lookReady = Promise.resolve();
if (window.__TAURI__) {
  window.__TAURI__.event.listen('look', ({ payload }) => applyLook(payload));
  lookReady = window.__TAURI__.core.invoke('look').then(applyLook, () => {});
}
CONTRAST_ASKED.addEventListener('change', () => applyLook());
