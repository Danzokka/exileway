const DOLL = { 'Weapon 1': [0, 0, 2, 4], 'Weapon 2': [6, 0, 2, 4], Helmet: [3, 0, 2, 2], 'Body Armour': [3, 2, 2, 3], Amulet: [5, 1, 1, 1], 'Ring 1': [2, 3, 1, 1], 'Ring 2': [5, 3, 1, 1], Gloves: [1, 4, 2, 2], Boots: [5, 4, 2, 2], Belt: [3, 5, 2, 1], 'Flask 1': [1, 6, 1, 2], 'Flask 2': [6, 6, 1, 2], 'Charm 1': [2.5, 6, 1, 1], 'Charm 2': [3.5, 6, 1, 1], 'Charm 3': [4.5, 6, 1, 1] };
const LENSES = () => [['CombinedDPS', 'DPS'], ['TotalEHP', tr('common.ehp')]];
const swapped = slot => state.wset === 2 && slot.startsWith('Weapon') ? `${slot} Swap` : slot;
const held = (item, stat) => Math.max(0, -(item?.drop?.[stat] || 0));
const holdsText = item => item.drop ? `<div class="vals"><span style="--k:var(--ac)">${glyph('k_dps')}${tr('character.holds_dps', { amount: fmt(held(item, 'CombinedDPS')) })}</span><span style="--k:var(--plain)">${glyph('k_ehp')}${tr('character.holds_ehp', { amount: fmt(held(item, 'TotalEHP')) })}</span></div>` : '';

function openGear(slot) {
  const item = D.gear[slot];
  if (!item) return openSide(slotName(slot), `<div class="void"><p>${tr('character.nothing_worn')}</p>${button(tr('character.find_on_trade'), { icon: 'ext', data: 'data-find' })}</div>`), wireGear(slot);
  openSide(slotName(slot), itemSheet(item, { extra: holdsText(item), actions: outLink(item.trade, tr('character.similar')) }));
  wireGear(slot);
}
function wireGear(slot) {
  const find = $('#side [data-find]');
  if (find) { find.hidden = !SEARCH_SLOTS.includes(slot); find.onclick = () => { state.search.slot = slot; save(); go('upgrades', 'search'); }; }
}

function dollPiece(slot) {
  const at = swapped(slot), item = D.gear[at], [x, y, w, h] = DOLL[slot];
  const place = `left:calc(var(--c)*${x} + 2px);top:calc(var(--c)*${y} + 2px);width:calc(var(--c)*${w} - 4px);height:calc(var(--c)*${h} - 4px)`;
  if (!item) return `<button type="button" data-i="${at}" aria-pressed="false" aria-label="${esc(tr('character.slot_empty', { slot: slotName(at) }))}" style="${place}"><span class="void">${w * h > 1 ? esc(slotName(at)) : ''}</span></button>`;
  const runes = detailOf(item).runes, quality = +item.quality;
  return `<button type="button" data-i="${at}" aria-pressed="false" aria-label="${esc(`${slotName(at)}: ${item.name}`)}" style="${place}">${itemPic(item.name, item.base)}${quality && w * h > 1 ? `<span class="q">+${quality}%</span>` : ''}<span class="v"></span><i></i>${runes.length ? `<span class="sock" style="--n:${runes.length > 1 ? 2 : 1}">${runes.map(r => `<span>${picture(artOf('items', r.name)) || glyph('m_dot')}</span>`).join('')}</span>` : ''}</button>`;
}

const gemRing = (g, size = '', extra = '') => `<span class="gm ${size} c${esc(g.color || '')}">${gemPic(g.name)}${extra}</span>`;
const supportWorth = name => { const w = D.without.find(x => x.name === name); return w ? Math.round(D.base.CombinedDPS - w.dps) : 0; };
/* each support of the main skill with what it adds */
const socketRow = () => {
  const supports = mainGroup().gems.slice(1);
  return supports.length ? `<div class="scks">${supports.map(g => { const by = supportWorth(g.name); return `<div class="sck"${by ? '' : ` data-tip="${esc(tip(g.name, tr('character.support_unseen'), tr('character.support_unseen_note')))}"`}>${gemRing(g)}<span>${esc(g.name)}</span><b class="${by < 0 ? 'no' : by ? '' : 'd'}">${by ? sgn(by) : tr('character.no_dps')}</b></div>`; }).join('')}</div>` : `<p class="m">${tr('character.no_supports')}</p>`;
};
const skillFacts = () => {
  const b = D.base, rate = tr(mainGem().kind === 'attack' ? 'character.attacks' : 'character.uses');
  return `<div class="nums">${[['k_dps', 'ac', b.AverageDamage, fmt(b.AverageDamage), tr('character.per_hit')], ['m_speed', 'plain', b.Speed, fmt(b.Speed, 2), rate], ['k_crit', 'crit', b.CritChance, `${fmt(b.CritChance, 1)}%`, tr('character.crit_chance')], ['k_crit', 'crit', b.CritMultiplier, `${fmt(b.CritMultiplier * 100)}%`, tr('character.crit_damage')], ['m_mana', 'mana', b.ManaCost, fmt(b.ManaCost), tr('character.mana')]].filter(f => f[2] > 0).map(([icon, color, , v, l]) => `<span>${tinted(icon, color)}<b>${v}</b>${l}</span>`).join('')}</div>`;
};
/* qual dano o número conta, e o aviso quando não há nenhum */
const measureLine = () => measureText() ? `<p class="m">${esc(measureText())}</p>` : '';
const noDamage = (action = '') => D.base.measure === 'none' ? `<div class="gnote">${glyph('warn')}<span><b>${tr('character.no_damage', { gem: esc(mainGem().name) })}</b><small>${tr('character.no_damage_note', { reason: esc(noDamageReason(D.base.disabled)) })}${D.groups.length > 1 ? ` ${tr('character.pick_other')}` : ''}</small></span>${D.groups.length > 1 ? action : ''}</div>` : '';
const damageShare = () => {
  const parts = DAMAGES().map(([k, l, c]) => ({ value: D.base.damage?.[k] || 0, color: color(c), label: l })).filter(p => p.value > 0).sort((a, b) => b.value - a.value), all = parts.reduce((n, p) => n + p.value, 0);
  return parts.length ? share(parts) + legend(parts.map(p => ({ ...p, text: `${fmt(p.value / all * 100, p.value / all < .1 ? 1 : 0)}%` }))) : '';
};
const gemLevelColumns = () => columns(D.gemLevels.map(g => ({ label: g.level, value: g.dps, text: fmt(g.dps), tone: g.level === mainGem().level ? 'on' : '', tip: tip(tr('character.level', { level: g.level }), tr('common.of_dps', { amount: fmt(g.dps) }), `${sgn(pct(g.dps, D.base.CombinedDPS), 1)}%`) })));

const levelChart = () => D.base.measure === 'none' ? '' : `<div class="lvls"><p class="m">${tr('character.by_level', { measure: measureName() })}</p>${gemLevelColumns()}</div>`;

/* one line per stat that a step changes */
const stepGain = (now, before) => {
  const by = k => Math.round(now[k] - before[k]), stats = ['CombinedDPS', 'SpiritUnreserved', 'TotalEHP'].filter(by).slice(0, 2);
  return `<span class="gains">${stats.map(k => gainCell(k, by(k), k === 'SpiritUnreserved' ? {} : { text: `${sgn(pct(now[k], before[k]), 1)}%` })).join('')}</span>`;
};
const alertTags = list => list.map(a => tag(a.icon, a.text, 'wa')).join('');

const STAT_IDS = ['CombinedDPS', 'TotalEHP', 'Life', 'EnergyShield', 'SpiritUnreserved'];
PAGES.character = {
  top: () => `<span class="m t2">${tr('character.summary', { name: esc(D.char.asc || D.char.class), level: D.char.level, ago: ago(D.modified) })}</span><span class="sp"></span>${button(tr('common.update'), { icon: 'refresh', kind: 'gh', data: 'data-recalc' })}`,
  html: () => `<section id="game-note" class="gnote" role="status" hidden></section><section class="vit"><div class="vdps"><span class="lab">${tinted('k_dps', 'ac')}<span class="t2">${tr('character.measure_with', { measure: measureName(), skill: esc(mainGem().name) })}</span></span><b id="st-CombinedDPS"></b><span id="st-by"></span>${fightLine()}</div>
      ${D.path.length ? '<div class="plot" id="path"></div>' : '<span></span>'}
      <div class="pools"><div class="pool">${tinted('k_life', 'life')}<span class="lab">${tr(D.base.EnergyShield ? 'character.pool_both' : 'character.pool_life', { life: '<b class="b" id="st-Life"></b>', shield: '<b class="b" id="st-EnergyShield"></b>' })}${D.base.EnergyShield ? '' : '<b id="st-EnergyShield" hidden></b>'}</span><b></b><div class="stk2" id="st-pool"></div></div>
        <div class="pool" data-tip="${esc(tr('character.ehp_tip'))}">${tinted('k_ehp', 'plain')}<span class="m">${tr('common.ehp')}</span><b id="st-TotalEHP"></b></div>
        <div class="pool" data-tip="${esc(tr('character.spirit_tip'))}">${tinted('k_spirit', 'spirit')}<span class="m">${tr('character.spirit_reserved')}</span><b>${tr('character.spirit_of', { used: '<span id="st-Spirit"></span>', all: '<span id="st-SpiritAll"></span>' })}</b><span id="st-spirit-bar" style="grid-column:2/-1"></span></div></div></section>
    ${noDamage(button(tr('character.choose_skill'), { data: 'data-go="gems"' }))}<div class="acts" id="alerts" role="status"></div>
    <div class="row worn">${panel(tr('nav.gear'), `<div class="doll" id="doll"></div><p class="m" id="lens-note" style="margin-top:8px;text-align:center"></p>`, { action: `${D.gear['Weapon 1 Swap'] ? seg('wset', [['1', 'I'], ['2', 'II']], String(state.wset)) : ''}${seg('lens', LENSES(), state.lens)}`, id: 'worn-pan' })}
        ${panel(tr('character.defence'), '<div id="resists"></div><div class="at3" id="attrs"></div>', { id: 'defence-pan' })}
      ${panel(tr('character.improve'), D.path.length ? '<div id="steps"></div>' : empty(tr('character.nothing_free'), tr('character.nothing_free_note'), button(tr('shell.find_buy'), { data: 'data-go="upgrades/search"' })), { flush: true, icon: 'k_up', color: 'ok', action: button(tr('character.full_queue'), { kind: 'gh', data: 'data-go="upgrades"' }), id: 'next-pan' })}
        <section class="pan" id="skill-pan"><header>${gemPic(mainGem().name)}<h2>${esc(mainGem().name)}</h2><span class="m">${tr('common.level_n', { level: mainGem().level })}</span><span class="sp"></span>${button(tr('character.test_swaps'), { icon: 'swap', kind: 'gh', data: 'data-go="lab"' })}</header>
          <div class="in" style="gap:16px">${socketRow()}${measureLine()}${skillFacts()}<div>${damageShare()}</div>${levelChart()}</div></section></div>`,
  run() {
    const doll = $('#doll');
    paintGame(); $('#game-note').onclick = onGame;
    const light = () => {
      $('#lens-note').textContent = tr(`character.lens_${state.lens}`);
      $$('button', doll).forEach(b => {
        const item = D.gear[b.dataset.i], bar = $('i', b), note = $('.v', b); if (!bar) return;
        const part = held(item, state.lens) / (D.base[state.lens] || 1);
        bar.style.setProperty('--f', Math.min(1, part)); note.textContent = part >= .005 ? `${fmt(part * 100)}%` : ''; note.hidden = !note.textContent;
      });
    };
    if (!LENSES().some(l => l[0] === state.lens)) state.lens = 'CombinedDPS';
    const dress = () => { doll.innerHTML = Object.keys(DOLL).map(dollPiece).join(''); light(); };
    const open = slot => { $$('button', doll).forEach(b => b.setAttribute('aria-pressed', b.dataset.i === slot)); openGear(slot); };
    dress();
    if ($('#wset')) onSeg('wset', k => { state.wset = +k; save(); dress(); });
    onSeg('lens', k => { state.lens = k; save(); light(); });
    doll.onclick = e => { const b = e.target.closest('button'); if (b) open(b.dataset.i); };
    doll.onpointermove = e => {
      const runes = detailOf(D.gear[e.target.closest('button')?.dataset.i] || {}).runes;
      if (runes.length) showTip(e, `<b>${tr('character.runes', { n: runes.length })}</b>${runes.map(runeRow).join('')}`); else hideTip();
    };
    doll.onpointerleave = hideTip;

    const points = [{ ...D.base, title: tr('character.today') }, ...D.path.map(p => ({ ...p, ...actionText(D.actions[p.action]) }))];
    let shown = Object.fromEntries(STAT_IDS.map(k => [k, 0])), step = -1, chart;
    $('#resists').innerHTML = DAMAGES().map(([k, l, c]) => `<div class="dfr">${tinted(`m_${c}`, c)}<span>${l}</span>${k === 'Physical' ? `<span class="m t2">${tr('character.by_armour')}</span><span></span>` : `${meter(0, { color: color(c), mark: RESIST_CAP / 80 })}<b></b>`}<small data-tip="${esc(tip(tr(`character.hit_${k}`), tr('character.hit_tip')))}">${tr('character.hit', { amount: `<b data-hit="${k}"></b>` })}</small></div>`).join('');
    /* the path does not carry the biggest hits, so each step asks the engine once */
    const hits = [D.maxhit[D.char.level] || D.base];
    const paintHits = async i => {
      const put = of => $$('#resists [data-hit]').forEach(b => { b.textContent = of ? fmt(of[`${b.dataset.hit}MaximumHitTaken`]) : '…'; });
      put(hits[i]); if (hits[i]) return;
      try { [hits[i]] = await api.calc([scenarioJob(D.path.slice(0, i).map(p => D.actions[p.action].apply).filter(Boolean))]); } catch { return; }
      if (step === i) put(hits[i]);
    };
    const walk = i => {
      const now = points[i], from = { ...shown }, put = (id, v) => { $(`#st-${id}`).textContent = fmt(v); }; step = i;
      if (chart) { chart.on = i; chart.draw(); } paintHits(i);
      roll(0, 1, k => {
        if (step !== i || !$('#st-Life')) return;
        STAT_IDS.forEach(s => { shown[s] = from[s] + (now[s] - from[s]) * k; }); ['CombinedDPS', 'TotalEHP', 'Life', 'EnergyShield'].forEach(s => put(s, shown[s]));
      });
      // Path of Building gives the free Spirit of each step; what is reserved comes from the skills still on
      const reserved = D.base.Spirit - D.base.SpiritUnreserved - D.path.slice(0, i).reduce((n, p) => n + (D.actions[p.action].reserved || 0), 0), all = reserved + now.SpiritUnreserved;
      put('Spirit', reserved); put('SpiritAll', all); $('#st-Spirit').className = reserved > all ? 'no' : '';
      $('#st-spirit-bar').innerHTML = meter(reserved / Math.max(reserved, all, 1), { color: reserved > all ? 'var(--no)' : 'var(--spirit)', mark: reserved > all ? all / reserved : null });
      $('#st-pool').innerHTML = `<i style="--w:${now.Life};--c:var(--life)"></i>${now.EnergyShield ? `<i style="--w:${now.EnergyShield};--c:var(--es)"></i>` : ''}`;
      $('#st-by').innerHTML = i ? tr('character.over_today', { change: signed(pct(now.CombinedDPS, D.base.CombinedDPS), 1, '%') }) : '';
      $$('#worn-pan,#skill-pan').forEach(p => { p.classList.toggle('past', i > 0); p.style.setProperty('--note', JSON.stringify(tr('character.today_values'))); });
      const wrong = alertTags(alerts(now));
      $('#alerts').innerHTML = `${i ? `${tag('k_clock', tr('character.simulating', { step: esc(now.title) }), '')}${button(tr('character.back_today'), { kind: 'gh', data: 'data-today' })}` : ''}${wrong || tag('k_check', tr('character.all_fine'), 'ok')}`;
      $('#alerts [data-today]')?.addEventListener('click', () => { walk(0); $('#steps .li')?.focus(); });
      $$('#steps .li').forEach((b, j) => { b.setAttribute('aria-pressed', j === i); $('.stepn', b)?.classList.toggle('on', j <= i); });
      $$('#resists .meter').forEach((bar, j) => { const v = now[`${ELEMENTS()[j][0]}Resist`], b = bar.nextElementSibling; bar.style.setProperty('--f', Math.max(0, Math.min(1, v / 80))); b.textContent = `${fmt(v)}%`; b.className = v < RESIST_CAP ? 'no' : ''; });
      $('#attrs').innerHTML = ATTR().map(([k, l, c, icon]) => { const have = now[k], need = now[`Req${k}`]; return `<div data-tip="${esc(tip(l, tr('character.you_have', { amount: fmt(have) }), tr('character.gear_needs', { amount: fmt(need) })))}">${tinted(icon, c)}<b class="${have < need ? 'no' : ''}">${fmt(have)}</b><small>${tr('character.attribute_need', { name: k === 'Int' ? tr('character.int_short') : l, need: fmt(need) })}</small></div>`; }).join('');
    };
    if (D.path.length) {
      $('#steps').innerHTML = points.map((p, i) => {
        if (!i) return `<button type="button" class="li" data-i="0" style="min-height:44px"><span class="stepn"></span><span class="big">${glyph('k_clock')}</span><span class="tx"><b>${esc(p.title)}</b></span><span class="r b">${fmt(p.CombinedDPS)}</span></button>`;
        const a = D.actions[p.action], where = isCheck(a) ? tag('computer', tr('character.check_pob')) : `<span class="m">${esc(p.cost)}</span>`;
        return `<button type="button" class="li" data-i="${i}" data-tip="${esc(p.why || '')}"><span class="stepn">${i}</span>${actionIcon(a)}<span class="tx"><b>${esc(p.title)}</b><small>${where}${reqTags({ ...p, ...(a.missing ? {} : { ReqStr: 0, ReqDex: 0, ReqInt: 0 }) })}</small></span>${stepGain(p, points[i - 1])}</button>`;
      }).join('');
      chart = lineChart('path', { labels: points.map((_, i) => i ? String(i) : points[0].title), values: points.map(p => p.CombinedDPS), on: 0, pick: walk, tip: i => [points[i].title, [tr('common.of_dps', { amount: fmt(points[i].CombinedDPS) }), tr('character.of_ehp', { amount: fmt(points[i].TotalEHP) })]] });
      $('#steps').onclick = e => { const b = e.target.closest('.li'); if (b) walk(+b.dataset.i); };
    }
    walk(0);
  }
};
