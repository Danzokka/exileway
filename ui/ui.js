/* components shared by the screens; labels and names must arrive escaped unless noted */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const navIcon = id => `<svg class="nv" viewBox="0 0 24 24" aria-hidden="true">${NAVI[id]}</svg>`;
const check = on => `<span class="chk${on ? ' on' : ''}">${glyph('check')}</span>`;
const plural = (n, one, many = one + 's') => `${fmt(n)} ${n === 1 ? one : many}`;
const signed = (n, d = 0, unit = '') => `<span class="${n > 0 ? 'ok' : n < 0 ? 'no' : 'd'}">${sgn(n, d)}${unit}</span>`;

const panel = (title, body, { action = '', flush, fill, id } = {}) => `<section class="pan${fill ? ' fill' : ''}"${id ? ` id="${id}"` : ''}><header><h2>${title}</h2><span class="sp"></span>${action}</header>${flush ? body : `<div class="in">${body}</div>`}</section>`;
const stats = items => `<div class="stats">${items.map(({ label, value = '', note = '', icon, color, id, tone = '' }) => `<div><span${color ? ` style="--k:var(--${color})"` : ''}>${icon ? glyph(icon) : ''}${label}</span><b class="${tone}"${id ? ` id="${id}"` : ''}>${value}</b><small>${note}</small></div>`).join('')}</div>`;
const busyMark = '<i class="spin"></i>';
const button = (label, { icon, kind = '', id, name, data = '' } = {}) => `<button type="button" class="btn ${kind}${label ? '' : ' ic'}"${id ? ` id="${id}"` : ''}${name ? ` aria-label="${name}"` : ''} ${data}>${icon ? glyph(icon) : ''}${label ? `<span>${label}</span>` : ''}</button>`;
const outLink = (url, label, kind = '') => extLink(url, `${glyph('ext')}<span>${label}</span>`, `class="btn ${kind}"`);
const meter = (part, { color, mark } = {}) => `<span class="meter" style="--f:${Math.max(0, Math.min(1, part || 0))};${color ? `--c:${color};` : ''}${mark == null ? '' : `--at:${Math.min(100, mark * 100)}%`}"><i></i>${mark == null ? '' : '<u></u>'}</span>`;
const empty = (title, text, action = '') => `<div class="void"><b>${title}</b><p>${text}</p>${action}</div>`;

/* one row per item: icon, name, bar and value */
const bars = (items, { width = '130px', end = '56px', max } = {}) => {
  const top = max ?? Math.max(...items.map(i => Math.abs(i.value)), 1e-9);
  return items.map(i => `<div class="mrow"${i.tip ? ` data-tip="${esc(i.tip)}"` : ''} style="grid-template-columns:${i.icon ? '20px ' : ''}minmax(0,${width}) minmax(0,1fr) ${end}">${i.icon || ''}<span class="t2">${i.label}</span>${meter(Math.abs(i.value) / top, { color: i.color })}<b class="${i.tone || ''}">${i.text ?? fmt(i.value)}</b></div>`).join('');
};

/* segmented control */
const seg = (id, options, on) => `<div class="seg" id="${id}" role="group"><i></i>${options.map(([k, l]) => `<button type="button" data-k="${esc(k)}" aria-pressed="${k === on}">${l}</button>`).join('')}</div>`;
function slideSeg(box) {
  const on = $('[aria-pressed=true]', box), mark = $('i', box);
  if (on) { mark.style.width = `${on.offsetWidth}px`; mark.style.transform = `translateX(${on.offsetLeft}px)`; }
}
function onSeg(id, pick) {
  const box = $('#' + id);
  slideSeg(box);
  box.onclick = e => {
    const chosen = e.target.closest('button'); if (!chosen) return;
    $$('button', box).forEach(b => b.setAttribute('aria-pressed', b === chosen));
    slideSeg(box); pick(chosen.dataset.k);
  };
}

/* select: a button that opens a listbox */
const select = (id, options, value, { label, full } = {}) => {
  const [key, text] = options.find(o => o[0] === value) || options[0] || ['', ''];
  return `<button type="button" class="btn sel${full ? ' full' : ''}" id="${id}" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-label="${label}" data-value="${esc(key)}"><span>${esc(text)}</span>${glyph('down')}</button>`;
};
const chosen = id => $('#' + id).dataset.value;
let closeMenu = () => {};
function onSelect(id, options, pick = () => {}) {
  const owner = $('#' + id);
  const open = () => {
    closeMenu();
    const menu = document.createElement('ul');
    let at = Math.max(0, options.findIndex(o => o[0] === owner.dataset.value)), typed = '', typing = 0;
    menu.className = 'menu'; menu.setAttribute('role', 'listbox'); menu.tabIndex = -1;
    menu.innerHTML = options.map(([k, l], i) => `<li role="option" id="${id}-${i}" data-i="${i}" aria-selected="${k === owner.dataset.value}">${esc(l)}${glyph('check')}</li>`).join('');
    document.body.append(menu);
    const box = owner.getBoundingClientRect();
    menu.style.minWidth = `${box.width}px`;
    menu.style.left = `${Math.max(8, Math.min(box.left, innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${box.bottom + menu.offsetHeight + 12 > innerHeight ? Math.max(8, box.top - menu.offsetHeight - 4) : box.bottom + 4}px`;
    owner.setAttribute('aria-expanded', 'true');
    const move = i => {
      at = Math.max(0, Math.min(options.length - 1, i));
      $$('li', menu).forEach((li, n) => li.classList.toggle('on', n === at));
      menu.children[at]?.scrollIntoView({ block: 'nearest' });
      menu.setAttribute('aria-activedescendant', `${id}-${at}`);
    };
    const close = back => { menu.remove(); owner.setAttribute('aria-expanded', 'false'); removeEventListener('pointerdown', outside, true); closeMenu = () => {}; if (back) owner.focus(); };
    const outside = e => { if (!menu.contains(e.target) && !owner.contains(e.target)) close(); };
    const take = i => { const [k, l] = options[i]; owner.dataset.value = k; $('span', owner).textContent = l; close(true); pick(k); };
    menu.onpointermove = e => { const li = e.target.closest('li'); if (li) move(+li.dataset.i); };
    menu.onclick = e => { const li = e.target.closest('li'); if (li) take(+li.dataset.i); };
    menu.onkeydown = e => {
      const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 }[e.key];
      if (e.key === 'Escape' || e.key === 'Tab') { e.stopPropagation(); if (e.key === 'Escape') e.preventDefault(); close(true); }
      else if (to != null) { e.preventDefault(); move(to); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); take(at); }
      else if (e.key.length === 1) {
        clearTimeout(typing); typed += e.key.toLowerCase(); typing = setTimeout(() => { typed = ''; }, 700);
        const hit = options.findIndex(o => o[1].toLowerCase().startsWith(typed)); if (hit >= 0) move(hit);
      }
    };
    addEventListener('pointerdown', outside, true);
    closeMenu = close; move(at); menu.focus();
  };
  owner.onclick = () => owner.getAttribute('aria-expanded') === 'true' ? closeMenu() : open();
  owner.onkeydown = e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(); } };
}

/* panel anchored to a button; one at a time */
let closePopover = () => {};
function popover(owner, html, { width = 280 } = {}) {
  const again = owner.getAttribute('aria-expanded') === 'true'; closePopover(); hideTip(); if (again) return document.createElement('div');
  const box = document.createElement('div'), at = owner.getBoundingClientRect();
  box.className = 'pop'; box.style.width = `${Math.min(width, innerWidth - 16)}px`; box.innerHTML = html; document.body.append(box);
  box.style.left = `${Math.max(8, Math.min(at.left, innerWidth - box.offsetWidth - 8))}px`;
  box.style.top = `${at.bottom + box.offsetHeight + 12 > innerHeight ? Math.max(8, at.top - box.offsetHeight - 6) : at.bottom + 6}px`;
  owner.setAttribute('aria-expanded', 'true');
  const outside = e => { if (!box.contains(e.target) && !owner.contains(e.target)) closePopover(); };
  const keys = e => {
    const by = { ArrowDown: 1, ArrowUp: -1, Tab: e.shiftKey ? -1 : 1 }[e.key], all = $$('button:not(:disabled)', box);
    if (e.key === 'Escape') { e.stopPropagation(); closePopover(true); } else if (by && all.length) { e.preventDefault(); all[(all.indexOf(document.activeElement) + by + all.length) % all.length].focus(); }
  };
  closePopover = back => { box.remove(); owner.setAttribute('aria-expanded', 'false'); removeEventListener('pointerdown', outside, true); removeEventListener('keydown', keys, true); closePopover = () => {}; if (back) owner.focus(); };
  box.addEventListener('focusout', e => { if (e.relatedTarget && !box.contains(e.relatedTarget) && e.relatedTarget !== owner) closePopover(); });
  addEventListener('pointerdown', outside, true); addEventListener('keydown', keys, true);
  $('[aria-checked=true],[aria-current],button', box)?.focus({ focusVisible: false });
  return box;
}

/* slider for whole numbers */
const slider = (id, { min, max, value, label }) => `<div class="rng" id="${id}" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${value}" style="--f:${(value - min) / (max - min || 1)}"><i></i><u></u></div>`;
function onSlide(id, change) {
  const box = $('#' + id), min = +box.ariaValueMin, max = +box.ariaValueMax;
  const set = value => {
    value = Math.max(min, Math.min(max, Math.round(value))); if (value === +box.ariaValueNow) return;
    box.setAttribute('aria-valuenow', value); box.style.setProperty('--f', (value - min) / (max - min || 1)); change(value);
  };
  const drag = e => { const r = box.getBoundingClientRect(); set(min + (e.clientX - r.left - 8) / (r.width - 16) * (max - min)); };
  box.onpointerdown = e => { box.setPointerCapture(e.pointerId); box.onpointermove = drag; drag(e); };
  box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; };
  box.onkeydown = e => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5, Home: min - max, End: max - min }[e.key];
    if (by) { e.preventDefault(); set(+box.ariaValueNow + by); }
  };
}

/* text field that grows with its content; `value` is raw text */
const area = (id, { value = '', placeholder = '', label }) => `<textarea class="inp" id="${id}" rows="1" spellcheck="false" aria-label="${label}" placeholder="${placeholder}">${esc(value)}</textarea>`;
function onArea(id, change = () => {}) {
  const box = $('#' + id), grow = () => { box.style.height = 'auto'; box.style.height = `${box.scrollHeight + 2}px`; };
  grow(); box.oninput = () => { grow(); change(box.value); };
}

/* list where one row is open in the details panel */
function onPick(id, open, first) {
  const list = $('#' + id);
  const go = key => { $$('.li[data-i]', list).forEach(b => b.setAttribute('aria-pressed', b.dataset.i === String(key))); open(key); };
  list.onclick = e => { const row = e.target.closest('.li[data-i]'); if (row) go(row.dataset.i); };
  if (first != null && $('.main').clientWidth > 960) go(first);
}

const sideHead = title => `<div class="hd">${esc(title)}<span class="sp"></span>${button('', { icon: 'x', kind: 'gh', name: 'Fechar', data: 'data-close' })}</div>`;
let sideOwner = null;
function closeSide() {
  const held = $('#side').contains(document.activeElement);
  $('#side').classList.add('shut'); if (held) sideOwner?.focus();
  $$('#page [aria-pressed=true][data-i]').forEach(b => b.setAttribute('aria-pressed', 'false'));
  contextChanged();
}
function openSide(title, body) {
  const box = $('#side'), from = document.activeElement;
  if (!box.contains(from)) sideOwner = from;
  box.innerHTML = `<div>${sideHead(title)}${body}</div>`; box.classList.remove('shut'); box.scrollTop = 0; box.onclick = null;
  $('[data-close]', box).onclick = closeSide;
  contextChanged();
}

/* tooltip: plain text split by "|", or markup given by the screen */
const TIP = $('#tip');
const hideTip = () => { TIP.hidden = true; };
addEventListener('pointerdown', hideTip, true);
function placeTip(x, y) {
  TIP.hidden = false;
  TIP.style.left = `${x + 14 + TIP.offsetWidth > innerWidth - 8 ? Math.max(8, x - TIP.offsetWidth - 14) : x + 14}px`;
  TIP.style.top = `${Math.max(8, Math.min(innerHeight - TIP.offsetHeight - 8, y + 14))}px`;
}
const tipLines = (title, lines, tone = '') => `<b>${esc(title)}</b>${lines.map(l => `<div class="${tone}">${esc(l)}</div>`).join('')}`;
function showTip(e, html) { TIP.innerHTML = html; placeTip(e.clientX, e.clientY); }
document.addEventListener('pointermove', e => {
  const owner = e.target.closest?.('[data-tip]'); if (!owner) return;
  const [title, ...lines] = owner.dataset.tip.split('|');
  showTip(e, tipLines(title, lines));
});
document.addEventListener('pointerout', e => { if (e.target.closest?.('[data-tip]')) hideTip(); });

/* counts from one number to the other */
function roll(from, to, put, ms = 420) {
  if (calm.matches) return put(to);
  const start = performance.now();
  const frame = now => {
    const k = Math.min(1, Math.max(0, (now - start) / ms));
    put(from + (to - from) * (1 - (1 - k) ** 4));
    if (k < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/* island: icon, sentence and value; `run` is what a click does, otherwise it opens the history */
const ISLAND = { log: [], timer: 0, idle: null, now: null };
const BACK_MS = 4200, LONG_TEXT = 64;
function paintIsland(msg) {
  const box = $('#isl'), next = document.createElement('span');
  clearTimeout(ISLAND.timer); ISLAND.now = msg;
  $$(':scope > span', box).forEach(old => { old.classList.add('out'); setTimeout(() => old.remove(), 180); });
  next.className = 'out'; next.innerHTML = `${msg.icon || ''}<span>${esc(msg.text.length > LONG_TEXT ? msg.text.slice(0, LONG_TEXT) + '…' : msg.text)}</span>${msg.value ? `<b class="b">${msg.value}</b>` : ''}`;
  box.append(next); box.style.width = `${next.offsetWidth + 2}px`;
  requestAnimationFrame(() => requestAnimationFrame(() => next.classList.remove('out')));
}
const rest = () => { if (ISLAND.idle) paintIsland(ISLAND.idle); };
/* a message on screen stays until its time ends */
function setIdle(msg) { const quiet = !ISLAND.now || ISLAND.now === ISLAND.idle; ISLAND.idle = msg; if (quiet) rest(); }
function say(msg, { keep, log = true } = {}) {
  paintIsland(msg);
  if (log) { ISLAND.log = [{ ...msg, at: new Date() }, ...ISLAND.log].slice(0, 20); paintLog(); }
  if (msg.text.length > LONG_TEXT) openLog(true);
  if (!keep) ISLAND.timer = setTimeout(rest, msg.run ? BACK_MS * 3 : BACK_MS);
}
const complain = error => say({ icon: '<i class="dot" style="background:var(--no)"></i>', text: typeof error === 'string' ? error : errorText(error) });
function paintLog() {
  $('#log').innerHTML = ISLAND.log.map(m => `<div class="li"><span>${m.icon || ''}</span><span>${esc(m.text)} <span class="d">${m.at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></span><span class="r b">${m.value || ''}</span></div>`).join('') || '<div class="li"><span></span><span class="m">Nenhum aviso ainda.</span></div>';
}
function openLog(on) { $('#log').classList.toggle('shut', !on); $('#isl').setAttribute('aria-expanded', on); }
$('#isl').onclick = () => { if (ISLAND.now?.run) { const { run } = ISLAND.now; rest(); run(); } else openLog($('#log').classList.contains('shut')); };
addEventListener('click', e => { if (!e.target.closest('.isl')) openLog(false); });
paintLog();
