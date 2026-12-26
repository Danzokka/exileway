/* state, engine and the data every screen reads */
const DATA_VERSION = 5;
const PAGES = {};
const STORE = 'exileway';
/* o que a pessoa faz no personagem de exemplo fica só na sessão da janela, longe do que é dela */
const EXAMPLE_KEY = 'exileway-example';
const IN_EXAMPLE = !!globalThis.sessionStorage?.getItem(EXAMPLE_KEY);
const shelf = () => IN_EXAMPLE ? sessionStorage : localStorage;
let D, T, A, R;
function loadState() { try { return JSON.parse(shelf().getItem(STORE)) || {}; } catch { return {}; } }
const state = Object.assign({ slim: false, stage: '', treeStage: '', lens: 'CombinedDPS', wset: 1, atlasTree: 'Generic' }, loadState());
state.atlasPlans = { ...state.atlasPlans };
state.atlasDone = state.atlasDone || [];
state.items = state.items || (state.buy?.items || []).map(text => ({ text, price: '' }));
state.budget = { min: '', max: '', coin: 'exalted', ...state.budget };
state.search = { slot: 'Boots', goal: 'balanced', max: '', coin: 'chaos', must: [], ...state.search };
state.pieceSet = { picked: [], budget: '', coin: 'divine', ...state.pieceSet };
delete state.buy;
state.stash = state.stash || {};
state.stashLog = state.stashLog || [];
state.tabs = state.tabs || [];
state.favorites = state.favorites || [];
state.convert = { n: '1', from: 'Divine Orb', to: 'Exalted Orb', ...state.convert };
state.models = { claude: 'sonnet', ...state.models };
let unsaved = false;
const save = () => {
  try { shelf().setItem(STORE, browserCopy()); unsaved = false; } catch {
    // uma vez só, porque cada tecla também guarda; são as conversas que enchem, e quem escolhe qual apagar é a pessoa
    if (!unsaved) say({ icon: glyph('warn'), text: tr('app.storage_full'), value: tr('app.see_talks'), run: async () => { await openChat(); $('#chat-log')?.click(); } });
    unsaved = true;
  }
  keepStash();
};

const ELEMENTS = () => [['Fire', tr('elements.Fire'), 'fire'], ['Cold', tr('elements.Cold'), 'cold'], ['Lightning', tr('elements.Lightning'), 'light'], ['Chaos', tr('elements.Chaos'), 'chaos']];
const DAMAGES = () => [['Physical', tr('elements.Physical'), 'phys'], ...ELEMENTS()];
const ATTR = () => [['Str', tr('app.str'), 'str', 'a_str'], ['Dex', tr('app.dex'), 'dex', 'a_dex'], ['Int', tr('app.int'), 'int', 'a_int']];
const RESIST_CAP = 75;
const color = name => `var(--${name})`;
const tip = (...parts) => parts.map(p => String(p).replace(/\|/g, '/')).join('|');
/* troca o personagem em uso; nada do anterior pode aparecer no novo */
function useCharacter(data) { const other = D?.build !== data.build; D = data; T = null; FORGET.forEach(forget => forget(other)); }
const mainGroup = () => D.groups[D.main - 1];
/* um grupo vazio do Path of Building conta na posição dos outros, mas não aparece */
const filledGroups = () => D.groups.filter(g => g.gems.length);
const labKey = () => `${D.build}|${D.modified}|${D.main}`;
const mainGem = () => mainGroup().gems[0];
const stageAt = name => D.stages.find(s => s.name === name);
const cleanName = name => String(name).replace(/\s*\(.*\)$/, '');
const INVENTORY = { Weapon1: 'Weapon 1', Offhand1: 'Weapon 2', Weapon2: 'Weapon 1 Swap', Offhand2: 'Weapon 2 Swap', Helm1: 'Helmet', BodyArmour1: 'Body Armour', Gloves1: 'Gloves', Boots1: 'Boots', Amulet1: 'Amulet', Belt1: 'Belt', Ring1: 'Ring 1', Ring2: 'Ring 2' };

/* Tauri commands in the app; in a browser, only the data already collected */
const TAURI = window.__TAURI__?.core;
const listen = (name, f) => TAURI ? window.__TAURI__.event.listen(name, f) : Promise.resolve(() => {});
const call = (name, args) => TAURI ? TAURI.invoke(name, args) : Promise.reject({ message: tr('app.open_app') });
const readJson = async file => (await fetch(file)).json();
const api = {
  data: () => TAURI ? call('character') : readJson('data.json'),
  tree: () => TAURI ? call('tree') : readJson('tree.json'),
  art: src => TAURI ? TAURI.convertFileSrc(src, 'art') : src,
  health: () => call('health'),
  calc: jobs => call('calc', { jobs }),
  priceHistory: (day, names) => call('price_history', { day, names }),
  tool: (name, args) => call('tool', { name, args }),
  icon: item => call('item_icon', { title: item.title, base: item.base, rarity: item.rarity }),
  recollect: () => call('recollect'),
  choices: () => call('choices'),
  choose: change => call('choose', { change }),
  ask: (agent, text, effort, model, session, scope) => call('ask', { agent, text, effort, model, session, scope }),
  importBuild: text => call('import_build', { text }),
  readReference: source => call('read_reference', { source }),
  saveReference: (source, into) => call('save_reference', { source, into }),
  removeReference: id => call('remove_reference', { id }),
  restoreReference: id => call('restore_reference', { id }),
  referenceChanges: (id, version) => call('reference_changes', { id, version }),
  respecPlan: (id, stage) => call('respec_plan', { id, stage }),
  historyList: () => call('history_list'),
  historyVersion: at => call('history_version', { at }),
  historyCompare: (from, to) => call('history_compare', { from, to }),
  openLink: url => call('open_link', { url }),
  buildCode: () => call('build_code'),
  sendToPob: () => call('send_to_pob'),
  openPob: () => call('open_pob'),
  readStash: bytes => call('read_stash', bytes),
  gameCheck: () => call('game_check'),
  gameAllow: allowed => call('game_allow', { allowed }),
  gameForget: () => call('game_forget'),
  gameFolder: path => call('game_folder', { path }),
  gameEvents: () => call('game_events'),
  deaths: recap => call('deaths', { recap }),
  measureDeath: () => call('measure_death'),
  ledger: change => call('ledger', { change }),
  shopRead: () => call('shop_read'),
  shopAccount: () => call('shop_account'),
  itemTags: (items, change) => call('item_tags', { items, change }),
  wishlist: change => call('wishlist', { change }),
  patchNotes: change => call('patch_notes', { change }),
  checkPatches: asked => call('check_patches', { asked }),
  craftGuides: change => call('craft_guides', { change }),
  checkCraftGuide: guide => call('check_craft_guide', { guide }),
  readCraftVideo: origin => call('read_craft_video', { origin }),
  dropCraftVideo: () => call('drop_craft_video'),
  craftHistory: change => call('craft_history', { change }),
  areaGuide: change => call('area_guide', { change }),
  areaNames: () => call('area_names'),
  stash: next => call('stash', { new: next }),
  exportLedger: text => call('export_ledger', { text }),
  gameClaim: name => call('game_claim', { name }),
  useBuild: name => call('use_build', { name }),
  useExample: name => call('use_example', { name }),
  stop: () => call('stop_answer'),
  systemNotice: (kind, text) => call('system_notice', { kind, text }),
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
async function needGuides() { R ??= await readContent('recommendations.json'); }
async function needAtlas() { A ??= await readJson('atlas.json'); await needGuides(); await needTree(); }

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
const MARKET = { data: null, error: '', at: 0, log: {} };
const EVERY_ITEM = 5000;
async function needMarket() {
  // o personagem novo pode ser de outra liga, e os preços da anterior não servem para ele
  if (MARKET.data && MARKET.data.league !== D.char.league) MARKET.data = null;
  if (MARKET.data && Date.now() - MARKET.at < 3600e3) return;
  try { MARKET.data = await api.tool('market_prices', { limit: EVERY_ITEM }); MARKET.byName = new Map(MARKET.data.items.map(q => [q.name, q])); MARKET.at = Date.now(); MARKET.error = ''; keepPrices(); checkTargets(); }
  catch (e) { MARKET.error = errorText(e); }
}
const POE_ART = 'https://assets.poe.ninja/poe2/items/stackablecurrency/';
const COIN_ART = { chaos: 'currencyrerollrare', exalted: 'currencyaddmodtorare', divine: 'currencymodvalues', regal: 'currencyupgrademagictorare', annul: 'annullorb' };
const coinPic = id => `<img class="cn" src="${POE_ART}${COIN_ART[id]}.webp" alt="">`;
const quotePic = q => q?.icon ? `<img src="${esc(q.icon)}" alt="" loading="lazy">` : `<span class="big">${glyph('m_rar')}</span>`;
/* in divine from one up, otherwise in exalted */
function priceParts(divine, exalted) { const big = divine >= 1, value = big ? divine : divine * exalted; return [value < 1 ? exact(value) : fmt(value, value < 10 ? 1 : 0), big ? 'divine' : 'exalted']; }
function priceHtml(divine, exalted = MARKET.data?.exalted || 0) { const [value, unit] = priceParts(divine, exalted); return `<span class="prc">${value}${coinPic(unit)}</span>`; }

/* items the person copied, measured in the slot where they help most */
/* cada item medido leva o próprio texto e um número só dele, porque a lista pode mudar enquanto a tela ainda mostra a anterior */
const RATED = { items: [], error: '' }, ITEM_IDS = new Map();
const itemId = text => ITEM_IDS.get(text) ?? ITEM_IDS.set(text, ITEM_IDS.size).size - 1;
const ratedItem = id => RATED.items.find(i => i.id === +id);
const listedItem = item => state.items.find(i => i.text === item?.text);
FORGET.push(() => { RATED.items = []; RATED.key = ''; });
const FOUND_ART = {};
/* icons of items that are not on the character arrive later */
async function findArt(items = RATED.items) {
  const lacking = items.filter(i => !i.error && !artOf('items', i.title) && !(i.title in FOUND_ART));
  lacking.forEach(i => { FOUND_ART[i.title] = null; });
  const got = await Promise.all(lacking.map(async i => { try { return FOUND_ART[i.title] = await api.icon(i); } catch { return null; } }));
  if (got.some(Boolean) && ['compare', 'upgrades', 'lab'].includes(ROUTE.id)) route(); else if (got.some(Boolean)) paintWishes();
}
const splitItems = text => text.split(/\n(?=Item Class:)|\n---\n/).map(t => t.trim()).filter(Boolean);
const MAX_ITEMS = 60;
const ratedKey = () => JSON.stringify([labKey(), state.items.map(i => i.text)]);
async function rateItems() {
  if (!state.items.length) { RATED.items = []; RATED.key = ''; return; }
  if (RATED.key === ratedKey()) return;
  RATED.error = ''; const key = ratedKey(), sent = state.items.map(i => i.text);
  try {
    const { items } = await api.tool('rate_items', { items: sent, goal: 'balanced', detail: true });
    // a lista ou o personagem mudou no meio: a resposta já não serve
    if (key !== ratedKey()) return rateItems();
    RATED.items = items.map(({ index, ...i }) => ({ ...i, id: itemId(sent[index]), text: sent[index], price: state.items[index].price }));
    RATED.key = key;
    findArt();
  } catch (e) { if (key !== ratedKey()) return rateItems(); RATED.error = errorText(e); }
}
/* returns the result of the last item added */
async function addItems(text) {
  const fresh = splitItems(text), known = new Set(state.items.map(i => i.text));
  if (!fresh.length) return { item: null, good: 0, bad: 0 };
  state.items = [...state.items, ...fresh.filter(t => !known.has(t)).map(t => ({ text: t, price: '' }))].slice(-MAX_ITEMS); save();
  await rateItems();
  const mine = RATED.items.filter(i => fresh.includes(i.text)), right = mine.filter(i => !i.error), kept = right.at(-1)?.text, counts = { good: right.length, bad: mine.length - right.length };
  const unknown = new Set(RATED.items.filter(i => i.error).map(i => i.text));
  if (unknown.size) { state.items = state.items.filter(i => !unknown.has(i.text)); save(); await rateItems(); }
  ITEM_TAGS.filter.compare = ''; await needItemTags();
  return { ...counts, item: kept ? RATED.items.find(i => i.text === kept) : mine.at(-1) || null };
}
/* what leaves the list can come back, together with what arrived meanwhile */
async function dropItems(out, text) {
  const was = state.items, gone = was.filter(out); if (!gone.length) return;
  const keep = async items => { state.items = items; save(); await rateItems(); if (['compare', 'upgrades'].includes(ROUTE.id)) await route(); };
  await keep(was.filter(i => !gone.includes(i)));
  say({ icon: glyph('trash'), text, value: tr('common.undo'), run: () => { const back = gone.filter(i => !listedItem(i)); return keep([...was.filter(i => back.includes(i) || state.items.includes(i)), ...state.items.filter(i => !was.includes(i))]); } });
}
const dropItem = item => dropItems(i => i.text === item.text, tr('app.left_list', { name: item.title || tr('app.item') }));
/* número digitado no idioma `from`: 0 quando está vazio, NaN quando não é um número. Milhar não começa com zero: 0.125 e 0,125 são o mesmo número nos dois idiomas */
function readNumber(text, from = language) {
  const t = String(text ?? '').trim();
  if (!t) return 0;
  if ((from === 'pt' ? /^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/ : /^[1-9]\d{0,2}(,\d{3})+(\.\d+)?$/).test(t)) return +t.replace(from === 'pt' ? /\./g : /,/g, '').replace(',', '.');
  return /^\d+([.,]\d+)?$/.test(t) ? +t.replace(',', '.') : NaN;
}
/* "1.500" digitado em português seria 1,5 em inglês: o que está guardado como texto muda junto com o idioma */
function respellNumbers() {
  // o que é de antes de haver dois idiomas foi digitado em português
  const was = state.typedIn || 'pt'; if (was === language) return;
  const fields = [...state.items.map(i => [i, ['price']]), [state.budget, ['min', 'max']], [state.search, ['max']], [state.pieceSet, ['budget']], [state.convert, ['n']], [state.fight || {}, ['life', 'took', 'rate']], [state.death?.hit || {}, DAMAGES().map(([k]) => k)]];
  fields.forEach(([owner, keys]) => keys.forEach(key => { const n = readNumber(owner[key], was); if (n) owner[key] = plainNumber(n); }));
  state.typedIn = language; save();
}
const markNumber = box => { const bad = Number.isNaN(readNumber(box.value)); box.setAttribute('aria-invalid', bad); return !bad; };
const priceOf = item => readNumber(item.price) || 0;
const gainOf = item => pct(item.now.CombinedDPS + item.delta.CombinedDPS, item.now.CombinedDPS);
function announce(item) {
  if (!item) return;
  if (item.error) return complain(item.error);
  const gain = gainOf(item), { mark, like } = itemFound(item);
  if (like && !mark) return say({ icon: itemPic(item.title, item.base), text: tr('app.looks_tagged', { name: item.title }), value: tr('common.see'), run: () => go('compare') });
  say({ icon: itemPic(item.title, item.base), text: tr('app.measured', { name: item.title }), value: Math.abs(gain) < .05 ? tr('app.same_dps') : `<span class="${gain > 0 ? 'ok' : 'no'}">${tr('common.of_dps', { amount: `${sgn(gain, 1)}%` })}</span>` });
}

/* what an action changes, as pictures: the piece alone or what leaves and what enters */
const ACTION_ICONS = { quest_rewards: () => glyph('quest'), cap_resists: () => glyph('m_all'), note: () => glyph('k_node'), swap_support: a => swapPic(a.from, a.to), raise_gem: a => gemPic(a.gem), disable_skill: a => gemPic(a.gem) };
const swapPic = (from, to) => `<span class="duo">${gemPic(from)}${gemPic(to)}</span>`;
const actionIcon = a => { const icon = ACTION_ICONS[a.kind](a); return icon.startsWith('<svg') ? `<span class="big quest">${icon}</span>` : icon; };
const lackTags = missing => ATTR().filter(([k]) => missing?.[k] > 0).map(([k, , , icon]) => tag(icon, tr('app.lacks', { amount: missing[k], attribute: ATTRIBUTE_NAMES()[k] }), 'wa')).join('');
/* requirements the character does not meet in a measured scenario */
const reqTags = now => ATTR().filter(([k]) => now?.[k] < now?.[`Req${k}`]).map(([k, , , icon]) => tag(icon, tr('app.lacks', { amount: now[`Req${k}`] - now[k], attribute: ATTRIBUTE_NAMES()[k] }), 'wa')).join('');
/* a setting to check in Path of Building, not something to do in the game */
const isCheck = a => a.kind === 'quest_rewards';
/* what is out of place on the character, worst first */
function alerts(now = D.base) {
  const low = ELEMENTS().filter(([k]) => now[`${k}Resist`] < RESIST_CAP), name = ([k, l]) => `${l.toLowerCase()} ${fmt(now[`${k}Resist`])}%`;
  return [low.length && { icon: 'm_all', short: tr('common.resists'), by: low.reduce((n, [k]) => n + RESIST_CAP - now[`${k}Resist`], 0), text: tr('app.below_cap', { cap: RESIST_CAP, list: low.map(name).join(', ') }) },
    now.SpiritUnreserved < 0 && { icon: 'k_spirit', short: 'Spirit', by: -now.SpiritUnreserved, text: tr('app.needs', { name: 'Spirit', amount: -now.SpiritUnreserved }) },
    ...ATTR().filter(([k]) => now[k] < now[`Req${k}`]).map(([k, l, , icon]) => ({ icon, short: l, by: now[`Req${k}`] - now[k], text: tr('app.needs', { name: l, amount: now[`Req${k}`] - now[k] }) }))].filter(Boolean);
}
const pathStep = i => { const at = D.path.findIndex(p => p.action === i); return at < 0 ? null : { now: D.path[at], before: at ? D.path[at - 1] : D.base }; };
