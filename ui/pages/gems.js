const COLOR_NAMES = { Str: 'Força', Dex: 'Destreza', Int: 'Inteligência' };
const supportDot = g => `<span class="c${esc(g.color)}" data-tip="${esc(g.name)}">${gemPic(g.name)}</span>`;

function openSkill(i) {
  const { gems: [skill, ...supports], dps, spirit } = D.groups[i], main = +i === D.main - 1, worth = new Map(D.without.map(w => [w.name, Math.round(D.base.CombinedDPS - w.dps)]));
  const row = s => { const by = worth.get(s.name), note = !main ? `Nível ${s.level}` : by ? `${by > 0 ? 'soma' : 'tira'} ${fmt(Math.abs(by))} de DPS` : 'não muda o DPS no Path of Building'; return `<div class="mod">${gemPic(s.name)}<div><p>${esc(s.name)}</p><small>${note}</small></div><span class="t">${COLOR_NAMES[s.color] || ''}</span></div>`; };
  openSide('Skill', `<div class="it"><div class="pic">${gemPic(skill.name)}</div><div><h2>${esc(skill.name)}</h2><p>Nível ${skill.level}${skill.quality ? `, qualidade ${skill.quality}%` : ''}</p><p>${esc(skill.tags)}</p></div></div>
    <div class="vals"><span style="--k:var(--ac)">${glyph('k_dps')}DPS <b>${dps > 1 ? fmt(dps) : 'não medido'}</b></span>${spirit ? `<span style="--k:var(--spirit)">${glyph('k_spirit')}Reserva <b>${fmt(spirit)}</b></span>` : ''}</div>
    ${section('Suportes', supports.map(row), supports.length ? `${supports.length} de 5` : '') || '<div class="vals">Sem suportes ligados.</div>'}`);
}

PAGES.gems = {
  title: 'Gemas',
  top: () => `<span class="d">${plural(D.groups.length, 'skill')}</span><span class="sp"></span>${button('Testar troca', { icon: 'refresh', data: 'data-go="lab"' })}`,
  html() {
    const { base } = D, supports = D.groups.reduce((n, g) => n + g.gems.length - 1, 0), reserving = D.groups.filter(g => g.spirit > 0).sort((a, b) => b.spirit - a.spirit), reserved = base.Spirit - base.SpiritUnreserved, first = reserving.slice(0, 6), rest = reserving.slice(6).reduce((n, g) => n + g.spirit, 0);
    const spirit = first.map(g => ({ icon: gemPic(g.gems[0].name), label: esc(g.gems[0].name), value: g.spirit })).concat(rest ? [{ icon: '<span></span>', label: 'As outras', value: rest }] : []);
    return stats([
      { label: 'DPS da principal', value: fmt(base.CombinedDPS), icon: 'k_dps', color: 'ac' }, { label: 'Suportes ligados', value: fmt(supports), icon: 'm_level', color: 'plain' }, { label: 'Mana por uso', value: fmt(base.ManaCost), note: `de ${fmt(base.Mana)}`, icon: 'm_mana', color: 'mana' },
      { label: 'Spirit livre', value: sgn(base.SpiritUnreserved) || '0', note: base.SpiritUnreserved < 0 ? 'com tudo ligado' : '', icon: 'k_spirit', color: 'spirit', tone: base.SpiritUnreserved < 0 ? 'no' : '' }])
      + `<div class="row fill" style="grid-template-columns:minmax(0,1.35fr) minmax(0,1fr)">${panel('Suas skills', `<div id="skills">${D.groups.map((g, i) => `<button type="button" class="li" data-i="${i}" aria-pressed="false" style="grid-template-columns:32px minmax(0,1fr) auto 64px">${gemPic(g.gems[0].name)}<span class="t2"><span class="b">${esc(g.gems[0].name)}</span> <span class="d">${g.gems[0].level}</span></span><span class="sup">${g.gems.slice(1).map(supportDot).join('')}</span><span class="r ${g.dps > 1 ? '' : 'd'}">${g.dps > 1 ? fmt(g.dps) : 'sem DPS'}</span></button>`).join('')}</div>`, { flush: true })}
        <div class="stack">${panel('Suportes para testar', '<div id="tests"></div>', { action: seg('sure', [['yes', 'Sempre'], ['no', 'Condicional']], 'yes') })}${spirit.length ? panel('Spirit', `${bars(spirit)}<p class="m" style="margin-top:6px">Você tem ${fmt(base.Spirit)}, e tudo ligado reserva ${fmt(reserved)}.</p>`) : ''}</div></div>`;
  },
  run() {
    onPick('skills', openSkill, D.main - 1);
    const show = k => {
      const list = D.supports.filter(s => !!D.caveats[s.name] === (k === 'no')).slice(0, 8);
      $('#tests').innerHTML = list.length ? bars(list.map(s => ({ icon: gemPic(s.name), label: esc(s.name), value: Math.max(0, pct(s.dps, D.base.CombinedDPS)), text: `${sgn(pct(s.dps, D.base.CombinedDPS), 1)}%`, color: k === 'no' ? 'var(--ink3)' : '', tip: tip(s.name, `${fmt(s.dps)} de DPS`, ...CAVEATS[s.name] ? [CAVEATS[s.name]] : []) })), { width: '160px' })
        + `<p class="m" style="margin-top:6px">${k === 'no' ? 'O Path of Building conta estes como sempre ativos. No jogo, dependem de uma condição.' : 'Ganho num soquete a mais. Para trocar, desconte o que o suporte atual soma.'}</p>` : '<p class="d">Nenhum nesta lista.</p>';
    };
    show('yes'); onSeg('sure', show);
  }
};
