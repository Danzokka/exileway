const COLOR_NAMES = { Str: 'Força', Dex: 'Destreza', Int: 'Inteligência' };
const supportDot = g => `<span data-tip="${esc(g.name)}">${gemRing(g, 's')}</span>`;
const mainSpot = () => D.main - 1;
const fromWeapon = g => /^Weapon/.test(g.slot || '');

function openSkill(i) {
  const { gems: [skill, ...supports], dps, measure, spirit } = D.groups[i], main = +i === mainSpot();
  const row = s => { const by = supportWorth(s.name), note = !main ? `Nível ${s.level}` : by ? `${by > 0 ? 'soma' : 'tira'} ${fmt(Math.abs(by))} de DPS` : 'não muda o DPS no Path of Building'; return `<div class="mod" style="grid-template-columns:30px 1fr auto;align-items:center">${gemRing(s, 's')}<div><p>${esc(s.name)}</p><small>${note}</small></div><span class="t">${COLOR_NAMES[s.color] || ''}</span></div>`; };
  openSide('Skill', `<div class="it"><div class="pic">${gemPic(skill.name)}</div><div><h2>${esc(skill.name)}</h2><p>Nível ${skill.level}${skill.quality ? `, qualidade ${skill.quality}%` : ''}</p><p>${esc(skill.tags)}</p></div></div>
    <div class="vals"><span style="--k:var(--ac)">${glyph('k_dps')}${measureName(measure)} <b>${dps > 0 ? fmt(dps) : 'não causa dano'}</b></span>${spirit ? `<span style="--k:var(--spirit)">${glyph('k_spirit')}Reserva <b>${fmt(spirit)}</b></span>` : ''}</div>
    ${MEASURES[measure] ? `<section class="sec"><p class="m">${MEASURES[measure]}</p></section>` : ''}${main ? '' : `<section class="sec">${button('Usar como principal', { icon: 'k_dps', data: 'data-main' })}<p class="m" style="margin-top:8px">Vale só no app: o build do Path of Building não muda.</p></section>`}
    ${section('Suportes', supports.map(row), supports.length ? `${supports.length} de 5` : '') || '<div class="vals">Sem suportes ligados.</div>'}`);
  const use = $('#side [data-main]'); if (use) use.onclick = () => useAsMain(+i + 1);
}
async function useAsMain(group) {
  if (LIVE_ENGINE.collecting) return say({ icon: glyph('k_clock'), text: 'Espere a medição terminar para trocar' });
  try {
    await needChoices();
    const mainSkills = { ...CHOICES.settings.mainSkills };
    if (group === D.mainSaved) delete mainSkills[D.build]; else mainSkills[D.build] = { group, gem: D.groups[group - 1].gems[0].name };
    await api.choose({ ...CHOICES.settings, mainSkills });
  } catch (e) { return complain(e); }
  closeSide(); checkEngine();
}
/* o que o Path of Building não calcula, sempre separado do que foi medido */
const noteSource = n => `<div class="acts">${n.source ? outLink(n.source, 'Fonte') : tag('warn', 'sem fonte', 'wa')}${n.unchecked ? tag('k_clock', 'não conferida nesta versão', 'wa') : ''}${n.patch ? `<span class="m">versão ${esc(n.patch)}</span>` : ''}</div>`;
const noteRow = n => { const { title, why, effects = [] } = noteText(n); return `<section class="sec">${title ? `<p class="b">${esc(title)}</p>` : ''}<p>${esc(why)}</p>${effects.map(([l, v]) => `<div class="prop"><span>${esc(l)}</span><span>${esc(v)}</span></div>`).join('')}${(n.links || []).map(l => outLink(l.url, 'Ver no trade')).join('')}${noteSource(n)}</section>`; };
/* as anotações de um passo medido; o que já é anotação só precisa da fonte */
const notesOf = a => a.kind === 'note' ? `<section class="sec"><h3>Anotação</h3>${noteSource(a)}</section>` : a.notes ? a.notes.map(n => noteRow({ ...n, pt: { ...n.pt, title: 'Anotação do jogo' } })).join('') : '';
const notesPanel = () => D.notes.length ? panel('Anotações do jogo', `<p class="m">O Path of Building não calcula isto. É texto escrito à mão, não medição.</p>${D.notes.map(noteRow).join('')}`) : '';
const skillRow = g => { const i = D.groups.indexOf(g), [skill, ...supports] = g.gems; return `<button type="button" class="li skl" data-i="${i}" aria-pressed="false">${gemPic(skill.name)}<span class="t2"><span class="b">${esc(skill.name)}</span> <span class="m">nível ${skill.level}</span></span><span class="sup">${supports.map(supportDot).join('')}</span><span class="r">${g.spirit > 0 ? `<span class="b">${fmt(g.spirit)}</span> <span style="display:inline-block;vertical-align:-3px">${tinted('k_spirit', 'spirit')}</span>` : g.dps > 1 ? `<span class="b">${fmt(g.dps)}</span> <span style="display:inline-block;vertical-align:-3px">${tinted('k_dps', 'ac')}</span>` : ''}</span></button>`; };

PAGES.gems = {
  title: 'Gemas',
  top: () => `<span class="m">${plural(D.groups.length, 'skill')}</span><span class="sp"></span>${button('Testar trocas', { icon: 'swap', data: 'data-go="lab"' })}`,
  html() {
    const { base } = D, others = D.groups.filter((g, i) => i !== mainSpot()), reserving = others.filter(g => g.spirit > 0).sort((a, b) => b.spirit - a.spirit), weapon = others.filter(fromWeapon), rest = others.filter(g => !(g.spirit > 0) && !fromWeapon(g)).sort((a, b) => b.dps - a.dps);
    const reserved = base.Spirit - base.SpiritUnreserved, over = -base.SpiritUnreserved, tones = [100, 82, 66, 52, 40, 30], swaps = [...D.swaps].sort((a, b) => b.dps - a.dps);
    const spirit = reserving.map((g, i) => ({ value: g.spirit, color: `color-mix(in srgb, var(--spirit) ${tones[Math.min(i, 5)]}%, var(--bg3))`, label: esc(g.gems[0].name) }));
    const groups = [['Outras skills', rest], ['Reservam Spirit', reserving], ['Vêm da arma', weapon]].filter(([, l]) => l.length);
    return `<div class="row gms" style="grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);align-items:start"><div class="stack">${noDamage()}
        <section class="pan"><header>${gemPic(mainGem().name)}<h2>${esc(mainGem().name)}</h2><span class="m">nível ${mainGem().level}</span>${tag('', D.main === D.mainSaved ? 'é ela que o app mede' : 'escolhida por você')}<span class="sp"></span><span style="padding-right:6px"><b style="font:600 22px/26px var(--display)">${fmt(base.CombinedDPS)}</b> <span class="m">${measureName()}</span></span></header><div class="in" style="gap:14px">${socketRow()}${measureLine()}${skillFacts()}<div>${damageShare()}</div>${levelChart()}</div></section>
        ${reserving.length ? panel('Spirit', `<p style="margin-bottom:10px">${over > 0 ? `<span class="no b">Reserva ${fmt(reserved)} e você tem ${fmt(base.Spirit)}.</span> <span class="m">Nem todas ficam ligadas juntas: some até ${fmt(base.Spirit)} e desligue o resto.</span>` : `<b class="b">${fmt(reserved)}</b> <span class="m">de ${fmt(base.Spirit)} em uso</span>`}</p><div class="need" style="--at:${Math.min(1, base.Spirit / Math.max(reserved, 1)) * 100}%">${share(spirit)}${over > 0 ? '<u></u>' : ''}</div>${legend(spirit)}`, { icon: 'k_spirit', color: 'spirit' }) : ''}</div>
        <section class="pan" id="skills">${groups.map(([title, list]) => `<div class="grp">${title}</div>${list.map(skillRow).join('')}`).join('')}</section>
      <div class="stack">${swaps.length ? panel('Trocas que compensam', `<div class="rks">${swaps.map(s => `<button type="button" class="rk" data-swap="${esc(s.from)}|${esc(s.to)}">${swapPic(s.from, s.to)}<div><p><span class="t2 b">${esc(s.to)}</span>${gainText(pct(s.dps, base.CombinedDPS))}</p><small class="m">no lugar de ${esc(s.from)}</small></div></button>`).join('')}</div>`, { icon: 'swap', color: 'ok', id: 'gem-swaps' }) : ''}
        <div class="stack">${D.base.measure === 'none' ? '' : panel('Se você tivesse mais um soquete', '<div id="tests"></div>', { action: seg('sure', [['yes', 'Sempre ativos'], ['no', 'Condicionais']], 'yes') })}${notesPanel()}</div></div></div>`;
  },
  run() {
    onPick('skills', openSkill);
    $$('[data-swap]').forEach(b => { b.onclick = () => { const [from, to] = b.dataset.swap.split('|'); putSwap(from, to); forgetLab(); save(); paintCards(); go('lab'); }; });
    const show = k => {
      const list = D.supports.filter(s => !!D.caveats[s.name] === (k === 'no')).slice(0, 14);
      $('#tests').innerHTML = list.length ? `<p class="m" style="margin-bottom:6px">${k === 'no' ? 'O Path of Building conta estes como sempre ativos. No jogo, dependem de uma condição.' : 'Ganho sem tirar nenhum suporte. Numa troca, desconte o que o atual soma.'}</p>`
        + ranks(list.map(s => ({ icon: gemRing(s, 's'), label: esc(s.name), value: Math.max(0, pct(s.dps, D.base.CombinedDPS)), text: `${sgn(pct(s.dps, D.base.CombinedDPS), 1)}%`, color: k === 'no' ? 'var(--ink3)' : '', tip: tip(s.name, `${fmt(s.dps)} de DPS`, ...D.caveats[s.name] ? [noteText(D.caveats[s.name]).why] : []) }))) + (k === 'no' ? list.map(s => noteRow({ title: s.name, ...D.caveats[s.name], pt: { ...D.caveats[s.name].pt, title: s.name } })).join('') : '') : '<p class="m">Nenhum nesta lista.</p>';
    };
    if ($('#sure')) { show('yes'); onSeg('sure', show); }
  }
};
