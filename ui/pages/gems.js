const colorName = color => ATTR().find(([k]) => k === color)?.[1] || '';
const supportDot = g => `<span data-tip="${esc(g.name)}">${gemRing(g, 's')}</span>`;
const mainSpot = () => D.main - 1;
const fromWeapon = g => /^Weapon/.test(g.slot || '');

function openSkill(i) {
  const { gems: [skill, ...supports], dps, measure, spirit } = D.groups[i], main = +i === mainSpot();
  const row = s => { const by = supportWorth(s.name), note = !main ? tr('character.level', { level: s.level }) : by ? tr(by > 0 ? 'gems.support_adds' : 'gems.support_takes', { amount: fmt(Math.abs(by)) }) : tr('gems.support_same'); return `<div class="mod" style="grid-template-columns:30px 1fr auto;align-items:center">${gemRing(s, 's')}<div><p>${esc(s.name)}</p><small>${note}</small></div><span class="t">${colorName(s.color)}</span></div>`; };
  openSide('Skill', `<div class="it"><div class="pic">${gemPic(skill.name)}</div><div><h2>${esc(skill.name)}</h2><p>${tr(skill.quality ? 'gems.level_quality' : 'character.level', { level: skill.level, quality: skill.quality })}</p><p>${esc(skill.tags)}</p></div></div>
    <div class="vals"><span style="--k:var(--ac)">${glyph('k_dps')}${measureName(measure)} <b>${dps > 0 ? fmt(dps) : tr('gems.no_damage')}</b></span>${spirit ? `<span style="--k:var(--spirit)">${glyph('k_spirit')}${tr('gems.reserves', { amount: fmt(spirit) })}</span>` : ''}</div>
    ${MEASURES()[measure] ? `<section class="sec"><p class="m">${MEASURES()[measure]}</p></section>` : ''}${main ? '' : `<section class="sec">${button(tr('gems.use_main'), { icon: 'k_dps', data: 'data-main' })}<p class="m" style="margin-top:8px">${tr('gems.use_main_note')}</p></section>`}
    ${section(tr('gems.supports'), supports.map(row), supports.length ? tr('gems.of_five', { count: supports.length }) : '') || `<div class="vals">${tr('gems.no_supports')}</div>`}`);
  const use = $('#side [data-main]'); if (use) use.onclick = () => useAsMain(+i + 1);
}
async function useAsMain(group) {
  if (LIVE_ENGINE.collecting) return say({ icon: glyph('k_clock'), text: tr('shell.wait_measure') });
  try {
    await needChoices();
    const mainSkills = { ...CHOICES.settings.mainSkills };
    if (group === D.mainSaved) delete mainSkills[D.build]; else mainSkills[D.build] = { group, gem: D.groups[group - 1].gems[0].name };
    await api.choose({ ...CHOICES.settings, mainSkills });
  } catch (e) { return complain(e); }
  closeSide(); checkEngine();
}
/* o que o Path of Building não calcula, sempre separado do que foi medido */
const noteSource = n => `<div class="acts">${n.source ? outLink(n.source, tr('gems.source')) : tag('warn', tr('gems.no_source'), 'wa')}${n.unchecked ? tag('k_clock', tr('gems.unchecked'), 'wa') : ''}${n.patch ? `<span class="m">${tr('gems.version', { patch: esc(n.patch) })}</span>` : ''}</div>`;
const noteRow = n => { const { title, why, effects = [] } = noteText(n); return `<section class="sec">${title ? `<p class="b">${esc(title)}</p>` : ''}<p>${esc(why)}</p>${effects.map(([l, v]) => `<div class="prop"><span>${esc(l)}</span><span>${esc(v)}</span></div>`).join('')}${(n.links || []).map(l => outLink(l.url, tr('gems.see_trade'))).join('')}${noteSource(n)}</section>`; };
/* as anotações de um passo medido; o que já é anotação só precisa da fonte */
const notesOf = a => a.kind === 'note' ? `<section class="sec"><h3>${tr('gems.note')}</h3>${noteSource(a)}</section>` : a.notes ? a.notes.map(n => noteRow({ ...n, title: tr('gems.game_note'), pt: { ...n.pt, title: tr('gems.game_note') } })).join('') : '';
const notesPanel = () => D.notes.length ? panel(tr('gems.game_notes'), `<p class="m">${tr('gems.game_notes_about')}</p>${D.notes.map(noteRow).join('')}`) : '';
const skillRow = g => { const i = D.groups.indexOf(g), [skill, ...supports] = g.gems; return `<button type="button" class="li skl" data-i="${i}" aria-pressed="false">${gemPic(skill.name)}<span class="t2"><span class="b">${esc(skill.name)}</span> <span class="m">${tr('common.level_n', { level: skill.level })}</span></span><span class="sup">${supports.map(supportDot).join('')}</span><span class="r">${g.spirit > 0 ? `<span class="b">${fmt(g.spirit)}</span> <span style="display:inline-block;vertical-align:-3px">${tinted('k_spirit', 'spirit')}</span>` : g.dps > 1 ? `<span class="b">${fmt(g.dps)}</span> <span style="display:inline-block;vertical-align:-3px">${tinted('k_dps', 'ac')}</span>` : ''}</span></button>`; };

PAGES.gems = {
  top: () => `<span class="m">${plural(filledGroups().length, 'skill')}</span><span class="sp"></span>${button(tr('character.test_swaps'), { icon: 'swap', data: 'data-go="lab"' })}`,
  html() {
    const { base } = D, others = filledGroups().filter(g => g !== mainGroup()), reserving = others.filter(g => g.spirit > 0).sort((a, b) => b.spirit - a.spirit), weapon = others.filter(fromWeapon), rest = others.filter(g => !(g.spirit > 0) && !fromWeapon(g)).sort((a, b) => b.dps - a.dps);
    const reserved = base.Spirit - base.SpiritUnreserved, over = -base.SpiritUnreserved, tones = [100, 82, 66, 52, 40, 30], swaps = [...D.swaps].sort((a, b) => b.dps - a.dps);
    const spirit = reserving.map((g, i) => ({ value: g.spirit, color: `color-mix(in srgb, var(--spirit) ${tones[Math.min(i, 5)]}%, var(--bg3))`, label: esc(g.gems[0].name) }));
    const groups = [[tr('gems.others'), rest], [tr('gems.reserving'), reserving], [tr('gems.from_weapon'), weapon]].filter(([, l]) => l.length);
    return `<div class="row gms" style="grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);align-items:start"><div class="stack">${noDamage()}
        <section class="pan"><header>${gemPic(mainGem().name)}<h2>${esc(mainGem().name)}</h2><span class="m">${tr('common.level_n', { level: mainGem().level })}</span>${tag('', tr(D.main === D.mainSaved ? 'gems.main_saved' : 'gems.main_chosen'))}<span class="sp"></span><span style="padding-right:6px"><b style="font:600 22px/26px var(--display)">${fmt(base.CombinedDPS)}</b> <span class="m">${measureName()}</span></span></header><div class="in" style="gap:14px">${socketRow()}${measureLine()}${skillFacts()}<div>${damageShare()}</div>${levelChart()}</div></section>
        ${reserving.length ? panel('Spirit', `<p style="margin-bottom:10px">${tr(over > 0 ? 'gems.spirit_over' : 'gems.spirit_used', { reserved: fmt(reserved), all: fmt(base.Spirit) })}</p><div class="need" style="--at:${Math.min(1, base.Spirit / Math.max(reserved, 1)) * 100}%">${share(spirit)}${over > 0 ? '<u></u>' : ''}</div>${legend(spirit)}`, { icon: 'k_spirit', color: 'spirit' }) : ''}</div>
        <section class="pan" id="skills">${groups.map(([title, list]) => `<div class="grp">${title}</div>${list.map(skillRow).join('')}`).join('')}</section>
      <div class="stack">${swaps.length ? panel(tr('gems.good_swaps'), `<div class="rks">${swaps.map(s => `<button type="button" class="rk" data-swap="${esc(s.from)}|${esc(s.to)}">${swapPic(s.from, s.to)}<div><p><span class="t2 b">${esc(s.to)}</span>${gainText(pct(s.dps, base.CombinedDPS))}</p><small class="m">${tr('gems.in_place', { name: esc(s.from) })}</small></div></button>`).join('')}</div>`, { icon: 'swap', color: 'ok', id: 'gem-swaps' }) : ''}
        <div class="stack">${D.base.measure === 'none' ? '' : panel(tr('gems.one_more'), '<div id="tests"></div>', { action: seg('sure', [['yes', tr('gems.always')], ['no', tr('gems.conditional')]], 'yes') })}${notesPanel()}</div></div></div>`;
  },
  run() {
    onPick('skills', openSkill);
    $$('[data-swap]').forEach(b => { b.onclick = () => { const [from, to] = b.dataset.swap.split('|'); putSwap(from, to); forgetLab(); save(); paintCards(); go('lab'); }; });
    const show = k => {
      const list = D.supports.filter(s => !!D.caveats[s.name] === (k === 'no')).slice(0, 14);
      $('#tests').innerHTML = list.length ? `<p class="m" style="margin-bottom:6px">${tr(k === 'no' ? 'gems.conditional_note' : 'gems.always_note')}</p>`
        + ranks(list.map(s => ({ icon: gemRing(s, 's'), label: esc(s.name), value: Math.max(0, pct(s.dps, D.base.CombinedDPS)), text: `${sgn(pct(s.dps, D.base.CombinedDPS), 1)}%`, color: k === 'no' ? 'var(--ink3)' : '', tip: tip(s.name, tr('common.of_dps', { amount: fmt(s.dps) }), ...D.caveats[s.name] ? [noteText(D.caveats[s.name]).why] : []) }))) + (k === 'no' ? list.map(s => noteRow({ ...D.caveats[s.name], title: s.name, pt: { ...D.caveats[s.name].pt, title: s.name } })).join('') : '') : `<p class="m">${tr('gems.none_listed')}</p>`;
    };
    if ($('#sure')) { show('yes'); onSeg('sure', show); }
  }
};
