/* contraste, tamanho e fonte, em Configurações; vale na hora e também no cartão do jogo */
const CONTRASTS = [['system', 'Seguir o sistema'], ['on', 'Ligado'], ['off', 'Desligado']];
const TEXT_SIZES = [100, 110, 125, 150].map(n => [String(n), `${n}%`]);
const lookSection = () => section_('book', 'Leitura', 'Vale no app e no cartão sobre o jogo.', `<div class="field"><span class="m">Alto contraste</span><div>${seg('set-contrast', CONTRASTS, LOOK.contrast)}</div></div>
  <div class="field"><span class="m">Tamanho do texto</span><div>${seg('set-text', TEXT_SIZES, String(LOOK.textSize))}</div></div>
  <div class="krow gamerow">${glyph('edit')}<span><b>Fonte de leitura mais fácil</b><small class="m">Letras parecidas, como I, l e 1, ficam mais diferentes</small></span><button type="button" role="switch" aria-checked="${LOOK.easyFont}" aria-label="Fonte de leitura mais fácil" id="set-font"><span class="swt" style="display:block"><i></i></span></button></div>`);
function wireLook() {
  const put = async change => { try { await api.choose({ ...CHOICES.settings, ...change }); Object.assign(CHOICES.settings, change); } catch (e) { complain(e); go('settings'); } };
  onSeg('set-contrast', contrast => put({ contrast })); onSeg('set-text', n => put({ textSize: +n }));
  $('#set-font').onclick = () => put({ easyFont: !LOOK.easyFont });
}
