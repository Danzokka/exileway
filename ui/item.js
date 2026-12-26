/* items: icon and colour of each mod, tiers, runes and the details sheet */
const MOD_KINDS = [['mana', 'as mana'], ['spirit', 'spirit'], ['all', 'all elemental'], ['level', 'to level of'], ['fire', 'fire'], ['cold', 'cold'], ['light', 'lightning'], ['light', 'shock'], ['chaos', 'chaos'], ['chaos', 'curse'], ['phys', 'physical'], ['crit', 'critical'], ['acc', 'accuracy'], ['speed', 'speed'], ['life', 'life'], ['mana', 'mana'], ['arm', 'armour'], ['eva', 'evasion'], ['es', 'energy shield'], ['attr', 'strength'], ['attr', 'dexterity'], ['attr', 'intelligence'], ['attr', 'attribute'], ['rar', 'rarity'], ['flask', 'flask'], ['flask', 'charge'], ['flask', 'charm']];
const MOD_COLORS = { phys: '#c9ccd2', fire: '#f0835a', cold: '#74a9f7', light: '#e5c74f', chaos: '#d07fd0', life: '#ee5d73', mana: '#7c96ff', es: '#7fdcf0', eva: '#76d39a', crit: '#f0a35f', acc: '#f0a35f', level: '#74cabf', rar: '#e5c74f', flask: '#f0705f', dot: '#868b94', spirit: '#f5d076' };
const modKind = line => { const low = line.toLowerCase(); return MOD_KINDS.find(([, word]) => low.includes(word))?.[0] || 'dot'; };
const modGlyph = line => { const kind = modKind(line); return glyph('m_' + kind).replace('<svg', `<svg style="--k:${MOD_COLORS[kind] || '#b9bfc9'}"`); };

/* the text of the trade site has # for the value and no sign */
const modLine = ({ text, typical_value }) => text.replace(/#/g, fmt(typical_value)).replace(/^(?=\d[\d.,]*%? to )/, '+');

const sameBase = base => Object.values(D.gear).find(i => i.base === base && i.rarity !== 'Unique')?.name;
const artOf = (kind, name) => D.art?.[kind]?.[name];
const picture = src => src ? `<img src="${esc(api.art(src))}" alt="">` : '';
const itemPic = (...names) => picture(names.flatMap(n => [FOUND_ART[n], artOf('items', n), artOf('items', sameBase(n))]).find(Boolean)) || `<span class="big">${glyph('m_arm')}</span>`;
const gemPic = name => picture(artOf('gems', name)) || `<span class="big">${glyph('m_level')}</span>`;

/* how good a tier is among the ones the mod has */
const tierTone = ({ tier, of }) => !tier || of < 2 ? '' : tier === 1 ? 'best' : (tier - 1) / (of - 1) <= .34 ? 'good' : '';
function tierTag(mod) {
  const { tier, of } = mod;
  if (!tier || of < 2) return '';
  return `<span class="t ${tierTone(mod)}" data-tip="${esc(tier === 1 ? `O melhor de ${of} tiers` : `${tier}º melhor de ${of} tiers`)}">T${tier}</span>`;
}
const AFFIX_LIMIT = { Rare: 3, Magic: 1 };
/* prefixes and suffixes as marks: gold for T1, blue for a high tier, hollow for a free place */
function affixMarks(item) {
  const limit = AFFIX_LIMIT[item?.rarity], { mods } = item ? detailOf(item) : { mods: [] };
  if (!limit || !mods.length || mods.some(m => !m.affix)) return '';
  const side = affix => { const mine = mods.filter(m => m.affix === affix).sort((a, b) => (a.tier || 99) - (b.tier || 99)); return `<span>${Array.from({ length: Math.max(limit, mine.length) }, (_, i) => `<u class="${mine[i] ? tierTone(mine[i]) : 'free'}"></u>`).join('')}</span>`; };
  const of = affix => mods.filter(m => m.affix === affix), names = list => list.map(m => m.tier ? `T${m.tier}` : 'sem tier').join(', ') || 'livres';
  return `<span class="afx" data-tip="${esc(tip('Tiers dos mods', `Prefixos: ${names(of('Prefix'))}`, `Sufixos: ${names(of('Suffix'))}`))}">${side('Prefix')}${side('Suffix')}</span>`;
}
const rangeText = ranges => (ranges || []).filter(([a, b]) => a !== b).map(([a, b]) => `${fmt(a, a % 1 ? 1 : 0)} a ${fmt(b, b % 1 ? 1 : 0)}`).join(' e ');
const modRow = (mod, kind = mod.origin || 'explicit') => `<div class="mod">${modGlyph(mod.line)}<div><p class="M${esc(kind)}">${esc(mod.line)}</p>${(note => note && `<small>${esc(note)}</small>`)([mod.name, rangeText(mod.ranges), ORIGIN_NAMES()[mod.origin], mod.worst && `ou T${mod.worst}`].filter(Boolean).join(', '))}</div>${tierTag(mod)}</div>`;
const runeRow = rune => `<div class="mod">${picture(artOf('items', rune.name)) || glyph('m_dot')}<div><p class="Mrune">${esc(rune.name)}</p><small>${rune.lines.map(esc).join('<br>')}</small></div></div>`;
const section = (title, rows, note = '') => rows.length ? `<section class="sec"><h3>${title}<span>${note}</span></h3>${rows.join('')}</section>` : '';

/* prefixes and suffixes apart; what the engine cannot tell goes together */
function modSections(rarity, detail) {
  const of = affix => detail.mods.filter(m => (m.affix || '') === affix), unknown = of(''), limit = AFFIX_LIMIT[rarity];
  const free = affix => { const left = limit - of(affix).length; return unknown.length || !limit ? '' : left > 0 ? plural(left, 'livre') : 'completos'; };
  return section('Implícito', detail.implicits.map(line => modRow({ line }, 'implicit')))
    + section('Prefixos', of('Prefix').map(m => modRow(m)), free('Prefix')) + section('Sufixos', of('Suffix').map(m => modRow(m)), free('Suffix')) + section(limit ? 'Outros mods' : 'Modificadores', unknown.map(m => modRow(m)));
}
const plainDetail = item => ({ runes: [], sockets: 0, implicits: item.implicits || [], mods: (item.mods || []).map(line => ({ line })) });
const detailOf = item => item.detail || plainDetail(item);

const DEFENCES = { Armour: ['arm', 'Armadura', '--plain'], Evasion: ['eva', 'Evasão', '--dex'], 'Energy Shield': ['es', 'Escudo', '--es'] };
function itemSheet(item, { extra = '', actions = '' } = {}) {
  const detail = detailOf(item), quality = +item.quality || 0, defences = Object.entries(item.defence || {}).filter(([k]) => DEFENCES[k]);
  const facts = [item.ilvl && `Nível do item ${esc(item.ilvl)}`, item.req && `exige ${esc(item.req)}`].filter(Boolean).join(', ');
  const values = [quality && `<span>Qualidade <b class="Mexplicit">+${quality}%</b></span>`, ...defences.map(([k, v]) => { const [icon, name, color] = DEFENCES[k]; return `<span style="--k:var(${color})">${glyph('m_' + icon)}${name} <b>${fmt(+v)}</b></span>`; })].filter(Boolean).join('');
  return `<div class="it"><div class="pic">${itemPic(item.name, item.base)}</div><div><h2 class="${esc(item.rarity)}">${esc(item.name)}</h2>${item.base && item.base !== item.name ? `<p>${esc(item.base)}</p>` : ''}<p>${facts}${detail.corrupted ? `${facts ? ', ' : ''}<span class="Mcorrupted">corrompido</span>` : ''}</p>${affixMarks(item)}</div></div>
    ${values && `<div class="vals">${values}</div>`}${extra}${section('Runas', detail.runes.map(runeRow), detail.sockets ? plural(detail.sockets, 'soquete') : '')}${modSections(item.rarity, detail)}${actions && `<section class="sec"><div class="acts">${actions}</div></section>`}`;
}

/* how much of a stat the item gives in its own text */
function given(item, stat) {
  const detail = detailOf(item), elemental = /^(Fire|Cold|Lightning) /.test(stat);
  const lines = [...detail.implicits, ...detail.mods.map(m => m.line), ...detail.runes.flatMap(r => r.lines)];
  return lines.reduce((total, line) => {
    const times = line.includes('per Socket filled') ? detail.runes.length : 1;
    return [...line.matchAll(/([+-]\d+)%? to ([A-Za-z ]+)/g)].reduce((sum, [, value, name]) => {
      const text = name.replace(/ per Socket filled$/, '').trim();
      return text === stat || elemental && text === 'all Elemental Resistances' ? sum + value * times : sum;
    }, total);
  }, 0);
}
