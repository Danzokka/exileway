/* idioma, contraste, tamanho e fonte, em Configurações; vale na hora e também no cartão do jogo */
const CONTRASTS = () => [['system', tr('look.system')], ['on', tr('look.on')], ['off', tr('look.off')]];
const LANGUAGES = () => [['system', tr('look.system')], ['pt', tr('look.portuguese')], ['en', tr('look.english')]];
const TEXT_SIZES = [100, 110, 125, 150].map(n => [String(n), `${n}%`]);
const lookSection = () => section_('book', tr('look.title'), tr('look.note'), `<div class="field"><span class="m">${tr('look.language')}</span><div>${seg('set-language', LANGUAGES(), LOOK.language)}</div></div>
  <div class="field"><span class="m">${tr('look.contrast')}</span><div>${seg('set-contrast', CONTRASTS(), LOOK.contrast)}</div></div>
  <div class="field"><span class="m">${tr('look.text_size')}</span><div>${seg('set-text', TEXT_SIZES, String(LOOK.textSize))}</div></div>
  <div class="krow gamerow">${glyph('edit')}<span><b>${tr('look.easy_font')}</b><small class="m">${tr('look.easy_font_note')}</small></span><button type="button" role="switch" aria-checked="${LOOK.easyFont}" aria-label="${tr('look.easy_font')}" id="set-font"><span class="swt" style="display:block"><i></i></span></button></div>`);
function wireLook() {
  const put = async change => { try { await api.choose({ ...CHOICES.settings, ...change }); Object.assign(CHOICES.settings, change); } catch (e) { complain(e); go('settings'); } };
  onSeg('set-language', language => put({ language })); onSeg('set-contrast', contrast => put({ contrast })); onSeg('set-text', n => put({ textSize: +n }));
  $('#set-font').onclick = () => put({ easyFont: !LOOK.easyFont });
}
