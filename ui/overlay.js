const ROWS = [['Life', 'Vida'], ['EnergyShield', 'Escudo'], ['TotalEHP', 'Vida efetiva'], ['FireResist', 'Fogo'], ['ColdResist', 'Frio'], ['LightningResist', 'Raio']];
const SHOWN_MS = 9000, AFTER_HOVER_MS = 2000;
const tone = v => Math.abs(v) < .5 ? 'same' : v > 0 ? 'up' : 'down';
const { core, event } = window.__TAURI__, card = $('#card');
let timer = 0;
const hide = () => core.invoke('hide_overlay');
const head = (title, sub = '') => `<header><div><b>${esc(title)}</b>${sub && `<small>${esc(sub)}</small>`}</div><button type="button" class="close" aria-label="Fechar">✕</button></header>`;

function rated(item) {
  if (item.error) return head(`Não consegui medir. ${errorText(item.error)}`);
  const dps = item.delta.CombinedDPS, short = Object.entries(ATTRIBUTE_NAMES).filter(([k]) => item.missing[k] > 0).map(([k, l]) => `${fmt(item.missing[k])} de ${l}`);
  return `${head(item.title, `${item.base} · ${slotName(item.slot)}`)}
    <p class="lead ${tone(dps)}">${sgn(item.dps ? dps / item.dps * 100 : 0, 1)}% <small>de DPS (${sgn(dps)})</small></p>
    <dl>${ROWS.map(([k, l]) => `<div><dt>${l}</dt><dd class="${tone(item.delta[k])}">${sgn(item.delta[k])}</dd></div>`).join('')}</dl>
    ${short.length ? `<p class="short">A troca deixa faltando ${LIST.format(short)}.</p>` : ''}`;
}
const VIEWS = { busy: () => head('Medindo no seu personagem…'), failed: m => head(errorText(m.error)), rated: m => rated(m.item) };

event.listen('measurement', ({ payload }) => {
  card.innerHTML = VIEWS[payload.status](payload);
  $('.close', card).onclick = hide;
  clearTimeout(timer);
  if (payload.status !== 'busy') timer = setTimeout(hide, SHOWN_MS);
  const margin = parseFloat(getComputedStyle(card).marginTop) * 2;
  core.invoke('fit_overlay', { height: Math.ceil(card.getBoundingClientRect().height + margin) });
});
card.onmouseenter = () => clearTimeout(timer);
card.onmouseleave = () => { timer = setTimeout(hide, AFTER_HOVER_MS); };
