/* state, engine and the data every screen reads */
const DATA_VERSION = 4;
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
state.stash = state.stash || {};
state.stashLog = state.stashLog || [];
state.tabs = state.tabs || [];
state.models = { claude: 'sonnet', ...state.models };
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {} };

const ELEMENTS = [['Fire', 'Fogo', 'fire'], ['Cold', 'Frio', 'cold'], ['Lightning', 'Raio', 'light'], ['Chaos', 'Caos', 'chaos']];
const DAMAGES = [['Physical', 'Físico', 'phys'], ...ELEMENTS];
const ATTR = [['Str', 'Força', 'str', 'a_str'], ['Dex', 'Destreza', 'dex', 'a_dex'], ['Int', 'Inteligência', 'int', 'a_int']];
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
  ask: (agent, text, effort, model, session) => call('ask', { agent, text, effort, model, session }),
  importBuild: text => call('import_build', { text }),
  buildCode: () => call('build_code'),
  sendToPob: () => call('send_to_pob'),
  openPob: () => call('open_pob'),
  readStash: bytes => call('read_stash', bytes),
  gameCheck: () => call('game_check'),
  gameAllow: allowed => call('game_allow', { allowed }),
  gameForget: () => call('game_forget'),
  gameFolder: path => call('game_folder', { path }),
  gameClaim: name => call('game_claim', { name }),
  useBuild: name => call('use_build', { name }),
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

/* prices of the exchange, read again after an hour */
const MARKET = { data: null, error: '', at: 0 };
const EVERY_ITEM = 5000;
async function needMarket() {
  if (MARKET.data && Date.now() - MARKET.at < 3600e3) return;
  try { MARKET.data = await api.tool('market_prices', { limit: EVERY_ITEM }); MARKET.byName = new Map(MARKET.data.items.map(q => [q.name, q])); MARKET.at = Date.now(); MARKET.error = ''; }
  catch (e) { MARKET.error = errorText(e); }
}
const POE_ART = 'https://assets.poe.ninja/poe2/items/stackablecurrency/';
const COIN_ART = { chaos: 'currencyrerollrare', exalted: 'currencyaddmodtorare', divine: 'currencymodvalues', regal: 'currencyupgrademagictorare', annul: 'annullorb' };
const coinPic = id => `<img class="cn" src="${POE_ART}${COIN_ART[id]}.webp" alt="">`;
const quotePic = q => q?.icon ? `<img src="${esc(q.icon)}" alt="" loading="lazy">` : `<span class="big">${glyph('m_rar')}</span>`;
/* in divine from one up, otherwise in exalted */
function priceParts(divine, exalted) { const big = divine >= 1, value = big ? divine : divine * exalted; return [fmt(value, value < 10 ? 1 : 0), big ? 'divine' : 'exalted']; }
function priceHtml(divine, exalted = MARKET.data?.exalted || 0) { const [value, unit] = priceParts(divine, exalted); return `<span class="prc">${value}${coinPic(unit)}</span>`; }

/* items the person copied, measured in the slot where they help most */
const RATED = { items: [], error: '' };
const FOUND_ART = {};
/* icons of items that are not on the character arrive later */
async function findArt() {
  const lacking = RATED.items.filter(i => !i.error && !artOf('items', i.title) && !(i.title in FOUND_ART));
  lacking.forEach(i => { FOUND_ART[i.title] = null; });
  const got = await Promise.all(lacking.map(async i => { try { return FOUND_ART[i.title] = await api.icon(i); } catch { return null; } }));
  if (got.some(Boolean) && ['compare', 'upgrades', 'lab'].includes(ROUTE.id)) route();
}
const splitItems = text => text.split(/\n(?=Item Class:)|\n---\n/).map(t => t.trim()).filter(Boolean);
const MAX_ITEMS = 60;
const ratedKey = () => JSON.stringify([D.build, D.modified, state.items.map(i => i.text)]);
async function rateItems() {
  if (!state.items.length) { RATED.items = []; RATED.key = ''; return; }
  if (RATED.key === ratedKey()) return;
  RATED.error = ''; const key = ratedKey();
  try {
    const { items } = await api.tool('rate_items', { items: state.items.map(i => i.text), goal: 'balanced', detail: true });
    RATED.items = items.map(i => ({ ...i, price: state.items[i.index]?.price || '' }));
    RATED.key = key;
    findArt();
  } catch (e) { RATED.error = errorText(e); }
}
/* returns the result of the last item added */
async function addItems(text) {
  const fresh = splitItems(text), known = new Set(state.items.map(i => i.text));
  if (!fresh.length) return { item: null, good: 0, bad: 0 };
  state.items = [...state.items, ...fresh.filter(t => !known.has(t)).map(t => ({ text: t, price: '' }))].slice(-MAX_ITEMS); save();
  await rateItems();
  const mine = RATED.items.filter(i => fresh.includes(state.items[i.index]?.text)), right = mine.filter(i => !i.error), kept = state.items[right.at(-1)?.index]?.text, counts = { good: right.length, bad: mine.length - right.length };
  const unknown = new Set(RATED.items.filter(i => i.error).map(i => i.index));
  if (unknown.size) { state.items = state.items.filter((_, i) => !unknown.has(i)); save(); await rateItems(); }
  return { ...counts, item: kept ? RATED.items.find(i => state.items[i.index]?.text === kept) : mine.at(-1) || null };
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

/* what an action changes, as pictures: the piece alone or what leaves and what enters */
const ACTION_ICONS = { quest_rewards: () => glyph('quest'), cap_resists: () => glyph('m_all'), note: () => glyph('k_node'), swap_support: a => swapPic(a.from, a.to), raise_gem: a => gemPic(a.gem), disable_skill: a => gemPic(a.gem) };
const swapPic = (from, to) => `<span class="duo">${gemPic(from)}${gemPic(to)}</span>`;
const actionIcon = a => { const icon = ACTION_ICONS[a.kind](a); return icon.startsWith('<svg') ? `<span class="big quest">${icon}</span>` : icon; };
const lackTags = missing => ATTR.filter(([k]) => missing?.[k] > 0).map(([k, l, , icon]) => tag(icon, `falta ${fmt(missing[k])} de ${l.toLowerCase()}`, 'wa')).join('');
/* requirements the character does not meet in a measured scenario */
const reqTags = now => ATTR.filter(([k]) => now?.[k] < now?.[`Req${k}`]).map(([k, l, , icon]) => tag(icon, `falta ${fmt(now[`Req${k}`] - now[k])} de ${l.toLowerCase()}`, 'wa')).join('');
/* a setting to check in Path of Building, not something to do in the game */
const isCheck = a => a.kind === 'quest_rewards';
/* what is out of place on the character, worst first */
function alerts(now = D.base) {
  const low = ELEMENTS.filter(([k]) => now[`${k}Resist`] < RESIST_CAP), name = ([k, l]) => `${l.toLowerCase()} ${fmt(now[`${k}Resist`])}%`;
  return [low.length && { icon: 'm_all', short: 'Resistências', by: low.reduce((n, [k]) => n + RESIST_CAP - now[`${k}Resist`], 0), text: `Abaixo de ${RESIST_CAP}%: ${low.map(name).join(', ')}` },
    now.SpiritUnreserved < 0 && { icon: 'k_spirit', short: 'Spirit', by: -now.SpiritUnreserved, text: `Spirit: faltam ${fmt(-now.SpiritUnreserved)}` },
    ...ATTR.filter(([k]) => now[k] < now[`Req${k}`]).map(([k, l, , icon]) => ({ icon, short: l, by: now[`Req${k}`] - now[k], text: `${l}: faltam ${fmt(now[`Req${k}`] - now[k])}` }))].filter(Boolean);
}
const pathStep = i => { const at = D.path.findIndex(p => p.action === i); return at < 0 ? null : { now: D.path[at], before: at ? D.path[at - 1] : D.base }; };
