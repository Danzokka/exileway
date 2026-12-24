const ROWS = [['TotalEHP', 'Vida efetiva'], ['Life', 'Vida'], ['EnergyShield', 'Escudo'], ['FireResist', 'Fogo'], ['ColdResist', 'Frio'], ['LightningResist', 'Raio'], ['ChaosResist', 'Caos']];
const SHOWN_MS = 12000, AFTER_HOVER_MS = 2000, ROLL_MS = 420, FULL_BAR = .1;
const { core, event } = window.__TAURI__, card = $('#card');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let timer = 0, shown = '';
const hide = () => core.invoke('hide_overlay');
const isResist = key => key.endsWith('Resist');
const tone = v => v > 0 ? 'up' : 'down';
const icon = src => src ? `<img src="${esc(core.convertFileSrc(src, 'art'))}" alt="">` : '';
const CLOSE = '<button type="button" class="close" aria-label="Fechar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>';
const TRACE = '<svg viewBox="0 0 126 148" preserveAspectRatio="none" aria-hidden="true"><path class="trace" pathLength="400" d="M1.5 148V63a61.5 61.500 0 0 1 123 0V148"/></svg>';

const scene = (name, sub, icons = {}, rarity = '') => `<div class="scene ${esc(rarity.toLowerCase())}">
  <div class="arch worn">${icon(icons.worn)}</div><div class="arch found">${icon(icons.item)}${TRACE}</div>
  <div class="who"><h1>${esc(name)}</h1><p>${sub}</p></div>${CLOSE}</div>`;

/* the longest bar is 10% of what the character has, or the biggest change when it is more than that */
function bars({ delta, now }) {
  const rows = ROWS.filter(([k]) => Math.abs(delta[k]) >= .5).map(([k, label]) => ({ k, label, by: delta[k], part: Math.abs(delta[k]) / Math.max(isResist(k) ? 75 : now[k], 1) }));
  const full = Math.max(FULL_BAR, ...rows.map(r => r.part));
  return rows.map(({ k, label, by, part }) => `<li><span>${label}</span><span class="beam"><i class="${tone(by)}" style="width:${part / full * 50}%"></i></span>
    <b class="${tone(by)}">${isResist(k) ? `${fmt(now[k] + by)}%` : sgn(by)}</b></li>`).join('');
}

function verdict(item) {
  const dps = item.delta.CombinedDPS, share = item.dps ? dps / item.dps * 100 : 0;
  if (Math.abs(share) < .05) return '<p class="verdict"><b class="still">Mesmo DPS</b></p>';
  return `<p class="verdict"><b class="${tone(dps)}" id="share" data-to="${share}">${sgn(share, 1)}%</b><span>de DPS<br>${fmt(item.dps + dps)}</span></p>`;
}

function rated({ item, icons }) {
  if (item.error) return failed(item);
  const short = Object.entries(ATTRIBUTE_NAMES).filter(([k]) => item.missing[k] > 0).map(([k, l]) => `${fmt(item.missing[k])} de ${l}`);
  const sub = item.worn ? `no lugar de<br>${esc(item.worn.title)}` : `${esc(slotName(item.slot))}, hoje vazio`, rows = bars(item);
  return `${scene(item.title, sub, icons, item.rarity)}<div class="pad">${verdict(item)}
    ${rows ? `<ul class="bars">${rows}</ul>` : '<p class="rest">Vida, escudo e resistências não mudam.</p>'}
    ${short.length ? `<p class="lack">Falta ${LIST.format(short)} para equipar.</p>` : ''}</div>`;
}
const failed = ({ error }) => `<div class="pad failed"><p>${esc(errorText(error))}</p>${CLOSE}</div>`;
const busy = () => scene('Medindo', 'no seu personagem');
const VIEWS = { busy, failed, rated };

function roll(el) {
  if (!el || calm.matches) return;
  const to = +el.dataset.to, start = performance.now();
  const frame = t => {
    if (!el.isConnected) return;
    const k = Math.min(1, Math.max(0, (t - start) / ROLL_MS));
    el.textContent = `${sgn(to * (1 - (1 - k) ** 4), 1)}%`;
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

event.listen('measurement', ({ payload }) => {
  shown = payload.item?.title ?? '';
  card.className = `card ${payload.status}`;
  card.innerHTML = VIEWS[payload.status](payload);
  $('.close', card).onclick = hide;
  roll($('#share', card));
  clearTimeout(timer);
  if (payload.status !== 'busy') timer = setTimeout(hide, SHOWN_MS);
  const margin = parseFloat(getComputedStyle(card).marginTop) * 2;
  core.invoke('fit_overlay', { height: Math.ceil(card.getBoundingClientRect().height + margin) });
});
event.listen('icons', ({ payload }) => {
  if (payload.title !== shown) return;
  $('.found', card)?.insertAdjacentHTML('afterbegin', icon(payload.icons.item));
});
card.onmouseenter = () => clearTimeout(timer);
card.onmouseleave = () => { timer = setTimeout(hide, AFTER_HOVER_MS); };
