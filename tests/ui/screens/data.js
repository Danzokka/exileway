/* respostas inventadas do lado Rust: roda no navegador, antes dos scripts da interface, e nada aqui é de alguém */
module.exports = ({ empty, look }) => {
  const NOW = Date.now(), HOUR = 36e5, DAY = 24 * HOUR, LEAGUE = 'Liga de Teste', BUILD = 'Build de teste';
  const range = n => Array.from({ length: n }, (_, i) => i), iso = ms => new Date(ms).toISOString();
  const missing = name => { throw { message: `sem resposta inventada: ${name}` }; };

  /* personagem */
  const gem = (name, color = 'Dex', level = 1, more = {}) => ({ name, level, quality: 0, color, tags: 'Attack', support: level === 1, tier: 1, id: name, kind: 'attack', lineage: false, ...more });
  const supports = ['Suporte Um', 'Suporte Dois', 'Suporte Três', 'Suporte Quatro', 'Suporte Cinco'];
  const stats = { Life: 2900, EnergyShield: 600, TotalEHP: 8200, CombinedDPS: 13000, SpiritUnreserved: 20, FireResist: 75, ColdResist: 54, LightningResist: 21, ChaosResist: 0, Str: 120, Dex: 180, Int: 60, ReqStr: 90, ReqDex: 163, ReqInt: 103 };
  const hits = { PhysicalMaximumHitTaken: 2900, FireMaximumHitTaken: 10400, ColdMaximumHitTaken: 5900, LightningMaximumHitTaken: 3500, ChaosMaximumHitTaken: 2500 };
  const base = { ...stats, ...hits, Spirit: 130, Armour: 900, Evasion: 8700, Mana: 480, ManaCost: 40, AverageDamage: 5400, Speed: 2.4, CritChance: 14, CritMultiplier: 3.7, damage: { Physical: 1200, Cold: 900, Lightning: 3300 }, measure: 'hit' };
  const MODS = ['+90 to maximum Life', '+35% to Fire Resistance', '+28% to Cold Resistance', '12% increased Attack Speed', 'Adds 6 to 180 Lightning Damage', '+22 to Dexterity'];
  const detail = { corrupted: false, implicits: [], level: 75, quality: 20, runes: [], sockets: 0, mods: MODS.map((line, i) => ({ line, affix: i < 3 ? 'Prefix' : 'Suffix', name: 'Teste', of: 8, tier: 1 + i % 4, ranges: [[1, 200]] })) };
  const itemText = (name, kind) => `Item Class: ${kind}\nRarity: Rare\n${name}\n${kind} de teste\n--------\nItem Level: 80\n--------\n${MODS.join('\n')}`;
  const piece = (slot, i) => ({ rarity: i % 4 ? 'Rare' : 'Unique', name: `Peça ${slot}`, base: `Base ${slot}`, ilvl: '75', req: '60', quality: '20', implicits: [], mods: MODS, defence: {}, text: itemText(`Peça ${slot}`, slot), drop: { CombinedDPS: -400 * i, Life: 0, EnergyShield: 0, TotalEHP: -150 * i }, detail, trade: '' });
  const SLOTS = ['Weapon 1', 'Weapon 2', 'Helmet', 'Body Armour', 'Gloves', 'Boots', 'Amulet', 'Ring 1', 'Ring 2', 'Belt', 'Flask 1', 'Flask 2', 'Charm 1'];
  const text = (title, why) => ({ title: title && 'Test note', why: 'Only in some cases.', effects: [{ label: 'DPS', text: '+12%' }], pt: { title, why, effects: [['DPS', '+12%']] }, source: 'https://example.com/fonte', patch: '1.0', unchecked: false });
  const step = (more, action) => ({ ...stats, ColdResist: 75, LightningResist: 75, TotalEHP: 10900, ...more, action });
  const attribute = (Str, Dex, Int) => ({ Str, Dex, Int });
  const stages = [['Etapa inicial', 60, 9000], ['Etapa do meio', 90, 12000], ['Etapa final', 120, 21000]].map(([name, points, dps]) => ({ name, dps, life: 2700, es: 0, points, runes: [],
    skills: [['Skill Principal', supports.slice(0, 3)], ['Skill Dois', ['Suporte Seis']], ['Aura Um', []], ['Marca de Teste', []]].map(([skill, list]) => ({ name: skill, level: null, supports: list })),
    slots: ['Weapon1', 'Helm1', 'BodyArmour1', 'Gloves1', 'Boots1', 'Amulet1', 'Belt1', 'Ring1', 'Ring2', 'Weapon2', 'Flask1', 'Charm1'].map(id => ({ inventory_id: id, slot_x: 0, additional_text: `Base do guia ${id}\n${MODS.slice(0, 3).join('\n')}` })) }));
  const plan = { id: 'guia-1', title: 'Guia inventado', author: 'Autora de Teste', link: 'https://example.com/guia', ascendancy: 'Ranger1', modified: NOW - 9 * DAY };
  const character = async () => {
    const ids = Object.keys((await tree()).nodes).map(Number);
    return {
      version: 5, build: BUILD, modified: NOW - 2 * DAY, main: 2, mainSaved: 2, base, plan: empty ? null : plan, stages: empty ? [] : stages, char: { class: 'Ranger', asc: 'Deadeye', level: 88, league: LEAGUE },
      tree: { mine: ids.slice(0, 118), plans: Object.fromEntries(stages.map((s, i) => [s.name, ids.slice(10, 100 + i * 30)])) },
      groups: [['Skill Principal', 13000, null, supports], ['Skill Dois', 3800, 0, supports.slice(0, 3)], ['Aura Um', 0, 60, ['Suporte Seis']], ['Aura Dois', 0, 50, []], ['Marca de Teste', 0, 0, ['Suporte Sete']], ['Golpe da Arma', 300, 0, []]]
        .map(([name, dps, spirit, list], i) => ({ dps, spirit, measure: 'hit', slot: i === 5 ? 'Weapon 1' : null, gems: [gem(name, 'Dex', 19, { quality: 20 }), ...list.map((s, n) => gem(s, ['Str', 'Dex', 'Int'][n % 3]))] }))
        // um grupo vazio vem antes, como o Path of Building salva
        .toSpliced(0, 0, { dps: null, spirit: null, measure: null, slot: null, gems: [] }),
      gear: empty ? {} : Object.fromEntries(SLOTS.map((slot, i) => [slot, piece(slot, i)])),
      mods: [...MODS, '30% increased Physical Damage', '15% increased Critical Hit Chance'].map((mod, i) => ({ mod, dps: 13000 + i * 160 })),
      levels: range(9).map(i => ({ level: 60 + i * 5, CombinedDPS: 13000, Life: 2500 + i * 60, Mana: 400, EnergyShield: 600, TotalEHP: 7200 + i * 200 })), gemLevels: range(10).map(i => ({ level: 12 + i, dps: 9000 + i * 570 })),
      supports: range(20).map(i => ({ ...gem(`Suporte Extra ${i + 1}`, ['Str', 'Dex', 'Int'][i % 3]), dps: 19000 - i * 300 })), without: supports.map((name, i) => ({ name, dps: 11500 + i * 300 })),
      swaps: range(5).map(i => ({ from: supports[4], to: `Suporte Extra ${i + 1}`, dps: 18000 - i * 900 })), caveats: { 'Suporte Extra 2': text('', 'Só depois de andar uma distância.'), 'Suporte Extra 5': text('', 'Precisa de Combo.') }, notes: empty ? [] : [text('Anotação de teste', 'O dano sobe perto do alvo.')],
      maxhit: { 88: { ...hits, Life: 2900, TotalEHP: 8200 } }, art: { gems: {}, items: {} },
      actions: empty ? [] : [
        { kind: 'cap_resists', pieces: [{ slot: 'Ring 2', name: 'Peça Ring 2' }, { slot: 'Belt', name: 'Peça Belt' }], cost: { kind: 'trade' }, apply: { mods: '+54% to Lightning Resistance' }, effects: [{ stat: 'TotalEHP', from: 8200, to: 10900 }], links: [] },
        { kind: 'swap_support', from: supports[4], to: 'Suporte Extra 1', tried: 5, worth: 0, missing: { Int: 43 }, cost: { kind: 'gems', amount: 1 }, effects: [{ stat: 'CombinedDPS', from: 13000, to: 18000 }], apply: { swap: [supports[4], 'Suporte Extra 1'] } },
        { kind: 'raise_gem', gem: 'Skill Principal', from: 19, to: 20, characterLevel: 88, cost: { kind: 'gems', amount: 1 }, effects: [{ stat: 'CombinedDPS', from: 18000, to: 19100 }], apply: { gemLevel: 20 } }],
      path: empty ? [] : [step({}, 0), step({ CombinedDPS: 18000 }, 1), step({ CombinedDPS: 19100 }, 2)],
      attributes: { current: attribute(120, 180, 60), required: attribute(90, 163, 103), sources: [['tree_and_class', 100, 130, 30], ['Peça Amulet', 20, 30, 30], ['Peça Boots', 0, 20, 0]].map(([source, ...n]) => ({ source, ...attribute(...n) })),
        needs: [...supports, 'Skill Principal'].map((what, i) => ({ what, kind: 'gem', level: 19, ...attribute(10 * i, 147 - i, 0) })), stages: stages.map(s => ({ name: s.name, max: attribute(41, 200, 120), driver: { Str: 'Base', Dex: 'Skill Principal', Int: 'Aura Um' }, needs: [] })), mainGem: range(21).map(i => ({ level: i + 1, char: i * 4, ...attribute(0, i * 8, 0) })) }
    };
  };
  let nodes; const tree = () => nodes ??= fetch('tree.json').then(r => r.json());

  /* dinheiro */
  const quote = (name, divine, kind = 'Currency', i = 0) => ({ name, divine, volume: 900 / (i + 1), trend: [1, 3, -2, 4, 6, i % 2 ? -9 : 12], kind, icon: null });
  const market = { league: LEAGUE, at: Math.floor(NOW / 1000), exalted: 300, chaos: 25, items: [quote('Divine Orb', 1), quote('Exalted Orb', .0033), quote('Chaos Orb', .04), ...range(40).map(i => quote(`Moeda ${i + 1}`, 3 / (i + 1), ['Currency', 'Runes', 'Essences'][i % 3], i))] };
  const piles = Object.fromEntries(range(empty ? 0 : 9).map(i => [`Moeda ${i + 1}`, 40 - i * 4]));
  const stash = { at: NOW - HOUR, piles, tabs: [], log: empty ? [] : range(6).map(i => ({ day: new Date(NOW - (6 - i) * DAY).toLocaleDateString('sv'), worth: 20 + i * 4 })) };
  const count = (at, items) => ({ at, tab: 1, league: LEAGUE, priced: 1, items, unread: [] });
  const sale = (id, name, end = null) => ({ id, name, base: 'Base Ring 1', rarity: 'Rare', at: NOW - 2 * DAY, league: LEAGUE, price: { count: 5, currency: 'Divine Orb' }, text: '', note: '', end });
  const ACCOUNT = 'Exemplo#0000', listed = (id, name, end, more) => ({ ...sale(id, name, end), shop: { account: ACCOUNT.toLowerCase(), mark: id, seen: NOW - HOUR / 4, missed: null, back: null, ...more } });
  const guessed = more => ({ sold: { at: NOW - HOUR, since: NOW - 1.25 * HOUR, price: { count: 5, currency: 'Divine Orb' }, divine: 1, entry: null, confirmed: false, ...more } });
  const ledger = empty ? { counts: [], prices: {}, entries: [], sales: [], sales_at: null } : {
    counts: [count(NOW - 4 * HOUR, { 'Moeda 1': 4, 'Moeda 2': 20, 'Divine Orb': 1 }), count(NOW - HOUR / 2, { 'Moeda 1': 16, 'Moeda 2': 12, 'Divine Orb': 5 })], prices: { [LEAGUE]: { 1: { 'Moeda 1': 3, 'Moeda 2': 1.5, 'Divine Orb': 1 } } },
    entries: range(8).map(i => ({ id: `e${i}`, at: NOW - (i + 2) * DAY, league: LEAGUE, item: `Moeda ${i + 1}`, count: i % 3 ? 5 : -2, divine: 3 / (i + 1), category: ['farm', 'purchase', 'craft'][i % 3] })).reverse(),
    sales: [sale('1', 'Anel anunciado'), sale('2', 'Cinto anunciado'), sale('3', 'Anel vendido', { sold: { at: NOW - DAY, price: { count: 4, currency: 'Divine Orb' }, divine: 1 } }), sale('4', 'Luva retirada', { withdrawn: { at: NOW - DAY } }),
      listed('5', 'Amuleto da loja'), listed('6', 'Bota que voltou', null, { back: { since: NOW - 5 * HOUR, until: NOW - 4.75 * HOUR, at: NOW - 3 * HOUR } }), listed('7', 'Elmo que saiu', guessed()), listed('8', 'Luva que saiu', guessed({ entry: '?', since: NOW - 30 * HOUR }))], sales_at: NOW - DAY,
    shop: { account: ACCOUNT.toLowerCase(), league: LEAGUE, tried: NOW - HOUR / 4, read: NOW - HOUR / 4, state: 'complete', total: 3, seen: 3, unpriced: 1, until: null }
  };
  const coin = (name, divine, n = 1) => ({ name, count: n, divine, priced: Math.floor(NOW / 1000) }), noDiff = { gone: [], came: [], changed: [], fractured: [], rarity: null, sockets: null };
  const crafted = (name, rarity) => ({ item: { name, base: 'Botas de teste', level: '80', rarity, mods: [], tags: [], note: '' } });
  const track = id => ({ id, league: LEAGUE, start: crafted('Botas de teste', 'normal'), steps: range(3).map(i => ({ at: NOW - (4 - i) * HOUR, after: crafted(`Craft ${id}`, 'rare'), effect: { dps: i, ehp: 3.2, level: [48, 60] }, options: [], used: [coin('Moeda 3', .2, i + 1)], guessed: false })), diffs: [{ ...noDiff, rarity: ['normal', 'magic'], came: [MODS[0]] }, { ...noDiff, rarity: ['magic', 'rare'], came: [MODS[1], MODS[2]] }, { ...noDiff, gone: [MODS[2]], came: [MODS[3]] }] });

  /* sessões de jogo */
  const areas = { hide: { name: 'Hideout de Teste', kind: 'hideout' }, ...Object.fromEntries(range(10).map(i => [`Map${i}`, { name: `Mapa ${i + 1}`, kind: 'map' }])) }, events = [];
  for (const day of empty ? [] : range(8).reverse()) {
    let at = NOW - day * DAY - 5 * HOUR; events.push({ kind: 'opened', at: iso(at) });
    range(10).forEach(i => { events.push({ kind: 'area', id: 'hide', level: 60, seed: 1, at: iso(at += 3 * 6e4) }, { kind: 'area', id: `Map${(i * 3 + day) % 10}`, level: 79 + i % 3, seed: i + 2, at: iso(at += 4 * 6e4) }); if (i % 4 === 1) events.push({ kind: 'death', name: 'Teste', at: iso(at += 5 * 6e4) }); });
    events.push({ kind: 'level', name: 'Teste', level: 88 - day, at: iso(at += 6e4) }, { kind: 'area', id: 'hide', level: 60, seed: 1, at: iso(at += 6e4) });
  }

  /* builds guardados, histórico, desejos, notas e golpes */
  const plans = empty ? [] : [plan, { ...plan, id: 'guia-2', title: 'Outro guia inventado' }, { ...plan, id: 'guia-3', title: 'Terceiro guia inventado', author: '' }].map((p, i) => ({ ...p, saved: true, stages: stages.map(s => ({ name: s.name, points: s.points })), versions: i ? [] : [NOW - 20 * DAY] }));
  const versions = range(empty ? 1 : 8).map(i => ({ at: NOW - (9 - i) * DAY, level: 80 + i, comparable: true, stats: { CombinedDPS: 7000 + i * 800, TotalEHP: 6000 + i * 280, Life: 2300 + i * 70, EnergyShield: 600, Armour: 900, Evasion: 8000, FireResist: 75, ColdResist: 54, LightningResist: 21, ChaosResist: 0 } }));
  const both = (gone, came) => ({ gone, came }), worn = name => ({ slot: 'Ring 1', item: { name, base: 'Base Ring 1', rarity: 'Rare', implicits: [], mods: MODS.slice(0, 3) } });
  const changes = { items: both([worn('Anel antigo')], [worn('Anel novo')]), gems: both(['Skill antiga'], ['Skill Dois']), passives: both([], []), supports: [{ skill: 'Skill Principal', ...both(['Suporte antigo'], [supports[0]]) }], levels: [{ name: 'Skill Principal', from: [18, 10], to: [19, 20] }], main: null, setup: false };
  const wishes = range(empty ? 0 : 4).map(i => ({ id: `${i}`, at: NOW - i * DAY, name: `Desejo ${i + 1}`, rarity: 'RARE', reason: 'Anel 1, no lugar de Peça Ring 1', origin: 'compare', price: 200 * (i + 1), gain: { dps: 5 - i, ehp: 2 }, bought: i === 3 ? { at: NOW - 3 * DAY, build: BUILD } : null, build: BUILD, skill: 'Skill Principal', thing: { item: { text: itemText(`Desejo ${i + 1}`, 'Rings'), base: 'Base Ring 1' } } }));
  const rated = (source, index) => ({ index, title: source.split('\n')[2], base: 'Base Ring 1', rarity: 'RARE', slot: index % 2 ? 'Boots' : 'Ring 1', score: 5 - index, now: stats, delta: Object.fromEntries(Object.keys(stats).map(k => [k, k === 'CombinedDPS' ? 900 - index * 300 : k === 'TotalEHP' ? 200 : k === 'Life' ? 40 : 0])), missing: {}, worn: { title: 'Peça Ring 1' }, detail, others: [] });
  const point = (section, name) => ({ section, name, used_in: [{ kind: 'character' }], passages: [`${name} now deals 90% of its previous damage, and its cost is higher at all levels.`] });
  const notes = (id, title, days, points, more) => ({ id, title, version: title.split(' ')[0], read: true, at: NOW - days * DAY, link: `https://example.com/notas/${id}`, state: 'behind', engine: '9.8', points, ...more });
  const patches = empty ? [] : [notes('4', '9.9.2 Patch Notes', 1, [point('skills', 'Skill Principal'), point('skills', supports[0]), point('skills', 'Suporte Seis'), point('items', 'Peça Belt'), point('items', 'Peça Amulet')], { read: false }), notes('3', '9.9.1 Hotfix', 2, [], { read: false }), notes('2', '9.9.1 Patch Notes', 3, [point('skills', 'Skill Principal')]), notes('1', 'Content Update 9.9.0 — Uma versão inventada de título comprido', 9, []), notes('pasted', '', 3, [], { title: null, version: null })];
  const wishlist = () => ({ wishes, kept: null }), result = { ...stats, CombinedDPS: 14200, TotalEHP: 8800 };
  const options = ['conditionEnemyShocked', 'conditionFullLife', 'conditionLowLife', 'conditionEnemyChilled', 'buffOnslaught'].map((id, i) => ({ id, label: `Condição ${i + 1}?`, kind: 'check', on: i === 0, used: i < 3, gain: 12 - i * 2 }));
  const segment = (from, to, dps) => ({ from, to, dps, active: ['conditionEnemyShocked'], no_mana: false, low_life: false });
  const fight = ({ measure }) => measure ? { options } : {
    standard: 13000, hit: 5400, speed: 2.4, measure: 'hit', projectiles: 1, mana: { cost: 96, gain: 40, pool: 480 }, options, averages: {},
    simulation: { average: 12400, seconds: 20, killed: false, life: null, mana_out: 9, low_life_at: null, most_changing: 8, compared: null, segments: [segment(0, 3, 9000), segment(3, 14, 14000), segment(14, 20, 11300)], phases: [['opening', 0, 3, 9000], ['middle', 3, 14, 14000], ['end', 14, 20, 11300]].map(([name, from, to, dps]) => ({ name, from, to, dps })),
      assumptions: [{ id: 'mana', kind: 'fight', alternatives: [{ kind: 'endless', average: 13000 }] }, ...options.slice(0, 2).map(o => ({ ...o, kind: 'condition', timing: { start: 0, up: 4, every: 8 }, known: { duration: 4, cooldown: 8 }, explained: true, alternatives: [{ kind: 'never', average: 11000 }] }))] }
  };
  const tools = {
    market_prices: () => market, rate_items: ({ items }) => ({ items: items.map(rated) }), fight_damage: fight, measure_set: () => missing('measure_set'),
    find_upgrades: ({ slot }) => ({ slot, link: 'https://example.com/trade', best_mods: MODS.map((line, i) => ({ id: `m${i}`, text: line.replace(/\d+/g, '#'), typical_value: 20 + i, gain_percent: 9 - i })) }),
    explain_hit: () => ({ alive: false, margin: -700, changes: [{ id: 'life', amount: 420, limit: 700 }, { id: 'resistance', kind: 'Lightning', amount: 0, limit: 45, missing: 210 }], lost: { life: 2900, energyShield: 600, overkill: 700 }, chances: { evade: 48, block: 0, deflect: 0, deflected: 0 }, types: [{ type: 'Lightning', raw: 5300, taken: 4200, resist: 21, steps: { resistance: 1100, armour: 0, reduction: 0, taken: 0 }, becomes: {} }], effects: [] })
  };
  const settings = { build: null, plan: empty ? null : plan.id, onGame: 'off', startWithSystem: false, otherBuilds: empty ? [] : ['Outro build'], mainSkills: {}, hiddenFromAssistant: [], shopAccount: empty ? null : ACCOUNT, shopWatch: !empty, ...look };
  // como o Rust, uma escolha nova volta para a página como evento
  const heard = {};
  const needs = { attributes: Object.fromEntries(['Str', 'Dex', 'Int'].map(k => [k, { need: 150, what: 'Skill Dois' }])), levels: [], spirit: 100 };
  const answers = {
    character, tree, look: () => look, health: () => ({ build: BUILD, modified: null, newest: null }), item_icon: () => null, price_history: () => ({}), update_check: () => ({ current: '0.0.0', version: null }),
    use_example: () => null, calc: ({ jobs }) => jobs.map(() => result), tool: ({ name, args }) => (tools[name] || (() => missing(name)))(args || {}), choose: ({ change: next }) => { Object.assign(settings, next); ['language', 'contrast', 'easyFont', 'textSize'].filter(key => key in next).forEach(key => { look[key] = next[key]; }); heard.look?.({ payload: look }); },
    choices: () => ({ settings, active: BUILD, plans, presence: true, builds: [{ name: BUILD, modified: NOW - 2 * DAY, class: 'Deadeye', level: 88 }, { name: 'Outro build', modified: NOW - 9 * DAY, class: 'Monk', level: 60 }], agents: empty ? [] : [{ agent: 'codex', name: 'Agente de teste', version: '1.0.0', models: [] }], captureKey: 'Alt+KeyX', captureWorking: true, craftKey: 'Alt+KeyC', craftWorking: true, tabKey: '', areaKey: '' }),
    deaths: () => {
      const newest = events.filter(e => e.kind === 'death').at(-1); if (!newest) return {};
      const weak = { hits: { Physical: 2900, Fire: 10400, Cold: 5900, Lightning: 3500, Chaos: 2500 }, weakest: 'Chaos', resists: { Fire: { now: 75, missing: 0 }, Cold: { now: 54, missing: 21 }, Lightning: { now: 21, missing: 54 }, Chaos: { now: 0, missing: 75 } }, chances: { evade: 48, block: 0, deflect: 0, deflected: 0 }, changes: [{ id: 'resistance', kind: 'Chaos', amount: 75, most: 9800 }, { id: 'life', amount: 250, most: 2750 }] };
      return { [newest.at]: { measured: { build: BUILD, level: 85, modified: NOW - DAY, found: weak, monster: 343.6 } } };
    }, measure_death: () => null,
    game_check: () => ({ state: empty ? 'off' : 'fresh', name: 'Teste', level: 88, saved: 88 }), game_events: () => empty ? { state: 'off', playing: false, names: [], areas: {}, events, last: null } : { state: 'on', playing: false, names: ['Teste'], areas, events, last: null },
    shop_read: () => true, shop_account: () => ACCOUNT,
    stash: () => stash, ledger: () => structuredClone(ledger), wishlist, item_tags: ({ items }) => ({ items: items.map(() => ({ mark: null, like: null })), piles: empty ? {} : { 'Moeda 2': { tags: ['keep'], note: '' } }, used: [] }),
    history_list: () => versions, history_version: ({ at }) => ({ version: versions.find(v => v.at === at), now: base, class: 'Ranger', ascendancy: 'Deadeye', passives: 110, main: 'Skill Principal', gear: [worn('Anel antigo')], groups: [] }), history_compare: ({ from, to }) => ({ from: versions.find(v => v.at === from), to: versions.find(v => v.at === to), changes }),
    reference_changes: () => ({ title: plan.title, from: NOW - 20 * DAY, stages: stages.map((s, i) => ({ ...changes, name: s.name, points: s.points, state: i === 2 ? 'new' : 'kept', items: both([], [stages[0].slots[2]]) })) }),
    respec_plan: async () => { const ids = Object.keys((await tree()).nodes), some = (at, n) => ids.slice(at, at + n).map(id => ({ id })); return { title: plan.title, stage: stages[0].name, stages: stages.map(s => s.name), needs, points: {}, skills: stages[0].skills, slots: stages[0].slots, refund: 24, steps: range(5).map(i => ({ pool: 0, remove: some(i * 9, 4), add: some(200 + i * 9, 5), short: 0, tree: {} })) }; },
    patch_notes: () => structuredClone({ off: !!settings.patchNotesOff, checked: empty ? null : NOW - HOUR, problem: null, patches }), check_patches: () => null, craft_guides: () => [], craft_history: () => ({ ask: [], track: null, items: empty ? [] : [track(1), track(2)] }),
    area_names: () => ({ G1_2: 'Clearfell', ...Object.fromEntries(range(10).map(i => [`Map${i}`, `Mapa ${i + 1}`])) }), area_guide: () => ({ build: BUILD, done: [], here: empty ? { state: 'off' } : { state: 'on', id: 'G1_2', name: 'Clearfell' }, notes: empty ? [] : [{ id: '1', name: 'Mapa 1', text: 'O boss fica à esquerda.', tablets: ['Tablet de teste'] }] })
  };
  if (!empty) localStorage.exileway ??= JSON.stringify({ items: ['Anel copiado', 'Bota copiada', 'Outro anel'].map((name, i) => ({ text: itemText(name, i === 1 ? 'Boots' : 'Rings'), price: `${100 * (i + 1)}` })), favorites: ['Moeda 1'] });
  window.__TAURI__ = { core: { convertFileSrc: src => src, invoke: async (name, args = {}) => (answers[name] || (() => missing(name)))(args) }, event: { listen: async (name, hear) => { heard[name] = hear; return () => {}; } } };
};
