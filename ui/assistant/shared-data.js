/* o que a pessoa guardou e o assistente pode ler; quem barra o que está desligado é o Rust */
const SHARED_DATA = { stash: 'stash', saved_builds: 'library', character_history: 'history', wishlist: 'wishlist' };
function paintShared() {
  const box = $('#shared-data'); if (!box) return;
  const hidden = CHOICES.settings.hiddenFromAssistant;
  box.innerHTML = Object.entries(SHARED_DATA).map(([id, screen]) => `<div class="krow gamerow">${navIcon(screen).replace('class="nv"', 'class="g"')}<span><b>${tr(`nav.${screen}`)}</b><small class="m">${tr(`sharedData.${id}`)}</small></span><button type="button" role="switch" aria-checked="${!hidden.includes(id)}" aria-label="${tr('sharedData.can_read', { name: tr(`nav.${screen}`) })}" data-share="${id}"><span class="swt" style="display:block"><i></i></span></button></div>`).join('');
  box.onclick = async e => {
    const id = e.target.closest('[data-share]')?.dataset.share; if (!id) return;
    const next = hidden.includes(id) ? hidden.filter(h => h !== id) : [...hidden, id];
    try { await api.choose({ ...CHOICES.settings, hiddenFromAssistant: next }); CHOICES.settings.hiddenFromAssistant = next; } catch (err) { complain(err); }
    paintShared(); $(`[data-share="${id}"]`)?.focus({ preventScroll: true });
  };
}

const DATA_KEYS = { ...Object.fromEntries(Object.entries(SHARED_DATA).map(([id, screen]) => [id, `nav.${screen}`])), followed_build: 'sharedData.followed_build', patch_notes: 'nav.patch', video_captions: 'sharedData.video_captions' };
/* o que entrou na resposta, com a data de cada dado quando a ferramenta diz */
function usedData(msg) {
  const read = msg.parts.flatMap(p => p.steps || []).filter(s => s.state === 'ok' && DATA_KEYS[s.name]);
  return [...new Set(read.map(s => s.date ? tr('sharedData.dated', { name: tr(DATA_KEYS[s.name]), date: new Date(s.date).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' }) }) : tr(DATA_KEYS[s.name])))];
}
const usedHtml = msg => { const used = usedData(msg); return used.length ? `<p class="pre used">${glyph('book')}<span>${tr('sharedData.used', { list: esc(LIST.format(used)) })}</span></p>` : ''; };
