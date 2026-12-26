/* components shared by the screens; labels and names must arrive escaped unless noted */
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const navIcon = id => `<svg class="nv" viewBox="0 0 24 24" aria-hidden="true">${NAVI[id]}</svg>`;
const check = on => `<span class="chk${on ? ' on' : ''}">${glyph('check')}</span>`;
const plural = (n, one, many = one + 's') => `${fmt(n)} ${n === 1 ? one : many}`;
const signed = (n, d = 0, unit = '') => `<span class="${n > 0 ? 'ok' : n < 0 ? 'no' : 'd'}">${sgn(n, d)}${unit}</span>`;

const tinted = (icon, color) => glyph(icon).replace('<svg', `<svg style="--k:var(--${color})"`);
const panel = (title, body, { action = '', flush, fill, id, icon } = {}) => `<section class="pan${fill ? ' fill' : ''}"${id ? ` id="${id}"` : ''}><header>${icon?.startsWith('<') ? icon : ''}<h2>${title}</h2><span class="sp"></span>${action}</header>${flush ? body : `<div class="in">${body}</div>`}</section>`;
const keyCaps = key => `<span class="keys">${keyLabel(key).split(' + ').map(k => `<kbd>${esc(k)}</kbd>`).join('')}</span>`;
/* small fact with its icon: a requirement, a gain, a state */
const tag = (icon, text, tone = '') => `<span class="tag ${tone}">${icon ? glyph(icon) : ''}${text}</span>`;
const STAT_LOOKS = () => ({ CombinedDPS: ['k_dps', 'ac', 'DPS'], TotalEHP: ['k_ehp', 'plain', tr('common.ehp')], SpiritUnreserved: ['k_spirit', 'spirit', 'Spirit'], Life: ['k_life', 'life', tr('common.life')], EnergyShield: ['k_es', 'es', tr('common.es')] });
/* change of a stat: icon, value and, with `top`, a bar on the scale of the column */
function gainCell(stat, by, { top, text } = {}) {
  const [icon, color, name] = STAT_LOOKS()[stat];
  if (!by) return '<span class="gain"></span>';
  return `<span class="gain ${by > 0 ? 'ok' : 'no'}" aria-label="${name} ${sgn(by)}"><b>${tinted(icon, color)}${text ?? sgn(by)}</b>${top ? `<i style="--f:${Math.min(1, Math.abs(by) / top)}"></i>` : ''}</span>`;
}
const busyMark = '<i class="spin"></i>';
const button = (label, { icon, kind = '', id, name, data = '' } = {}) => `<button type="button" class="btn ${kind}${label ? '' : ' ic'}"${id ? ` id="${id}"` : ''}${name ? ` aria-label="${name}"` : ''} ${data}>${icon ? glyph(icon) : ''}${label ? `<span>${label}</span>` : ''}</button>`;
const outLink = (url, label, kind = '') => extLink(url, `${glyph('ext')}<span>${label}</span>`, `class="btn ${kind}"`);
const meter = (part, { color, mark } = {}) => `<span class="meter" style="--f:${Math.max(0, Math.min(1, part || 0))};${color ? `--c:${color};` : ''}${mark == null ? '' : `--at:${Math.min(100, mark * 100)}%`}"><i></i>${mark == null ? '' : '<u></u>'}</span>`;
/* name above its bar and the value on the right */
const ranks = rows => { const top = Math.max(...rows.map(r => Math.abs(r.value)), 1e-9); return `<div class="rks">${rows.map(r => `<div class="rk"${r.tip ? ` data-tip="${esc(r.tip)}"` : ''}>${r.icon || '<span></span>'}<div><p><span class="t2">${r.label}</span><b class="${r.tone || ''}">${r.text ?? fmt(r.value)}</b></p>${meter(Math.abs(r.value) / top, { color: r.color })}</div></div>`).join('')}</div>`; };
/* parts of a whole: [{ value, color, label, text }] */
const share = parts => `<div class="stk2">${parts.map(p => `<i style="--w:${p.value};--c:${p.color}"></i>`).join('')}</div>`;
const legend = parts => `<div class="lgd">${parts.map(p => `<span><i style="--c:${p.color}"></i>${p.label} <b>${p.text ?? fmt(p.value)}</b></span>`).join('')}</div>`;
const empty = (title, text, action = '') => `<div class="void"><b>${title}</b><p>${text}</p>${action}</div>`;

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

/* options are [key, name, { icon, end, note, group }]; `icon`, `end` and `note` are markup */
const optionFace = ([, name, { icon = '', end = '' } = {}]) => `${icon}<span class="sv">${esc(name)}</span>${end ? `<span class="end">${end}</span>` : ''}`;
const select = (id, options, value, { label, full } = {}) => {
  const option = options.find(o => o[0] === value) || options[0] || ['', ''];
  return `<button type="button" class="sel${full ? ' full' : ''}" id="${id}" role="combobox" aria-haspopup="listbox" aria-expanded="false" aria-label="${label}" data-value="${esc(option[0])}">${optionFace(option)}${glyph('down')}</button>`;
};
const chosen = id => $('#' + id).dataset.value;
let closeMenu = () => {};
/* list of options below any button; returns a function that paints other options in the open list */
function openMenu(owner, options, { value, pick, width = 0, head = '' }) {
  closeMenu(); hideTip();
  const id = owner.id || 'menu', box = document.createElement('div');
  let at = Math.max(0, options.findIndex(o => o[0] === value)), typed = '', typing = 0;
  box.className = 'menu'; box.innerHTML = `${head}<ul role="listbox" tabindex="-1"></ul>`; document.body.append(box);
  const list = $('ul', box), place = owner.getBoundingClientRect();
  const move = (i, still) => {
    at = Math.max(0, Math.min(options.length - 1, i));
    $$('[role=option]', list).forEach((li, n) => li.classList.toggle('on', n === at));
    if (!still) $(`[data-i="${at}"]`, list)?.scrollIntoView({ block: 'nearest' });
    list.setAttribute('aria-activedescendant', `${id}-o${at}`);
  };
  const fill = () => {
    list.innerHTML = options.map(([key, name, { icon = '', end = '', note = '', group } = {}], i) => `${group && group !== options[i - 1]?.[2]?.group ? `<li class="mgrp" role="presentation">${group}</li>` : ''}<li role="option" id="${id}-o${i}" data-i="${i}" aria-selected="${key === value}">${icon}<span class="mt"><span class="t2">${esc(name)}</span>${note ? `<small>${note}</small>` : ''}</span>${key === value && !end ? `<span class="end d">${tr('ui.current')}</span>` : end ? `<span class="end">${end}</span>` : ''}</li>`).join('');
  };
  const settleBox = () => {
    box.style.minWidth = `${Math.max(place.width, width)}px`;
    box.style.left = `${Math.max(8, Math.min(place.left, innerWidth - box.offsetWidth - 8))}px`;
    const below = innerHeight - place.bottom - 14, above = place.top - 14, up = below < Math.min(box.scrollHeight, 260) && above > below;
    box.style.maxHeight = `${Math.min(420, up ? above : below)}px`;
    box.style.top = up ? `${place.top - Math.min(box.offsetHeight, above) - 6}px` : `${place.bottom + 6}px`;
  };
  const outside = e => { if (!box.contains(e.target) && !owner.contains(e.target)) close(); };
  const close = back => { box.remove(); owner.setAttribute('aria-expanded', 'false'); removeEventListener('pointerdown', outside, true); closeMenu = () => {}; if (back) owner.focus(); };
  const take = i => { const option = options[i]; if (!option) return; close(true); pick(option[0], option); };
  list.onpointermove = e => { const li = e.target.closest('[role=option]'); if (li) move(+li.dataset.i, true); };
  list.onclick = e => { const li = e.target.closest('[role=option]'); if (li) take(+li.dataset.i); };
  box.onkeydown = e => {
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: options.length - 1 }[e.key];
    if (e.key === 'Escape' || e.key === 'Tab') { e.stopPropagation(); if (e.key === 'Escape') e.preventDefault(); close(true); }
    else if (to != null) { e.preventDefault(); move(to); }
    else if (e.key === 'Enter' || e.key === ' ' && !typed) { e.preventDefault(); take(at); }
    else if (e.key.length === 1) {
      e.preventDefault(); clearTimeout(typing); typed += e.key.toLowerCase(); typing = setTimeout(() => { typed = ''; }, 700);
      const hit = options.findIndex(o => o[1].toLowerCase().startsWith(typed)); if (hit >= 0) move(hit);
    }
  };
  addEventListener('pointerdown', outside, true); owner.setAttribute('aria-expanded', 'true'); closeMenu = close;
  fill(); settleBox(); move(at); list.focus();
  return fresh => { if (!box.isConnected) return; const key = options[at]?.[0]; options = fresh; fill(); settleBox(); move(options.findIndex(o => o[0] === key), true); };
}
function onSelect(id, options, pick = () => {}) {
  const owner = $('#' + id);
  const take = (key, option) => { owner.dataset.value = key; owner.innerHTML = `${optionFace(option)}${glyph('down')}`; pick(key); };
  const open = () => openMenu(owner, options, { value: owner.dataset.value, pick: take });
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
  $('[aria-checked=true],[aria-current],button:not(:disabled)', box)?.focus({ focusVisible: false });
  return box;
}

/* slider for whole numbers; `body` replaces the track, with one column per value */
const slider = (id, { min, max, value, label, body, now }) => `<div class="${body ? 'colsl' : 'rng'}" id="${id}" role="slider" tabindex="0" aria-label="${label}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${value}" style="--f:${(value - min) / (max - min || 1)};--now:${((now ?? value) - min) / (max - min || 1)}">${body || '<s></s><i></i><u></u>'}</div>`;
function onSlide(id, change) {
  const box = $('#' + id), min = +box.ariaValueMin, max = +box.ariaValueMax, columns = box.classList.contains('colsl');
  const set = value => {
    value = Math.max(min, Math.min(max, Math.round(value))); if (value === +box.ariaValueNow) return;
    box.setAttribute('aria-valuenow', value); box.style.setProperty('--f', (value - min) / (max - min || 1)); change(value);
  };
  const drag = e => { const r = box.getBoundingClientRect(), x = e.clientX - r.left; set(columns ? min + Math.floor(x / r.width * (max - min + 1)) : min + (x - 8) / (r.width - 16) * (max - min)); };
  box.onpointerdown = e => { box.setPointerCapture(e.pointerId); box.onpointermove = drag; drag(e); };
  box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; };
  box.onkeydown = e => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5, Home: min - max, End: max - min }[e.key];
    if (by) { e.preventDefault(); set(+box.ariaValueNow + by); }
  };
  return set;
}

/* text field that grows with its content; `value` is raw text */
const area = (id, { value = '', placeholder = '', label }) => `<textarea class="inp" id="${id}" rows="1" spellcheck="false" aria-label="${label}" placeholder="${placeholder}">${esc(value)}</textarea>`;
function onArea(id, change = () => {}) {
  const box = $('#' + id), grow = () => { box.style.height = 'auto'; box.style.height = `${box.scrollHeight + 2}px`; };
  grow(); box.oninput = () => { grow(); change(box.value); };
}

/* number with what it counts next to it: a price and its currency, an amount */
const amount = (id, { value = '', placeholder = '', label, end = '', data = '' }) => `<div class="amt"><input class="inp" id="${id}" inputmode="decimal" autocomplete="off" placeholder="${placeholder}" aria-label="${label}" value="${esc(value)}" ${data}>${end}</div>`;
const stepper = (key, value, label) => `<div class="stepr" data-step="${esc(key)}" role="group" aria-label="${esc(label)}"><button type="button" data-by="-1" aria-label="${tr('ui.one_less')}">${glyph('minus')}</button><input class="inp" inputmode="numeric" autocomplete="off" aria-label="${esc(label)}" value="${fmt(value)}"><button type="button" data-by="1" aria-label="${tr('ui.one_more')}">${glyph('plus')}</button></div>`;
/* calls `change(key, value)` when a stepper inside the box gets another whole number */
function onSteps(box, change) {
  const put = (owner, n) => { const field = $('input', owner), value = Math.max(0, Math.min(999999, Math.round(n))); field.value = fmt(value); field.dataset.was = value; change(owner.dataset.step, value); };
  // o que não é número volta ao valor de antes
  const now = owner => { const { value, dataset, defaultValue } = $('input', owner), n = readNumber(value); return Number.isNaN(n) ? +(dataset.was ?? readNumber(defaultValue)) : n; };
  box.addEventListener('click', e => { const b = e.target.closest('[data-by]'), owner = b?.closest('[data-step]'); if (owner) put(owner, now(owner) + +b.dataset.by); });
  box.addEventListener('change', e => { const owner = e.target.closest('[data-step]'); if (owner) put(owner, now(owner)); });
  box.addEventListener('keydown', e => { const owner = e.target.closest('input') && e.target.closest('[data-step]'), by = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (owner && by) { e.preventDefault(); put(owner, now(owner) + by); } });
}
/* line of the last days, green when it ends above where it started */
function sparkline(values) {
  if (values.length < 2) return '<svg class="spk"></svg>';
  const low = Math.min(...values), span = Math.max(...values) - low || 1, line = values.map((v, i) => [i * 92 / (values.length - 1) + 2, 22 - (v - low) / span * 20]), up = values.at(-1) >= values[0];
  return `<svg class="spk ${up ? 'ok' : 'no'}" viewBox="0 0 96 24" aria-hidden="true"><path d="${lineOf(line)}L94 24L2 24Z" fill="currentColor" opacity=".16"/><path d="${lineOf(line)}" fill="none" stroke="currentColor" stroke-width="1.500" stroke-linejoin="round"/></svg>`;
}

/* list where one row is open in the details panel */
function onPick(id, open, first) {
  const list = $('#' + id);
  const go = key => { $$('.li[data-i]', list).forEach(b => b.setAttribute('aria-pressed', b.dataset.i === String(key))); open(key); };
  list.onclick = e => { const row = e.target.closest('.li[data-i]'); if (row) go(row.dataset.i); };
  if (first != null && $('.main').clientWidth > 960) go(first);
}

const sideHead = title => `<div class="hd"><h3>${esc(title)}</h3><span class="sp"></span>${button('', { icon: 'x', kind: 'gh', name: tr('common.close'), data: 'data-close' })}</div>`;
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
/* os últimos vinte, e os que ainda não foram vistos */
function keepLog(msg) { ISLAND.log = [{ ...msg, at: new Date() }, ...ISLAND.log].filter((m, i) => i < 20 || m.unseen); paintLog(); paintUnseen(); }
function paintUnseen() {
  const n = ISLAND.log.reduce((sum, m) => sum + (m.unseen ? m.count : 0), 0), mark = $('#unseen');
  mark.hidden = !n; mark.textContent = n > 99 ? '99+' : n; $('#isl').setAttribute('aria-label', n ? tr('ui.unseen', { n }) : tr('shell.notices'));
}
function say(msg, { keep, log = true } = {}) {
  paintIsland(msg);
  if (log) keepLog(msg);
  // ampliada, a janela pode não ter largura para a frase, e a lista a mostra inteira
  const cut = log && LOOK.textSize > 100 && $('#isl').lastElementChild.offsetWidth > $('.isl').clientWidth;
  if (msg.text.length > LONG_TEXT || cut) openLog(true);
  if (!keep) ISLAND.timer = setTimeout(rest, msg.run ? BACK_MS * 3 : BACK_MS);
}
const complain = error => say({ icon: '<i class="dot" style="background:var(--no)"></i>', text: typeof error === 'string' ? error : errorText(error) });
function paintLog() {
  const live = typeof LIVE_ENGINE === 'object' ? LIVE_ENGINE : {}, known = typeof D === 'object' && D;
  const head = known ? `<div class="lh">${navIcon('character')}<span><b>${tr('common.class_level', { name: esc(D.char.asc || D.char.class), level: D.char.level })}</b><small>${tr('ui.save_info', { build: esc(D.build), ago: ago(D.modified) })}</small></span>${button(tr('common.update'), { icon: 'refresh', data: 'data-recalc' })}</div><p class="lm"><i class="dot${live.on ? '' : ' off'}"></i>${tr(live.on ? 'ui.engine_on' : 'ui.engine_off')}</p>` : '';
  $('#log').innerHTML = head + ISLAND.log.map((m, i) => `<div class="li"><span>${m.icon || ''}</span><span>${esc(m.text)}${m.unseen ? ` ${tag('', tr('ui.new'))}` : ''}</span><span class="r">${m.run ? button(m.value, { data: `data-log="${i}"` }) : m.value ? `<b class="b">${m.value}</b> ` : ''}<span class="d">${m.at.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}</span></span></div>`).join('');
}
function openLog(on) { if (on) { paintLog(); ISLAND.log.forEach(m => { m.unseen = false; }); paintUnseen(); } $('#log').classList.toggle('shut', !on); $('#isl').setAttribute('aria-expanded', on); }
/* an offer of the island works once, there or in the history */
function takeOffer(msg) { const { run } = msg; ISLAND.log = ISLAND.log.map(m => m.run === run ? { ...m, run: null, value: '', unseen: false } : m); paintUnseen(); rest(); openLog(false); run(); }
$('#log').addEventListener('click', e => { const b = e.target.closest('[data-log]'); if (b) takeOffer(ISLAND.log[+b.dataset.log]); });
$('#isl').onclick = () => { if (ISLAND.now?.run) takeOffer(ISLAND.now); else openLog($('#log').classList.contains('shut')); };
addEventListener('click', e => { if (!e.target.closest('.isl')) openLog(false); });
