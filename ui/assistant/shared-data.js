/* o que a pessoa guardou e o assistente pode ler; quem barra o que está desligado é o Rust */
const SHARED_DATA = [
  ['stash', 'Stash', 'O que você contou e quanto vale', 'stash'],
  ['saved_builds', 'Builds guardados', 'As etapas de cada um e a build que você segue', 'library'],
  ['character_history', 'Histórico', 'Nível, DPS e defesas de cada versão do personagem', 'history'],
  ['wishlist', 'Lista de desejos', 'Só os desejos que as notas de patch citam', 'wishlist']
];
function paintShared() {
  const box = $('#shared-data'); if (!box) return;
  const hidden = CHOICES.settings.hiddenFromAssistant;
  box.innerHTML = SHARED_DATA.map(([id, name, note, icon]) => `<div class="krow gamerow">${navIcon(icon).replace('class="nv"', 'class="g"')}<span><b>${name}</b><small class="m">${note}</small></span><button type="button" role="switch" aria-checked="${!hidden.includes(id)}" aria-label="O assistente pode ler: ${name}" data-share="${id}"><span class="swt" style="display:block"><i></i></span></button></div>`).join('');
  box.onclick = async e => {
    const id = e.target.closest('[data-share]')?.dataset.share; if (!id) return;
    const next = hidden.includes(id) ? hidden.filter(h => h !== id) : [...hidden, id];
    try { await api.choose({ ...CHOICES.settings, hiddenFromAssistant: next }); CHOICES.settings.hiddenFromAssistant = next; } catch (err) { complain(err); }
    paintShared(); $(`[data-share="${id}"]`)?.focus({ preventScroll: true });
  };
}

const DATA_NAMES = { ...Object.fromEntries(SHARED_DATA), followed_build: 'Build que você segue', patch_notes: 'Notas de patch', video_captions: 'Legenda do vídeo' };
/* o que entrou na resposta, com a data de cada dado quando a ferramenta diz */
function usedData(msg) {
  const read = msg.parts.flatMap(p => p.steps || []).filter(s => s.state === 'ok' && DATA_NAMES[s.name]);
  return [...new Set(read.map(s => `${DATA_NAMES[s.name]}${s.date ? ` de ${new Date(s.date).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}`))];
}
const usedHtml = msg => { const used = usedData(msg); return used.length ? `<p class="pre used">${glyph('book')}<span>Dados usados: ${esc(LIST.format(used))}</span></p>` : ''; };
