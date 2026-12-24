/* state, engine and the data every screen reads */
const DATA_VERSION = 3;
const PAGES = {};
const STORE = 'exileway';
let D, T, A;
function loadState() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } }
const state = Object.assign({ slim: false, stage: '', treeStage: '', lens: 'CombinedDPS', wset: 1, atlasTree: 'Generic' }, loadState());
state.atlasPlans = { ...state.atlasPlans };
state.atlasDone = state.atlasDone || [];
state.items = state.items || (state.buy?.items || []).map(text => ({ text, price: '' }));
state.search = { slot: 'Boots', goal: 'balanced', max: '', coin: 'chaos', ...state.search };
delete state.buy;
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {} };

const ELEMENTS = [['Fire', 'Fogo', 'fire'], ['Cold', 'Frio', 'cold'], ['Lightning', 'Raio', 'light'], ['Chaos', 'Caos', 'chaos']];
const DAMAGES = [['Physical', 'Físico', 'phys'], ...ELEMENTS];
const ATTR = [['Str', 'Força', 'str'], ['Dex', 'Destreza', 'dex'], ['Int', 'Inteligência', 'int']];
const RESIST_CAP = 75;
const color = name => `var(--${name})`;
const tip = (...parts) => parts.map(p => String(p).replace(/\|/g, '/')).join('|');
const mainGroup = () => D.groups[D.main - 1];
const mainGem = () => mainGroup().gems[0];
const stageAt = name => D.stages.find(s => s.name === name);
const cleanName = name => String(name).replace(/\s*\(.*\)$/, '');
const INVENTORY = { Weapon1: 'Weapon 1', Offhand1: 'Weapon 2', Weapon2: 'Weapon 1 Swap', Offhand2: 'Weapon 2 Swap', Helm1: 'Helmet', BodyArmour1: 'Body Armour', Gloves1: 'Gloves', Boots1: 'Boots', Amulet1: 'Amulet', Belt1: 'Belt', Ring1: 'Ring 1', Ring2: 'Ring 2' };

/* Tauri commands in the app; in a browser, only the data already collected */
const TAURI = window.__TAURI__?.core;
const listen = (name, f) => TAURI ? window.__TAURI__.event.listen(name, f) : Promise.resolve(() => {});
const call = (name, args) => TAURI ? TAURI.invoke(name, args) : Promise.reject({ message: 'Abra pelo aplicativo.' });
const readJson = async file => (await fetch(file)).json();
const api = {
  data: () => TAURI ? call('character') : readJson('data.json'),
  tree: () => TAURI ? call('tree') : readJson('tree.json'),
  art: src => TAURI ? TAURI.convertFileSrc(src, 'art') : src,
  health: () => call('health'),
  calc: jobs => call('calc', { jobs }),
  tool: (name, args) => call('tool', { name, args }),
  icon: item => call('item_icon', { title: item.title, base: item.base, rarity: item.rarity }),
  recollect: () => call('recollect'),
  choices: () => call('choices'),
  choose: settings => call('choose', { settings }),
  ask: (agent, text, effort, session) => call('ask', { agent, text, effort, session }),
  stop: () => call('stop_answer'),
  updateCheck: () => call('update_check'),
  updateInstall: () => call('update_install')
};
if (TAURI) document.addEventListener('click', e => {
  const link = e.target.closest('a[target="_blank"]'); if (!link) return;
  e.preventDefault();
  const url = httpsUrl(link.href);
  if (url) call('open_link', { url }).catch(complain);
});

/* agents, builds and settings, read again whenever they change */
let CHOICES = null;
async function needChoices() { if (TAURI) CHOICES = await api.choices(); }
async function needTree() { T ??= await api.tree(); }
async function needAtlas() { A ??= await readJson('atlas.json'); await needTree(); }

/* a scenario made of the changes the actions carry, plus what the person typed */
const gemLine = (gem, name = gem.name, level = gem.level) => `${name} ${level}/${gem.quality}  1`;
function scenarioJob(changes, name = 'scenario') {
  const job = { name, config: {}, disable: [], nodes: [], items: {} }, mods = [];
  let gems = mainGroup().gems, pasted = false;
  for (const c of changes) {
    Object.assign(job.config, c.config); Object.assign(job.items, c.items);
    job.disable.push(...c.disable || []); job.nodes.push(...c.nodes || []);
    if (c.mods) mods.push(c.mods);
    if (c.swap) { pasted = true; gems = gems.map((g, i) => i && g.name === c.swap[0] ? { ...g, name: c.swap[1], level: 1, quality: 0 } : g); }
    if (c.gemLevel) { pasted = true; gems = gems.map((g, i) => i ? g : { ...g, level: c.gemLevel }); }
    if (c.level) job.level = c.level;
  }
  if (mods.length) job.mods = mods.join('\n');
  if (pasted) job.skill = gems.map(g => gemLine(g)).join('\n');
  return job;
}

/* items the person copied, measured in the slot where they help most */
const RATED = { items: [], error: '' };
const FOUND_ART = {};
/* icons of items that are not on the character arrive later */
async function findArt() {
  const lacking = RATED.items.filter(i => !i.error && !artOf('items', i.title) && !(i.title in FOUND_ART));
  lacking.forEach(i => { FOUND_ART[i.title] = null; });
  const got = await Promise.all(lacking.map(async i => { try { return FOUND_ART[i.title] = await api.icon(i); } catch { return null; } }));
  if (got.some(Boolean) && ['compare', 'upgrades'].includes(ROUTE.id)) route();
}
const splitItems = text => text.split(/\n(?=Item Class:)|\n---\n/).map(t => t.trim()).filter(Boolean);
const MAX_ITEMS = 60;
async function rateItems() {
  if (!state.items.length) { RATED.items = []; return; }
  RATED.error = '';
  try {
    const { items } = await api.tool('rate_items', { items: state.items.map(i => i.text), goal: 'balanced', detail: true });
    RATED.items = items.map(i => ({ ...i, price: state.items[i.index]?.price || '' }));
    findArt();
  } catch (e) { RATED.error = errorText(e); }
}
/* returns the result of the last item added */
async function addItems(text) {
  const fresh = splitItems(text), known = new Set(state.items.map(i => i.text));
  if (!fresh.length) return null;
  state.items = [...state.items, ...fresh.filter(t => !known.has(t)).map(t => ({ text: t, price: '' }))].slice(-MAX_ITEMS); save();
  await rateItems();
  const last = state.items.findIndex(i => i.text === fresh.at(-1)), result = RATED.items.find(i => i.index === last) || null;
  const unknown = new Set(RATED.items.filter(i => i.error).map(i => i.index));
  if (unknown.size) { state.items = state.items.filter((_, i) => !unknown.has(i)); save(); await rateItems(); }
  return result;
}
/* what leaves the list can come back, together with what arrived meanwhile */
async function dropItems(gone, text) {
  const was = state.items, keep = async items => { state.items = items; save(); await rateItems(); if (['compare', 'upgrades'].includes(ROUTE.id)) route(); };
  await keep(was.filter((item, i) => !gone(i)));
  say({ icon: glyph('trash'), text, value: 'Desfazer', run: () => keep([...was, ...state.items.filter(i => !was.includes(i))]) });
}
const dropItem = index => dropItems(i => i === index, `${RATED.items.find(i => i.index === index)?.title || 'Item'} saiu da lista`);
/* number typed in Portuguese: 0 when empty, NaN when it is not a number */
function readNumber(text) {
  const t = String(text ?? '').trim();
  if (!t) return 0;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return +t.replace(/\./g, '').replace(',', '.');
  return /^\d+([.,]\d+)?$/.test(t) ? +t.replace(',', '.') : NaN;
}
const markNumber = box => { const bad = Number.isNaN(readNumber(box.value)); box.setAttribute('aria-invalid', bad); return !bad; };
const priceOf = item => readNumber(item.price) || 0;
const gainOf = item => pct(item.now.CombinedDPS + item.delta.CombinedDPS, item.now.CombinedDPS);
function announce(item) {
  if (!item) return;
  if (item.error) return complain(item.error);
  const gain = gainOf(item);
  say({ icon: itemPic(item.title, item.base), text: `${item.title} medido`, value: Math.abs(gain) < .05 ? 'mesmo DPS' : `<span class="${gain > 0 ? 'ok' : 'no'}">${sgn(gain, 1)}% de DPS</span>` });
}

/* icon of an action in the lists */
const ACTION_ICONS = { quest_rewards: () => glyph('k_spirit'), cap_resists: () => glyph('m_all'), note: () => glyph('k_node'), swap_support: a => gemPic(a.to), raise_gem: a => gemPic(a.gem), disable_skill: a => gemPic(a.gem) };
const actionIcon = a => { const icon = ACTION_ICONS[a.kind](a); return icon.startsWith('<img') || icon.startsWith('<span') ? icon : `<span class="big">${icon}</span>`; };
const pathStep = i => { const at = D.path.findIndex(p => p.action === i); return at < 0 ? null : { now: D.path[at], before: at ? D.path[at - 1] : D.base }; };
