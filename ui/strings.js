/* Portuguese for the codes and names that come from Rust; the screens write the rest */
const SLOT_NAMES = { 'Weapon 1': 'Arma principal', 'Weapon 2': 'Secundária', 'Weapon 1 Swap': 'Arma principal II', 'Weapon 2 Swap': 'Secundária II', Helmet: 'Elmo', 'Body Armour': 'Corpo', Gloves: 'Luvas', Boots: 'Botas', Amulet: 'Amuleto', 'Ring 1': 'Anel 1', 'Ring 2': 'Anel 2', 'Ring 3': 'Anel 3', Belt: 'Cinto', Jewel: 'Jewel', 'Flask 1': 'Frasco 1', 'Flask 2': 'Frasco 2', 'Charm 1': 'Charm 1', 'Charm 2': 'Charm 2', 'Charm 3': 'Charm 3' };
const ATTRIBUTE_NAMES = { Str: 'força', Dex: 'destreza', Int: 'inteligência' };
const ORIGIN_NAMES = { fractured: 'fraturado', desecrated: 'profanado', crafted: 'da bancada' };
const TAG_NAMES = { keep: 'Guardar', sell: 'Vender', other_character: 'Outro personagem' };
/* mods que o Path of Building não entende, e que o ganho mostrado não conta */
const ignoredText = item => item.skipped?.length ? `${item.skipped.length} ${item.skipped.length === 1 ? 'mod fora da conta' : 'mods fora da conta'}` : '';
const tagName = name => TAG_NAMES[name] || name;
const slotName = slot => SLOT_NAMES[slot] || (/^Jewel /.test(slot) ? 'Jewel' : slot);
const stageName = name => name === 'own' ? 'Seu personagem' : name.replace('Act ', 'Ato ').replace('Level', 'nível').replace('Early maps', 'Primeiros mapas');
const sourceName = source => source === 'tree_and_class' ? 'Árvore e classe' : source;
const keyLabel = key => key.replace(/Key|Digit/g, '').split('+').join(' + ');

const PART_NAMES = { first_swap: 'a primeira troca de suporte', quest_rewards: 'as recompensas de quest marcadas', capped_resists: 'as resistências em 75%', skills_off: 'as skills fora da build desligadas' };
const EFFECT_NAMES = { CombinedDPS: 'DPS', TotalEHP: 'Vida efetiva', SpiritUnreserved: 'Spirit livre', Resists: 'Resistências' };
const resistsText = values => values.map(v => fmt(v)).join(' / ');

/* o que o número principal conta, quando não é dano por segundo comum */
const MEASURES = {
  dot: 'É dano por tempo: o Path of Building soma o que o alvo sofre por segundo.',
  use: 'É o dano de cada uso, e não por segundo: o Path of Building não calcula o ritmo desta skill.',
  totem: 'É o dano de um totem ou balista. Com mais de um em campo, o total é maior.',
  minion: 'É o dano de um minion. Com mais de um em campo, o total é maior.'
};
const measureName = (measure = D.base.measure) => measure === 'use' ? 'Dano por uso' : 'DPS';
const measureText = () => [MEASURES[D.base.measure], D.base.part && `Parte medida: ${D.base.part}.`].filter(Boolean).join(' ');
const noDamageReason = reason => /weapon/i.test(reason) ? 'A arma equipada não serve para ela.' : reason ? `O Path of Building diz: ${reason}.` : 'Pode ser uma aura, uma marca ou um buff que veio de um item.';

/* a anotação em português; o resto dela é para o assistente */
const noteText = n => ({ title: n.title, why: n.why, effects: n.effects?.map(effectText), ...n.pt });

const ACTIONS = {
  quest_rewards: a => ({
    title: `Você já fez estas ${a.count} quests?`,
    why: 'Elas dão Spirit, vida e resistência, e estão desmarcadas no seu build. Se já fez, marque em Path of Building, aba Config, e recalcule. No jogo nada muda.'
  }),
  note: noteText,
  cap_resists: a => ({
    title: `Fechar as resistências com ${LIST.format(a.pieces.map(p => slotName(p.slot).toLowerCase()))}`,
    why: `${LIST.format(a.pieces.map(p => p.name))} são as peças que menos seguram DPS e vida efetiva hoje.`
  }),
  swap_support: a => ({
    title: `Trocar ${a.from} por ${a.to}`,
    why: [`${a.worth > 1 ? `Dos suportes que somam dano, o ${a.from} é o que menos soma: ${fmt(a.worth)} de DPS` : `O ${a.from} não soma DPS`}. O ${a.to} foi o melhor dos ${a.tried} testados no lugar.`,
      ...Object.entries(a.missing).map(([k, v]) => `Falta ${fmt(v)} de ${ATTRIBUTE_NAMES[k]}.`)].join(' ')
  }),
  raise_gem: a => ({
    title: `Subir o ${a.gem} do ${a.from} ao ${a.to}`,
    why: `O ${a.to} já cabe no seu nível ${a.characterLevel} e nos seus atributos.`
  }),
  disable_skill: a => ({
    title: a.after ? `Desligar o ${a.gem}, só depois do ${a.after}` : `Desligar o ${a.gem}`,
    why: `Não está na build que você segue e reserva ${fmt(a.reserved)} de Spirit.`
  })
};
const COSTS = {
  free: () => 'grátis',
  trade: () => 'trade',
  gems: c => `${c.amount} ${c.amount === 1 ? 'gema' : 'gemas'}`,
  points: c => `${c.amount} ${c.amount === 1 ? 'ponto' : 'pontos'}`,
  currency: c => `~${c.amount}${c.currency[0]}`
};
function effectText(e) {
  if (!e.stat) return [e.label, e.text];
  if (e.stat === 'Resists') return [EFFECT_NAMES.Resists, `${resistsText(e.from)} → ${resistsText(e.to)}`];
  const change = `${fmt(e.from)} → ${fmt(e.to)}`;
  return [EFFECT_NAMES[e.stat] || e.stat, e.stat === 'SpiritUnreserved' ? change : `${change} (${sgn(pct(e.to, e.from), 1)}%)`];
}
/* `effects` keeps the order of the action, so the caller can pair both */
function actionText(a) {
  const text = ACTIONS[a.kind](a);
  return { ...text, cost: COSTS[a.cost.kind](a.cost), effects: a.effects.map((e, i) => e.stat ? effectText(e) : text.effects?.[i] || effectText(e)) };
}
const KIND_NAMES = { Currency: 'Moedas', UncutGems: 'Gemas brutas', LineageSupportGems: 'Suportes de linhagem', Essences: 'Essências', Runes: 'Runas', SoulCores: 'Soul Cores', Idols: 'Ídolos', Ritual: 'Omens', Fragments: 'Fragmentos', Breach: 'Breach', Abyss: 'Abyss', Delirium: 'Delirium', Expedition: 'Expedition', Verisium: 'Verisium' };
const CONDITION_NAMES = {
  conditionFullLife: 'Você fica de vida cheia', conditionLowLife: 'Você fica com pouca vida', onLeyline: 'Você está numa Leyline', monsterPower: 'Poder dos monstros', usePowerCharges: 'Você mantém Power Charges', useFrenzyCharges: 'Você mantém Frenzy Charges', useEnduranceCharges: 'Você mantém Endurance Charges',
  conditionSprinting: 'Você está correndo', buffOnslaught: 'Você tem Onslaught', buffArcaneSurge: 'Você tem Arcane Surge', buffUnholyMight: 'Você tem Unholy Might', buffChaoticMight: 'Você tem Chaotic Might', buffAdrenaline: 'Você tem Adrenaline', guardAmount: 'Guard', conditionOnConsecratedGround: 'Você pisa em Consecrated Ground',
  conditionHitMeleeRecently: 'Você acertou corpo a corpo há pouco', conditionStunnedRecently: 'Você foi atordoado há pouco', conditionShapeshifted: 'Você está transformado', conditionInfusionConsumedRecently: 'Você gastou uma infusão há pouco', conditionBeenHitRecently: 'Você levou um golpe há pouco', conditionTriggeredSkillRecently: 'Você ativou uma skill há pouco',
  conditionEnemyDazed: 'O alvo está em Daze', conditionEnemyMaimed: 'O alvo está aleijado', conditionEnemyBlinded: 'O alvo está cego', conditionEnemyPinned: 'O alvo está preso', conditionEnemyBurning: 'O alvo está queimando', conditionEnemyIgnited: 'O alvo está em Ignite', conditionEnemyChilled: 'O alvo está resfriado', conditionEnemyFrozen: 'O alvo está congelado', conditionEnemyShocked: 'O alvo está em choque',
  conditionEnemyIntimidated: 'O alvo está intimidado', conditionEnemyCrushed: 'O alvo está em Crush', conditionEnemyUnnerved: 'O alvo está em Unnerve', conditionEnemyCoveredInAsh: 'O alvo está coberto de cinzas', conditionEnemyCoveredInFrost: 'O alvo está coberto de gelo'
};
const linkName = link => link.slot ? slotName(link.slot).toLowerCase() : link.label;

const ERRORS = {
  engine_start_failed: () => 'O motor do PoB não subiu. Confira se a pasta vendor/ está completa.',
  engine_stopped: () => 'O motor do PoB parou no meio da conta. Tente de novo.',
  engine_protocol: () => 'O motor do PoB respondeu algo inesperado. Tente de novo.',
  engine_failed: (_, message) => `O PoB deu erro na conta: ${message}`,
  unknown_item: p => p.slot ? `Não reconheci o item em ${slotName(p.slot)}.` : 'Não reconheci o item.',
  unknown_slot: p => `Espaço desconhecido: ${p.slot}.`,
  empty_slot: p => `Não há nada em ${slotName(p.slot)}: equipe um item ou diga a base.`,
  no_trade_category: p => `O trade não tem categoria para ${slotName(p.slot)}.`,
  no_jewel_socket: () => 'A árvore do personagem não tem encaixe de jewel ligado.',
  set_does_not_fit: () => 'Essas peças não cabem juntas: duas disputam o mesmo espaço.',
  does_not_fit: () => 'Não cabe em nenhum espaço do personagem.',
  build_unreadable: p => `Não consegui ler o build ${p.path}.`,
  build_invalid: () => 'O arquivo do build está com defeito. Salve de novo no PoB.',
  no_main_skill: () => 'O build não tem gemas na skill principal.',
  hit_impossible: p => `Com as suas defesas de hoje, ${p.kind === 'Physical' ? 'dano físico' : `dano de ${DAMAGES.find(([k]) => k === p.kind)?.[1].toLowerCase()}`} nenhum passa nesse valor. Confira o número ou marque “Antes das defesas”.`,
  root_not_found: () => 'Não achei a pasta do Path of Building. Reinstale o app.',
  no_builds: () => 'Nenhum build ainda. Salve um personagem no Path of Building.',
  invalid_build_name: p => `Nome de build inválido: ${p.name}.`,
  build_not_found: p => `Não achei o build ${p.name}.`,
  unknown_stage: () => 'Esse build não tem mais essa etapa.',
  file_failed: p => `Não consegui ler ou gravar ${p.path}.`,
  file_invalid: p => `O arquivo ${p.path} está com defeito.`,
  missing_result: p => `O PoB não devolveu o resultado de ${p.name}.`,
  unknown_stat: p => `O trade não tem um filtro para "${p.text}".`,
  no_useful_mods: p => `Nenhum mod em ${slotName(p.slot)} melhora o objetivo escolhido.`,
  support_not_socketed: p => `${p.name} não está na skill principal.`,
  invalid_argument: () => 'Pedido inválido. Confira os campos e tente de novo.',
  too_many_jobs: p => `Envie de 1 a ${p.max} cenários.`,
  already_collecting: () => 'Já estou recalculando.',
  agent_not_installed: p => `Não achei o ${p.agent} nesta máquina.`,
  agent_start_failed: p => `Não consegui iniciar o ${p.agent}.`,
  agent_busy: () => 'Ainda estou respondendo a pergunta anterior.',
  agent_stopped: p => `O agente parou: ${p.reason}`,
  agent_error: (_, message) => message,
  agent_silent: () => 'O agente parou com erro.',
  agent_io: () => 'A conversa com o agente falhou. Tente de novo.',
  overreach: () => 'O agente tentou rodar um comando na sua máquina, e o app encerrou a resposta.',
  unknown_agent: () => 'Agente desconhecido.',
  invalid_session: () => 'Não dá para continuar esta conversa. Comece uma nova.',
  exway_missing: () => 'Não achei o exway ao lado do app. Reinstale o app.',
  shortcut_invalid: p => `Não entendi o atalho ${keyLabel(p.key)}.`,
  shortcut_needs_modifier: () => 'Use Ctrl, Alt ou Shift junto, para não atrapalhar o jogo.',
  shortcut_in_use: p => `O atalho ${keyLabel(p.key)} já está em uso por outro programa.`,
  craft_unique: () => 'Item único não recebe mod novo.',
  no_item: () => 'O jogo não copiou nada. Deixe o mouse parado em cima de uma pilha ou de um item e aperte de novo. Cada aperto lê um só.',
  not_an_item: () => 'O que está copiado não é um item.',
  clipboard_busy: () => 'Outro programa está usando a área de transferência. Aperte de novo.',
  not_a_build: () => 'Isso não é um build de Path of Exile 2. Cole o link ou o código do Path of Building.',
  not_a_guide: p => p.name ? `${p.name} não é um arquivo de guia. Escolha os que terminam em .build.` : 'Escolha de 1 a 100 arquivos .build.',
  unknown_build_link: () => 'Esse link não traz o código do Path of Building. No poe.ninja, abra o personagem e copie o código em “Path of Building”.',
  download_failed: () => 'O site do build não respondeu. Tente de novo ou cole o código.',
  not_a_picture: () => 'Isso não é uma imagem que eu consiga ler. Use PNG, JPEG ou WebP.',
  no_stash_tab: () => 'Não reconheci uma aba do stash com itens de preço conhecido. Deixe a aba aberta e sem nada na frente.',
  game_not_in_front: () => 'Aperte com o jogo na frente e a aba do stash aberta.',
  shortcut_repeated: p => `O atalho ${keyLabel(p.key)} já é de outra ação do app.`,
  no_game_log: () => 'Não achei o Client.txt aí. Escolha a pasta do Path of Exile 2.',
  autostart_failed: () => 'O Windows não deixou mudar a abertura automática. Tente de novo.',
  tray_failed: () => 'Não consegui pôr o ícone na bandeja. O app continua fechando junto com a janela.',
  no_pob_folder: () => 'Não achei a pasta de builds do Path of Building nesta máquina. Copie o código e importe por lá.',
  no_prices: () => 'O poe.ninja não respondeu e ainda não há preços salvos. Tente de novo.',
  no_price: p => `A bolsa não tem preço para ${p.name}.`,
  invalid_model: () => 'O agente não aceita esse modelo.',
  video_no_program: () => 'Não achei o yt-dlp neste computador. Instale pelo link abaixo ou escolha o arquivo da legenda.',
  video_link: () => 'Use o link https de um vídeo só, de um site de vídeos. Lista e canal não servem.',
  video_no_captions: () => 'Não há legenda, e sem ela o app não monta os passos. Use outro vídeo ou um arquivo .vtt ou .srt.',
  video_too_long: () => 'A legenda é grande demais. O limite é de umas cinco horas de fala.',
  video_slow: () => 'O site demorou demais. Tente de novo ou escolha o arquivo da legenda.',
  video_failed: p => `O site não entregou a legenda: ${p.reason}. O app não contorna bloqueio: escolha o arquivo da legenda.`,
  video_cancelled: () => 'Leitura cancelada.',
  video_busy: () => 'Já estou lendo outra legenda.',
  link_refused: () => 'Só abro links https.',
  link_failed: () => 'Não consegui abrir o navegador.',
  update_failed: () => 'Não consegui falar com o servidor de atualizações.',
  up_to_date: () => 'Você já está na versão mais nova.'
};
function errorText(e) {
  const known = ERRORS[e?.code];
  return known ? known(e.params || {}, e.message) : e?.message || String(e);
}
