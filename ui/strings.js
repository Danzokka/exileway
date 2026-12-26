/* os códigos e nomes que vêm do Rust, escritos no idioma do app; cada tela escreve o resto */
const ATTRIBUTE_NAMES = () => textsOf('attributes');
const ORIGIN_NAMES = () => textsOf('origins');
const TAG_NAMES = () => textsOf('marks');
const MEASURES = () => textsOf('measures');
const KIND_NAMES = () => textsOf('kinds');
const CONDITION_NAMES = () => textsOf('conditions');
/* mods que o Path of Building não entende, e que o ganho mostrado não conta */
const ignoredText = item => item.skipped?.length ? tr('strings.ignored_mods', { n: item.skipped.length }) : '';
const tagName = name => tr(`marks.${name}`) ?? name;
const slotName = slot => tr(`slots.${slot}`) ?? (/^Jewel /.test(slot) ? tr('slots.Jewel') : slot);
const stageName = name => name === 'own' ? tr('strings.own_stage') : name.replace('Act', tr('strings.act')).replace('Level', tr('strings.level')).replace('Early maps', tr('strings.early_maps'));
const sourceName = source => source === 'tree_and_class' ? tr('strings.tree_and_class') : source;
const keyLabel = key => key.replace(/Key|Digit/g, '').split('+').join(' + ');
const resistsText = values => values.map(v => fmt(v)).join(' / ');

const measureName = (measure = D.base.measure) => measure === 'use' ? tr('strings.damage_per_use') : 'DPS';
const measureText = () => [MEASURES()[D.base.measure], D.base.part && tr('strings.measured_part', { part: D.base.part })].filter(Boolean).join(' ');
const noDamageReason = reason => /weapon/i.test(reason) ? tr('strings.wrong_weapon') : reason ? tr('strings.pob_says', { reason }) : tr('strings.no_damage');

/* a anotação em português; o resto dela é para o assistente */
const noteText = n => ({ title: n.title, why: n.why, effects: n.effects?.map(effectText), ...language === 'pt' && n.pt });

const ACTIONS = {
  quest_rewards: a => ({ title: tr('strings.quests_title', { count: a.count }), why: tr('strings.quests_why') }),
  note: noteText,
  cap_resists: a => ({
    title: tr('strings.resists_title', { places: LIST.format(a.pieces.map(p => slotName(p.slot).toLowerCase())) }),
    why: tr('strings.resists_why', { names: LIST.format(a.pieces.map(p => p.name)) })
  }),
  swap_support: a => ({
    title: tr('strings.swap_title', a),
    why: [a.worth > 1 ? tr('strings.swap_least', a) : tr('strings.swap_none', a), tr('strings.swap_best', a),
      ...Object.entries(a.missing).map(([k, v]) => tr('strings.swap_lacks', { amount: v, attribute: ATTRIBUTE_NAMES()[k] }))].join(' ')
  }),
  raise_gem: a => ({ title: tr('strings.raise_title', a), why: tr('strings.raise_why', { to: a.to, level: a.characterLevel }) }),
  disable_skill: a => ({ title: tr(a.after ? 'strings.disable_after' : 'strings.disable_title', a), why: tr('strings.disable_why', { amount: a.reserved }) })
};
const costText = c => c.kind === 'currency' ? `~${c.amount}${c.currency[0]}` : tr(`costs.${c.kind}`, { n: c.amount });
function effectText(e) {
  const names = textsOf('effects'); if (!e.stat) return [e.label, e.text];
  if (e.stat === 'Resists') return [names.Resists, `${resistsText(e.from)} → ${resistsText(e.to)}`];
  const change = `${fmt(e.from)} → ${fmt(e.to)}`;
  return [names[e.stat] || e.stat, e.stat === 'SpiritUnreserved' ? change : `${change} (${sgn(pct(e.to, e.from), 1)}%)`];
}
/* `effects` keeps the order of the action, so the caller can pair both */
function actionText(a) {
  const text = ACTIONS[a.kind](a);
  return { ...text, cost: costText(a.cost), effects: a.effects.map((e, i) => e.stat ? effectText(e) : text.effects?.[i] || effectText(e)) };
}
const linkName = link => link.slot ? slotName(link.slot).toLowerCase() : link.label;

/* o código que não está nos textos mostra a mensagem que veio com ele */
function errorText(e) {
  const p = e?.params || {}, code = { unknown_item: p.slot && 'unknown_item_in', not_a_guide: p.name && 'not_a_guide_named', hit_impossible: p.kind === 'Physical' && 'hit_impossible_physical' }[e?.code] || e?.code;
  return tr(`errors.${code}`, { ...p, message: e?.message, place: slotName(p.slot), keys: p.key && keyLabel(p.key), element: tr(`elements.${p.kind}`)?.toLowerCase() }) ?? (e?.message || String(e));
}
