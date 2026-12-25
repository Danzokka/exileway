/* o que entrou e saiu do stash em cada sessão, e o livro-caixa com a origem que a pessoa deu */
const LEDGER = { data: null, error: '', league: '' };
const LEDGER_ROWS = 60;
const CATEGORIES = [['farm', 'Farm'], ['sale', 'Venda'], ['purchase', 'Compra'], ['craft', 'Craft'], ['other', 'Outro']];
async function needLedger() {
  if (!TAURI) return;
  try { LEDGER.data = await api.ledger(); LEDGER.error = ''; } catch (e) { LEDGER.data = null; LEDGER.error = errorText(e); }
}
const changeLedger = async change => { LEDGER.data = await api.ledger(change); LEDGER.error = ''; };
/* faz a mudança e pinta de novo a tela que mostra o livro-caixa */
async function editLedger(change) {
  try { await changeLedger(change); } catch (e) { complain(e); return false; }
  if (['session', 'ledger', 'sales'].includes(ROUTE.id)) await route();
  return true;
}

const sameItems = (a, b) => { const names = Object.keys(a); return names.length === Object.keys(b).length && names.every(name => a[name] === b[name]); };
/* a aba é a que tinha, na última contagem, exatamente o que a leitura nova vai trocar */
const tabIdOf = (counts, old) => old ? [...new Map(counts.map(c => [c.tab, c])).values()].find(c => sameItems(c.items, old))?.tab : undefined;
/* guarda a aba inteira e o preço de agora, também do que estava nela antes e pode ter saído */
async function keepCount(items, old, unread) {
  if (!TAURI) return null;
  const at = Date.now(), { league, at: priced } = MARKET.data, byName = MARKET.byName;
  try {
    const { counts } = await api.ledger(), tab = tabIdOf(counts, old) ?? at;
    const names = new Set([items, ...counts.filter(c => c.tab === tab && c.league === league).map(c => c.items)].flatMap(Object.keys));
    const count = { at, tab, league, priced, items, unread }, prices = Object.fromEntries([...names].filter(name => byName.has(name)).map(name => [name, byName.get(name).divine]));
    await changeLedger({ kind: 'count', count, prices });
    return count;
  } catch (e) { complain(e); return null; }
}
const dropCount = ({ at, tab }) => ({ kind: 'drop_count', at, tab });

/* compara a primeira e a última contagem de cada aba entre `from` e `to`; a que só tem uma fica de fora */
function earningsIn({ counts, prices }, [from, to], league) {
  const tabs = new Map();
  counts.filter(c => c.league === league && c.at >= from && c.at < to).forEach(c => tabs.set(c.tab, [...tabs.get(c.tab) || [], c]));
  const all = [...tabs.values()], pairs = all.filter(l => l.length > 1).map(l => [l[0], l.at(-1)]), alone = all.filter(l => l.length === 1).map(l => l[0]);
  const early = pairs.map(p => p[0].priced).sort((a, b) => a - b), late = pairs.map(p => p[1].priced).sort((a, b) => b - a);
  const priced = (name, times) => times.map(at => prices[league]?.[at]?.[name]).find(price => price != null) ?? null;
  const doubt = new Set(pairs.flat().flatMap(c => c.unread)), has = i => name => pairs.reduce((n, p) => n + (p[i].items[name] || 0), 0);
  const lines = [...new Set(pairs.flat().flatMap(c => Object.keys(c.items)))].filter(name => !doubt.has(name)).map(item => {
    const start = has(0)(item), by = has(1)(item) - start, before = priced(item, early), price = priced(item, late);
    return { item, by, price, value: price == null ? null : by * price, moved: !start ? 0 : price == null || before == null ? null : start * (price - before) };
  });
  const sum = list => list.reduce((n, v) => n + v, 0), values = lines.map(l => l.value || 0);
  return {
    pairs, alone, lines, doubt: [...doubt], since: Math.min(...pairs.map(p => p[0].at)), until: Math.max(...pairs.map(p => p[1].at)),
    came: sum(values.filter(v => v > 0)), went: sum(values.filter(v => v < 0)), moved: sum(lines.map(l => l.moved || 0)),
    unpriced: lines.filter(l => l.by && l.price == null).length, unmoved: lines.filter(l => l.moved == null).length
  };
}
/* lançamento criado pela tela Vendas; só ela o muda, para os dois não discordarem */
const isSaleEntry = e => String(e.id).startsWith('sale-');
/* o que ainda não tem origem: a diferença menos o que já foi lançado na mesma sessão.
   uma venda marcada fora do intervalo das contagens pode já estar na última ou não: ela só explica o que entrou, nunca vira uma saída */
function pendingIn(found, entries, [from, to], league) {
  if (!found.pairs.length) return [];
  const told = new Map(), loose = new Map();
  entries.filter(e => e.league === league && e.at >= from && e.at < to).forEach(e => { const sums = isSaleEntry(e) && (e.at <= found.since || e.at > found.until) ? loose : told; sums.set(e.item, (sums.get(e.item) || 0) + e.count); });
  const left = l => { const by = l.by - (told.get(l.item) || 0); return by - Math.min(Math.max(by, 0), loose.get(l.item) || 0); };
  return found.lines.map(l => ({ item: l.item, league, at: found.until, count: left(l), divine: l.price })).filter(l => l.count).sort((a, b) => Math.abs(entryWorth(b)) - Math.abs(entryWorth(a)));
}
const entryWorth = e => (e.divine || 0) * e.count;
function totalsIn(entries) {
  const sum = (list, side) => list.map(entryWorth).filter(v => v * side > 0).reduce((n, v) => n + v, 0);
  const row = list => ({ came: sum(list, 1), went: sum(list, -1) });
  return { ...row(entries), unpriced: entries.filter(e => e.divine == null).length, by: CATEGORIES.map(([key, name]) => { const list = entries.filter(e => e.category === key); return { name, times: list.length, ...row(list) }; }).filter(c => c.times) };
}

/* o saldo somado no fim de cada dia com lançamento, do primeiro ao último */
function balanceByDay(entries) {
  const days = new Map(); let sum = 0;
  [...entries].sort((a, b) => a.at - b.at).forEach(e => { sum += entryWorth(e); days.set(new Date(e.at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), sum); });
  return [...days].map(([day, value]) => ({ day, value }));
}

/* texto de fora que começa com um destes sinais viraria fórmula na planilha */
const csvText = text => `"${String(text).replace(/^(?=\s*[=+\-@])/, "'").replace(/"/g, '""')}"`;
const csvNumber = n => n == null ? '' : n.toLocaleString('pt-BR', { useGrouping: false, maximumFractionDigits: 8 });
function ledgerCsv(entries) {
  const names = Object.fromEntries(CATEGORIES), rows = entries.map(e => { const at = new Date(e.at); return [at.toLocaleDateString('sv'), at.toLocaleTimeString('sv'), csvText(e.league), csvText(e.item), csvNumber(e.count), csvNumber(e.divine), csvNumber(e.divine == null ? null : entryWorth(e)), names[e.category]].join(';'); });
  // a marca no começo faz o Excel ler os acentos
  return `\ufeff${['Data;Hora;Liga;Item;Quantidade;Preço em divine;Valor em divine;Categoria', ...rows].join('\r\n')}\r\n`;
}

const inDivine = n => `${n > 0 ? '+' : n < 0 ? '−' : ''}${exact(Math.abs(n))} div`;
const netHtml = n => `<span class="${n > 0 ? 'ok' : n < 0 ? 'no' : 'd'}">${inDivine(n)}</span>`;
const itemPicOf = name => quotePic(MARKET.byName?.get(name));
/* a aba não tem nome, então vale o que mais vale nela */
function tabTitle({ items, league, priced }) {
  const price = LEDGER.data.prices[league]?.[priced] || {}, names = Object.keys(items).sort((a, b) => (price[b] || 0) * items[b] - (price[a] || 0) * items[a]);
  return `aba com ${esc(LIST.format(names.length > 2 ? [...names.slice(0, 2), `mais ${names.length - 2}`] : names))}`;
}
const spanOf = s => [s.start, SESSIONS.list[SESSIONS.list.indexOf(s) - 1]?.start ?? Infinity];
const moveRow = (item, count, divine, end = '', note = '') => `<div class="li mov">${itemPicOf(item)}<span class="t2"><b class="b">${esc(item)}</b> <span class="m">${sgn(count)}${note}</span></span><span class="r">${divine == null ? '<span class="d">sem preço</span>' : netHtml(divine * count)}</span>${end}</div>`;

/* o painel da tela Sessão */
function earningsHtml(s) {
  if (!LEDGER.data) return panel('Ganho', `<p class="m">${esc(LEDGER.error)} O app não troca o que está guardado.</p>`);
  const span = spanOf(s), counts = LEDGER.data.counts.filter(c => c.at >= span[0] && c.at < span[1]), league = counts.at(-1)?.league;
  const read = button('Ler uma aba', { icon: 'import', data: 'data-go="stash"' });
  if (!counts.length) return panel('Ganho', '<p class="m">Leia as abas do stash quando começar a jogar e de novo quando parar. O app compara só as que você ler nas duas vezes.</p>', { action: read });
  const e = earningsIn(LEDGER.data, span, league), left = pendingIn(e, LEDGER.data.entries, span, league).length, hours = Math.min(s.time, e.until - e.since) / HOUR;
  const fact = (label, value) => `<div><span class="m">${label}</span><b>${value}</b></div>`, side = by => e.lines.filter(l => l.by * by > 0).sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).map(l => moveRow(l.item, l.by, l.price)).join('');
  const notes = [
    e.alone.length && `${plural(e.alone.length, 'aba ficou', 'abas ficaram')} fora da conta, com uma contagem só: ${LIST.format(e.alone.map(tabTitle))}.`,
    e.doubt.length && `Fora da conta, porque a leitura ficou sem nome: ${esc(LIST.format(e.doubt))}.`,
    e.unpriced && `${plural(e.unpriced, 'item sem preço ficou', 'itens sem preço ficaram')} fora dos valores.`,
    e.unmoved && `${plural(e.unmoved, 'item ficou', 'itens ficaram')} fora da mudança de preço, sem preço em uma das contagens.`
  ].filter(Boolean).map(text => tag('warn', text, 'wa')).join('');
  const facts = e.pairs.length ? `<div class="sesf">${fact('Entrou', inDivine(e.came))}${fact('Saiu', inDivine(e.went))}${fact('Saldo', inDivine(e.came + e.went))}${fact('Saldo por hora', hours > 0 ? inDivine((e.came + e.went) / hours) : '—')}</div>
    <p class="m">Entre ${hourOf(e.since)} e ${hourOf(e.until)}, em ${plural(e.pairs.length, 'aba')}. À parte, a mudança de preço do que já estava guardado: <b class="b">${inDivine(e.moved)}</b>.</p>` : '<p class="m">Falta contar de novo no fim da sessão.</p>';
  const rows = [...counts].reverse().map(c => `<div class="li sesr"><span class="t2">${tabTitle(c)} <span class="m">às ${hourOf(c.at)}${c.league === league ? '' : `, ${esc(c.league)}`}</span></span>${button('', { icon: 'x', kind: 'gh', name: `Tirar a contagem das ${hourOf(c.at)}`, data: `data-uncount="${c.at}"` })}</div>`).join('');
  return `<div class="stack" id="earned">${panel('Ganho', `${facts}${notes ? `<div class="note">${notes}</div>` : ''}`, { action: `${left ? button(`Dizer a origem de ${plural(left, 'item', 'itens')}`, { kind: 'pri', data: 'data-go="ledger"' }) : ''}${read}` })}
    <div class="row sess">${e.pairs.length ? panel('Entrou e saiu', side(1) + side(-1) || '<div class="in"><p class="m">Nada mudou entre as duas contagens.</p></div>', { flush: true }) : ''}${panel('Contagens', rows, { flush: true })}</div></div>`;
}
function runEarnings() {
  $('#earned')?.addEventListener('click', async e => {
    const b = e.target.closest('[data-uncount]'), count = b && LEDGER.data.counts.find(c => c.at === +b.dataset.uncount); if (!count) return;
    if (await editLedger(dropCount(count))) say({ icon: glyph('trash'), text: `Contagem das ${hourOf(count.at)} tirada`, value: 'Desfazer', run: () => editLedger({ kind: 'count', count, prices: {} }) });
  });
}

const ledgerLeagues = () => [...new Set([...LEDGER.data?.counts || [], ...LEDGER.data?.entries || []].map(x => x.league))];
const ledgerLeague = () => { const all = ledgerLeagues(); return [LEDGER.league, D.char.league].find(l => all.includes(l)) || all.at(-1) || ''; };
const leagueOptions = () => ledgerLeagues().map(l => [l, l]);
/* as sessões com algo sem origem, da mais nova para a mais velha */
const asking = league => SESSIONS.list.map(s => ({ s, list: pendingIn(earningsIn(LEDGER.data, spanOf(s), league), LEDGER.data.entries, spanOf(s), league) })).filter(a => a.list.length);
let ledgerShown = LEDGER_ROWS;
const entryRow = (e, i) => moveRow(e.item, e.count, e.divine, `<span class="m">${new Date(e.at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}, ${hourOf(e.at)}</span>${isSaleEntry(e) ? button('Ver venda', { data: `data-go="sales/${esc(e.id.slice(5))}"` }) : `${select(`cat-${i}`, CATEGORIES, e.category, { label: `Categoria de ${esc(e.item)}` })}${button('', { icon: 'x', kind: 'gh', name: `Tirar ${esc(e.item)}`, data: `data-unpost="${esc(e.id)}"` })}`}`, isSaleEntry(e) ? ` por ${esc(saleById(e.id.slice(5))?.name || 'item vendido')}` : '');
const entriesIn = league => LEDGER.data.entries.filter(e => e.league === league).reverse();
PAGES.ledger = {
  title: 'Livro-caixa', need: () => Promise.all([needSessions(), needLedger()]),
  top: () => `<span class="m t2">${LEDGER.data?.entries.length ? 'valores em divine, no preço da hora de cada contagem ou venda' : ''}</span><span class="sp"></span>${ledgerLeagues().length > 1 ? select('ledger-league', leagueOptions(), ledgerLeague(), { label: 'Liga' }) : ''}${LEDGER.data?.entries.length ? button('Exportar CSV', { icon: 'import', data: 'id="ledger-csv"' }) : ''}`,
  html() {
    if (!TAURI) return empty('Abra pelo aplicativo', 'O livro-caixa só existe no app instalado.');
    if (!LEDGER.data) return empty('Não deu para abrir o livro-caixa', `${esc(LEDGER.error)} O app não troca o que está guardado.`);
    const league = ledgerLeague(), entries = entriesIn(league), asked = asking(league), t = totalsIn(entries);
    const lost = SESSIONS.list.length ? '' : `<section class="gnote">${navIcon('session')}<span><b>O app ainda não sabe quando você jogou</b><small>Sem as sessões, ele não compara o começo com o fim.</small></span><div class="acts">${button('Abrir Sessão', { data: 'data-go="session"' })}</div></section>`;
    if (!entries.length && !asked.length) return lost || empty('Nada para lançar ainda', 'Leia as abas do stash quando começar a jogar e de novo quando parar. O que entrou e saiu aparece aqui.', button('Ler uma aba', { icon: 'import', kind: 'pri', data: 'data-go="stash"' }));
    const questions = asked.map(({ s, list }) => panel(`De onde veio? <span class="m">${sessionName(s)}</span>`, list.map((l, i) => moveRow(l.item, l.count, l.divine, button(l.count > 0 ? 'Entrou por' : 'Saiu por', { icon: 'down', name: `Origem de ${esc(l.item)}`, data: `data-ask="${s.start}|${i}" aria-haspopup="listbox"` }))).join(''), { flush: true, action: [[1, 'Tudo que entrou'], [-1, 'Tudo que saiu']].filter(([side]) => list.filter(l => l.count * side > 0).length > 1).map(([side, label]) => button(label, { icon: 'down', kind: 'gh', data: `data-ask="${s.start}|${side > 0 ? 'in' : 'out'}" aria-haspopup="listbox"` })).join('') })).join('');
    const line = (name, c) => `<tr><th scope="row">${name}</th><td>${netHtml(c.came)}</td><td>${netHtml(c.went)}</td><td>${netHtml(c.came + c.went)}</td></tr>`;
    return `${lost}<div class="row stk" id="ledger" style="grid-template-columns:minmax(0,1fr) 420px;align-items:start"><div class="stack">${questions}${balanceByDay(entries).length > 1 ? panel('Saldo somado, dia a dia', '<div class="plot" id="balance-plot"></div>') : ''}${entries.length ? panel('Lançamentos', `${entries.slice(0, ledgerShown).map(entryRow).join('')}${entries.length > ledgerShown ? `<div class="li" style="justify-items:center">${button(`Mostrar mais ${fmt(Math.min(LEDGER_ROWS, entries.length - ledgerShown))}`, { kind: 'gh', data: 'data-more' })}</div>` : ''}`, { flush: true }) : ''}</div>
      ${panel('Por categoria', entries.length ? `<table class="pastn"><thead><tr><th scope="col">Categoria</th><th scope="col">Entrou</th><th scope="col">Saiu</th><th scope="col">Saldo</th></tr></thead><tbody>${t.by.map(c => line(c.name, c)).join('')}${line('Total', t)}</tbody></table>${t.unpriced ? `<div class="note">${tag('warn', `${plural(t.unpriced, 'lançamento sem preço ficou', 'lançamentos sem preço ficaram')} fora do total.`, 'wa')}</div>` : ''}` : '<p class="m">Os totais aparecem quando você disser de onde veio cada item.</p>')}</div>`;
  },
  run() {
    if (ledgerLeagues().length > 1) onSelect('ledger-league', leagueOptions(), league => { LEDGER.league = league; ledgerShown = LEDGER_ROWS; route(); });
    $('#ledger-csv')?.addEventListener('click', async () => { try { say({ icon: glyph('check'), text: `Planilha salva em ${await api.exportLedger(ledgerCsv(LEDGER.data.entries))}` }); } catch (e) { complain(e); } });
    const box = $('#ledger'); if (!box) return;
    const league = ledgerLeague(), entries = entriesIn(league), asked = asking(league);
    entries.slice(0, ledgerShown).forEach((e, i) => isSaleEntry(e) || onSelect(`cat-${i}`, CATEGORIES, category => editLedger({ kind: 'put', entries: [{ ...e, category }] })));
    if ($('#balance-plot')) { const days = balanceByDay(entries); lineChart('balance-plot', { labels: days.map(d => d.day), values: days.map(d => d.value), format: v => fmt(v, 1), tip: i => [days[i].day, [inDivine(days[i].value)]] }); }
    const next = () => ($('[data-ask]') || $('#page')).focus();
    const post = async (list, category) => {
      const fresh = list.map((l, i) => ({ ...l, id: `${Date.now()}-${i}`, category }));
      if (!await editLedger({ kind: 'put', entries: fresh })) return;
      next(); say({ icon: glyph('check'), text: `${plural(fresh.length, 'item lançado', 'itens lançados')} como ${Object.fromEntries(CATEGORIES)[category]}`, value: 'Desfazer', run: () => editLedger({ kind: 'drop', ids: fresh.map(e => e.id) }) });
    };
    box.addEventListener('click', async e => {
      const ask = e.target.closest('[data-ask]'), out = e.target.closest('[data-unpost]');
      if (e.target.closest('[data-more]')) { ledgerShown += LEDGER_ROWS; route(); }
      else if (ask) {
        const [start, which] = ask.dataset.ask.split('|'), { list } = asked.find(a => a.s.start === +start);
        openMenu(ask, CATEGORIES, { width: 160, pick: category => post(which === 'in' ? list.filter(l => l.count > 0) : which === 'out' ? list.filter(l => l.count < 0) : [list[which]], category) });
      } else if (out) {
        const gone = entries.find(x => x.id === out.dataset.unpost);
        if (await editLedger({ kind: 'drop', ids: [gone.id] })) say({ icon: glyph('trash'), text: `${gone.item} saiu do livro-caixa`, value: 'Desfazer', run: () => editLedger({ kind: 'put', entries: [gone] }) });
      }
    });
  }
};
