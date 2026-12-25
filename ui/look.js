/* contraste, fonte e tamanho do texto; o app e o overlay usam a mesma escolha, e a ampliação é da janela */
const LOOK = { contrast: 'system', easyFont: false, textSize: 100 };
const CONTRAST_ASKED = matchMedia('(prefers-contrast: more), (forced-colors: active)');
const highContrast = () => LOOK.contrast === 'on' || LOOK.contrast === 'system' && CONTRAST_ASKED.matches;
function applyLook(next) {
  const page = document.documentElement, before = JSON.stringify(page.dataset);
  Object.assign(LOOK, next);
  page.dataset.contrast = highContrast() ? 'high' : LOOK.contrast === 'off' ? 'off' : 'normal';
  page.dataset.font = LOOK.easyFont ? 'easy' : 'normal'; page.dataset.text = LOOK.textSize > 100 ? 'large' : 'normal';
  // a árvore e os gráficos leem as cores e as larguras ao desenhar
  if (JSON.stringify(page.dataset) !== before && typeof route === 'function') document.fonts.ready.then(route);
}
applyLook();
if (window.__TAURI__) {
  window.__TAURI__.event.listen('look', ({ payload }) => applyLook(payload));
  window.__TAURI__.core.invoke('look').then(applyLook, () => {});
}
CONTRAST_ASKED.addEventListener('change', () => applyLook());
