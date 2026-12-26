/* os textos em português. Um bloco por arquivo da interface, na mesma ordem de en.js; veja openspec/changes/english-app/design.md */
const PT = {
  // usado por mais de um arquivo
  common: {
    undo: 'Desfazer',
    see: 'Ver',
    open: 'Abrir',
    close: 'Fechar',
    cancel: 'Cancelar',
    discard: 'Descartar',
    remove: 'Remover',
    erase: 'Apagar',
    change: 'Trocar',
    update: 'Atualizar',
    search: 'Buscar',
    import: 'Importar',
    done_already: 'Já fiz',
    allow: 'Permitir',
    open_app: 'Abra pelo aplicativo',
    measure_item: 'Medir um item',
    read_tab: 'Ler uma aba',
    show_more: 'Mostrar mais {count}',
    only_number: 'Escreva só o número, como 35 ou 1.000.',
    amount_of: 'Quantidade de {name}',
    price: 'Preço',
    no_price: 'sem preço',
    coin: 'Moeda',
    league: 'Liga',
    level: 'Nível',
    level_n: 'nível {level}',
    class_level: '{name}, nível {level}',
    of_dps: '{amount} de DPS',
    ehp: 'Vida efetiva',
    life: 'Vida',
    es: 'Escudo',
    armour: 'Armadura',
    evasion: 'Evasão',
    resists: 'Resistências',
    runes: 'Runas'
  },

  // o menu e o título de cada tela, pelo id dela
  nav: {
    leveling: 'Trilha',
    library: 'Builds guardados',
    changes: 'O que mudou',
    patch: 'Notas de patch',
    character: 'Personagem',
    history: 'Histórico',
    session: 'Sessão',
    maps: 'Mapas',
    death: 'Entender a morte',
    gear: 'Equipamento',
    gems: 'Gemas',
    tree: 'Árvore',
    atlas: 'Atlas',
    areas: 'Áreas e notas',
    fight: 'Dano real',
    lab: 'E se',
    upgrades: 'Fila de upgrades',
    compare: 'Comparar',
    wishlist: 'Lista de desejos',
    respec: 'Troca de build',
    market: 'Mercado',
    stash: 'Stash',
    sales: 'Vendas',
    ledger: 'Livro-caixa',
    crafting: 'Crafts',
    recipes: 'Crafts da liga',
    settings: 'Configurações'
  },

  // ui/index.html e ui/main.js
  shell: {
    notices: 'Avisos',
    assistant: 'Assistente',
    assistant_tip: 'Assistente|Ctrl J',
    assistant_width: 'Largura do assistente',
    screens: 'Telas',
    details: 'Detalhes',
    go_to: 'Ir para',
    search_hint: 'Buscar tela, item, skill ou ação',
    results: 'Resultados',
    switch_character: 'Trocar de personagem',
    economy: 'Economia',
    fold: 'Recolher',
    fold_bar: 'Recolher a barra',
    unfold_bar: 'Expandir a barra',
    measuring: 'Medindo',
    actions: 'Ações',
    find_buy: 'Achar o que comprar',
    import_character: 'Importar um personagem',
    update_character: 'Atualizar o personagem',
    ask_assistant: 'Perguntar ao assistente',
    favorites: 'Favoritos do Mercado',
    nothing_found: 'Nada com esse nome. Procure por tela, item, skill ou ação.',
    restore: 'Restaurar',
    maximize: 'Maximizar',
    minimize: 'Minimizar',
    engine_loading: 'Carregando o motor',
    recalculating: 'Recalculando',
    finishing: 'Finalizando',
    character_updated: 'Personagem atualizado',
    level_behind: 'nível {saved}, no jogo {level}',
    bring_other: 'Trazer outro personagem',
    bring_other_note: 'Por link ou código do Path of Building',
    wait_measure: 'Espere a medição terminar para trocar',
    in_use: '{name} em uso',
    last_save: 'O app mede o que está salvo no Path of Building. O último save de <b class="b">{build}</b> é nível <b class="b">{level}</b>, {date}.',
    game_ahead: 'No jogo ele já está no <b class="wa">{level}</b>.',
    by_pob: 'Pelo Path of Building',
    pob_step_open: 'Abra o build <b>{build}</b> e vá em <b>Import/Export Build</b>.',
    pob_step_login: 'Na primeira vez, entre com a conta em <b>Authorize with Path of Exile</b>.',
    pob_step_import: 'Escolha {name} e clique em <b>Passive Tree and Jewels</b> e em <b>Items and Skills</b>.',
    pob_step_save: 'Salve com {keys}.',
    the_character: 'o personagem',
    open_pob: 'Abrir o Path of Building',
    by_link: 'Por link ou código',
    same_save: 'Medir de novo o mesmo save',
    pob_missing: 'Não achei o Path of Building nesta máquina',
    waiting_save: 'Esperando você salvar no Path of Building',
    build_saved: '{name} foi salvo no Path of Building',
    use: 'Usar',
    welcome: 'Boas-vindas',
    needs_engine: 'As telas precisam do motor do Path of Building, que só roda no app.',
    still_no_build: 'Ainda não achei nenhum build',
    choose_character: 'Escolha o seu personagem',
    choose_note: 'São os builds salvos no seu Path of Building. Dá para trocar depois, em Configurações.',
    or_bring: 'Ou traga outro personagem:',
    no_character: 'Falta o seu personagem',
    no_character_note: 'O app lê o personagem do Path of Building para Path of Exile 2.',
    first_install: 'Instale o {link}.',
    first_import: 'Em Import/Export Build, entre com a sua conta e importe o personagem.',
    first_save: 'Salve o build com {keys} e volte aqui.',
    look_again: 'Já salvei, procurar de novo',
    have_link: 'Já tem um link ou código do Path of Building?',
    updating: 'Atualizando',
    measuring_again: 'Medindo o seu personagem de novo',
    measuring_again_note: 'Esta versão mostra mais coisas, e os dados salvos são da anterior. Leva um ou dois minutos.'
  },

  // ui/strings.js: espaços do personagem
  slots: {
    'Weapon 1': 'Arma principal',
    'Weapon 2': 'Secundária',
    'Weapon 1 Swap': 'Arma principal II',
    'Weapon 2 Swap': 'Secundária II',
    Helmet: 'Elmo',
    'Body Armour': 'Corpo',
    Gloves: 'Luvas',
    Boots: 'Botas',
    Amulet: 'Amuleto',
    'Ring 1': 'Anel 1',
    'Ring 2': 'Anel 2',
    'Ring 3': 'Anel 3',
    Belt: 'Cinto',
    Jewel: 'Jewel',
    'Flask 1': 'Frasco 1',
    'Flask 2': 'Frasco 2',
    'Charm 1': 'Charm 1',
    'Charm 2': 'Charm 2',
    'Charm 3': 'Charm 3'
  },

  // ui/strings.js: atributos no meio de uma frase
  attributes: {
    Str: 'força',
    Dex: 'destreza',
    Int: 'inteligência'
  },

  // ui/strings.js: de onde veio um mod
  origins: {
    fractured: 'fraturado',
    desecrated: 'profanado',
    crafted: 'da bancada'
  },

  // ui/strings.js: etiquetas prontas
  marks: {
    keep: 'Guardar',
    sell: 'Vender',
    other_character: 'Outro personagem'
  },

  // ui/app.js: tipos de dano
  elements: {
    Physical: 'Físico',
    Fire: 'Fogo',
    Cold: 'Frio',
    Lightning: 'Raio',
    Chaos: 'Caos'
  },

  // ui/strings.js: efeitos de uma ação
  effects: {
    CombinedDPS: 'DPS',
    TotalEHP: 'Vida efetiva',
    SpiritUnreserved: 'Spirit livre',
    Resists: 'Resistências'
  },

  // ui/strings.js: o que o número principal conta, quando não é dano por segundo comum
  measures: {
    dot: 'É dano por tempo: o Path of Building soma o que o alvo sofre por segundo.',
    use: 'É o dano de cada uso, e não por segundo: o Path of Building não calcula o ritmo desta skill.',
    totem: 'É o dano de um totem ou balista. Com mais de um em campo, o total é maior.',
    minion: 'É o dano de um minion. Com mais de um em campo, o total é maior.'
  },

  // ui/strings.js: tipos de item do Mercado, na ordem em que aparecem
  kinds: {
    Currency: 'Moedas',
    UncutGems: 'Gemas brutas',
    LineageSupportGems: 'Suportes de linhagem',
    Essences: 'Essências',
    Runes: 'Runas',
    SoulCores: 'Soul Cores',
    Idols: 'Ídolos',
    Ritual: 'Omens',
    Fragments: 'Fragmentos',
    Breach: 'Breach',
    Abyss: 'Abyss',
    Delirium: 'Delirium',
    Expedition: 'Expedition',
    Verisium: 'Verisium'
  },

  // ui/strings.js: condições de luta do Path of Building
  conditions: {
    conditionFullLife: 'Você fica de vida cheia',
    conditionLowLife: 'Você fica com pouca vida',
    onLeyline: 'Você está numa Leyline',
    monsterPower: 'Poder dos monstros',
    usePowerCharges: 'Você mantém Power Charges',
    useFrenzyCharges: 'Você mantém Frenzy Charges',
    useEnduranceCharges: 'Você mantém Endurance Charges',
    conditionSprinting: 'Você está correndo',
    buffOnslaught: 'Você tem Onslaught',
    buffArcaneSurge: 'Você tem Arcane Surge',
    buffUnholyMight: 'Você tem Unholy Might',
    buffChaoticMight: 'Você tem Chaotic Might',
    buffAdrenaline: 'Você tem Adrenaline',
    guardAmount: 'Guard',
    conditionOnConsecratedGround: 'Você pisa em Consecrated Ground',
    conditionHitMeleeRecently: 'Você acertou corpo a corpo há pouco',
    conditionStunnedRecently: 'Você foi atordoado há pouco',
    conditionShapeshifted: 'Você está transformado',
    conditionInfusionConsumedRecently: 'Você gastou uma infusão há pouco',
    conditionBeenHitRecently: 'Você levou um golpe há pouco',
    conditionTriggeredSkillRecently: 'Você ativou uma skill há pouco',
    conditionEnemyDazed: 'O alvo está em Daze',
    conditionEnemyMaimed: 'O alvo está aleijado',
    conditionEnemyBlinded: 'O alvo está cego',
    conditionEnemyPinned: 'O alvo está preso',
    conditionEnemyBurning: 'O alvo está queimando',
    conditionEnemyIgnited: 'O alvo está em Ignite',
    conditionEnemyChilled: 'O alvo está resfriado',
    conditionEnemyFrozen: 'O alvo está congelado',
    conditionEnemyShocked: 'O alvo está em choque',
    conditionEnemyIntimidated: 'O alvo está intimidado',
    conditionEnemyCrushed: 'O alvo está em Crush',
    conditionEnemyUnnerved: 'O alvo está em Unnerve',
    conditionEnemyCoveredInAsh: 'O alvo está coberto de cinzas',
    conditionEnemyCoveredInFrost: 'O alvo está coberto de gelo'
  },

  // ui/strings.js: os códigos de erro que vêm do Rust
  errors: {
    engine_start_failed: 'O motor do PoB não subiu. Confira se a pasta vendor/ está completa.',
    engine_stopped: 'O motor do PoB parou no meio da conta. Tente de novo.',
    engine_protocol: 'O motor do PoB respondeu algo inesperado. Tente de novo.',
    engine_failed: 'O PoB deu erro na conta: {message}',
    unknown_item: 'Não reconheci o item.',
    unknown_item_in: 'Não reconheci o item em {place}.',
    unknown_slot: 'Espaço desconhecido: {slot}.',
    empty_slot: 'Não há nada em {place}: equipe um item ou diga a base.',
    no_trade_category: 'O trade não tem categoria para {place}.',
    no_jewel_socket: 'A árvore do personagem não tem encaixe de jewel ligado.',
    set_does_not_fit: 'Essas peças não cabem juntas: duas disputam o mesmo espaço.',
    does_not_fit: 'Não cabe em nenhum espaço do personagem.',
    build_unreadable: 'Não consegui ler o build {path}.',
    build_invalid: 'O arquivo do build está com defeito. Salve de novo no PoB.',
    no_main_skill: 'O build não tem gemas na skill principal.',
    hit_impossible: 'Com as suas defesas de hoje, dano de {element} nenhum passa nesse valor. Confira o número ou marque “Antes das defesas”.',
    hit_impossible_physical: 'Com as suas defesas de hoje, dano físico nenhum passa nesse valor. Confira o número ou marque “Antes das defesas”.',
    root_not_found: 'Não achei a pasta do Path of Building. Reinstale o app.',
    no_builds: 'Nenhum build ainda. Salve um personagem no Path of Building.',
    invalid_build_name: 'Nome de build inválido: {name}.',
    build_not_found: 'Não achei o build {name}.',
    unknown_stage: 'Esse build não tem mais essa etapa.',
    file_failed: 'Não consegui ler ou gravar {path}.',
    file_invalid: 'O arquivo {path} está com defeito.',
    missing_result: 'O PoB não devolveu o resultado de {name}.',
    unknown_stat: 'O trade não tem um filtro para "{text}".',
    no_useful_mods: 'Nenhum mod em {place} melhora o objetivo escolhido.',
    support_not_socketed: '{name} não está na skill principal.',
    invalid_argument: 'Pedido inválido. Confira os campos e tente de novo.',
    too_many_jobs: 'Envie de 1 a {max} cenários.',
    already_collecting: 'Já estou recalculando.',
    agent_not_installed: 'Não achei o {agent} nesta máquina.',
    agent_start_failed: 'Não consegui iniciar o {agent}.',
    agent_busy: 'Ainda estou respondendo a pergunta anterior.',
    agent_stopped: 'O agente parou: {reason}',
    agent_silent: 'O agente parou com erro.',
    agent_io: 'A conversa com o agente falhou. Tente de novo.',
    overreach: 'O agente tentou rodar um comando na sua máquina, e o app encerrou a resposta.',
    unknown_agent: 'Agente desconhecido.',
    invalid_session: 'Não dá para continuar esta conversa. Comece uma nova.',
    exway_missing: 'Não achei o exway ao lado do app. Reinstale o app.',
    shortcut_invalid: 'Não entendi o atalho {keys}.',
    shortcut_needs_modifier: 'Use Ctrl, Alt ou Shift junto, para não atrapalhar o jogo.',
    shortcut_in_use: 'O atalho {keys} já está em uso por outro programa.',
    craft_unique: 'Item único não recebe mod novo.',
    no_item: 'O jogo não copiou nada. Deixe o mouse parado em cima de uma pilha ou de um item e aperte de novo. Cada aperto lê um só.',
    not_an_item: 'O que está copiado não é um item.',
    not_in_english: 'O jogo copiou este item em outro idioma, e o app só lê o texto em inglês. Troque o idioma do jogo para inglês e copie de novo.',
    clipboard_busy: 'Outro programa está usando a área de transferência. Aperte de novo.',
    not_a_build: 'Isso não é um build de Path of Exile 2. Cole o link ou o código do Path of Building.',
    not_a_guide: 'Escolha de 1 a 100 arquivos .build.',
    not_a_guide_named: '{name} não é um arquivo de guia. Escolha os que terminam em .build.',
    unknown_build_link: 'Esse link não traz o código do Path of Building. No poe.ninja, abra o personagem e copie o código em “Path of Building”.',
    download_failed: 'O site do build não respondeu. Tente de novo ou cole o código.',
    not_a_picture: 'Isso não é uma imagem que eu consiga ler. Use PNG, JPEG ou WebP.',
    no_stash_tab: 'Não reconheci uma aba do stash com itens de preço conhecido. Deixe a aba aberta e sem nada na frente.',
    game_not_in_front: 'Aperte com o jogo na frente e a aba do stash aberta.',
    shortcut_repeated: 'O atalho {keys} já é de outra ação do app.',
    no_game_log: 'Não achei o Client.txt aí. Escolha a pasta do Path of Exile 2.',
    autostart_failed: 'O Windows não deixou mudar a abertura automática. Tente de novo.',
    tray_failed: 'Não consegui pôr o ícone na bandeja. O app continua fechando junto com a janela.',
    no_pob_folder: 'Não achei a pasta de builds do Path of Building nesta máquina. Copie o código e importe por lá.',
    no_prices: 'O poe.ninja não respondeu e ainda não há preços salvos. Tente de novo.',
    no_price: 'A bolsa não tem preço para {name}.',
    invalid_model: 'O agente não aceita esse modelo.',
    video_no_program: 'Não achei o yt-dlp neste computador. Instale pelo link abaixo ou escolha o arquivo da legenda.',
    video_link: 'Use o link https de um vídeo só, de um site de vídeos. Lista e canal não servem.',
    video_no_captions: 'Não há legenda, e sem ela o app não monta os passos. Use outro vídeo ou um arquivo .vtt ou .srt.',
    video_too_long: 'A legenda é grande demais. O limite é de umas cinco horas de fala.',
    video_slow: 'O site demorou demais. Tente de novo ou escolha o arquivo da legenda.',
    video_failed: 'O site não entregou a legenda: {reason}. O app não contorna bloqueio: escolha o arquivo da legenda.',
    video_cancelled: 'Leitura cancelada.',
    video_busy: 'Já estou lendo outra legenda.',
    link_refused: 'Só abro links https.',
    link_failed: 'Não consegui abrir o navegador.',
    update_failed: 'Não consegui falar com o servidor de atualizações.',
    up_to_date: 'Você já está na versão mais nova.'
  },

  // ui/strings.js: custo de uma ação
  costs: {
    free: 'grátis',
    trade: 'trade',
    gems: { one: '{n} gema', other: '{n} gemas' },
    points: { one: '{n} ponto', other: '{n} pontos' }
  },

  // ui/strings.js: o resto
  strings: {
    ignored_mods: { one: '{n} mod fora da conta', other: '{n} mods fora da conta' },
    own_stage: 'Seu personagem',
    act: 'Ato',
    level: 'nível',
    early_maps: 'Primeiros mapas',
    tree_and_class: 'Árvore e classe',
    damage_per_use: 'Dano por uso',
    measured_part: 'Parte medida: {part}.',
    wrong_weapon: 'A arma equipada não serve para ela.',
    pob_says: 'O Path of Building diz: {reason}.',
    no_damage: 'Pode ser uma aura, uma marca ou um buff que veio de um item.',
    quests_title: 'Você já fez estas {count} quests?',
    quests_why: 'Elas dão Spirit, vida e resistência, e estão desmarcadas no seu build. Se já fez, marque em Path of Building, aba Config, e recalcule. No jogo nada muda.',
    resists_title: 'Fechar as resistências com {places}',
    resists_why: '{names} são as peças que menos seguram DPS e vida efetiva hoje.',
    swap_title: 'Trocar {from} por {to}',
    swap_least: 'Dos suportes que somam dano, o {from} é o que menos soma: {worth} de DPS.',
    swap_none: 'O {from} não soma DPS.',
    swap_best: 'O {to} foi o melhor dos {tried} testados no lugar.',
    swap_lacks: 'Falta {amount} de {attribute}.',
    raise_title: 'Subir o {gem} do {from} ao {to}',
    raise_why: 'O {to} já cabe no seu nível {level} e nos seus atributos.',
    disable_title: 'Desligar o {gem}',
    disable_after: 'Desligar o {gem}, só depois do {after}',
    disable_why: 'Não está na build que você segue e reserva {amount} de Spirit.'
  },

  // ui/ui.js
  ui: {
    current: 'atual',
    one_less: 'Menos um',
    one_more: 'Mais um',
    unseen: { one: 'Avisos, {n} não visto', other: 'Avisos, {n} não vistos' },
    save_info: '{build}, salvo {ago}',
    engine_on: 'Motor do Path of Building ligado',
    engine_off: 'Motor do Path of Building parado',
    new: 'novo'
  },

  // ui/app.js
  app: {
    str: 'Força',
    dex: 'Destreza',
    int: 'Inteligência',
    open_app: 'Abra pelo aplicativo.',
    left_list: '{name} saiu da lista',
    item: 'Item',
    looks_tagged: '{name} parece um item com etiqueta. É o mesmo?',
    measured: '{name} medido',
    same_dps: 'mesmo DPS',
    lacks: 'falta {amount} de {attribute}',
    below_cap: 'Abaixo de {cap}%: {list}',
    needs: '{name}: faltam {amount}'
  },

  // ui/look-settings.js
  look: {
    title: 'Leitura',
    note: 'Vale no app e no cartão sobre o jogo.',
    language: 'Idioma',
    system: 'Seguir o sistema',
    portuguese: 'Português',
    english: 'English',
    contrast: 'Alto contraste',
    on: 'Ligado',
    off: 'Desligado',
    text_size: 'Tamanho do texto',
    easy_font: 'Fonte de leitura mais fácil',
    easy_font_note: 'Letras parecidas, como I, l e 1, ficam mais diferentes'
  },

  // ui/notifications.js
  notifications: {
    name_offer: 'Pedido de compra',
    note_offer: 'Quando alguém manda a mensagem de compra no jogo',
    text_offer: { one: 'Alguém quer comprar um item seu', other: '{n} pedidos de compra' },
    name_trade: 'Troca aceita',
    note_trade: 'Quando uma troca direta termina',
    text_trade: { one: 'Troca aceita', other: '{n} trocas aceitas' },
    name_price: 'Preço alvo',
    note_price: 'Quando um favorito do Mercado cruza o preço que você definiu',
    text_price: '{count} favoritos cruzaram o preço alvo',
    name_version: 'Versão nova',
    note_version: 'Quando há uma versão do app para instalar',
    text_version: 'Versão {version} pronta',
    on_target: '{name} no alvo: {price} {coin}',
    on_target_thin: '{name} no alvo: {price} {coin}, pouca negociação',
    target: 'Preço alvo',
    no_target: 'sem alvo',
    target_coin: 'Moeda do preço alvo',
    warn_me: 'Avisar',
    drop_target: 'Tirar o preço alvo',
    target_about: 'O app avisa quando o preço cruzar esse valor, para cima ou para baixo.',
    target_once: 'Um aviso por dia, no primeiro cruzamento.',
    target_off: 'Os avisos de preço alvo estão desligados em Configurações.',
    above_zero: 'Digite um preço maior que zero.',
    target_kept: 'Alvo guardado',
    target_kept_on: 'Alvo guardado, e os avisos de preço foram ligados',
    target_gone: '{name} ficou sem preço alvo',
    title: 'Avisos',
    about_windows: 'Com o app na frente, na ilha do topo e sem som. Com o app atrás do jogo, com som e pelo Windows.',
    about_island: 'Com o app na frente, na ilha do topo e sem som. Com o app atrás do jogo, com som e na lista da ilha.',
    sound: 'Som {volume}%',
    no_sound: 'Sem som',
    needs_log: 'Falta ligar o log do jogo, em “Log do jogo”',
    volume_of: 'Volume de {name}',
    quiet_hour: 'Silenciar por uma hora',
    quiet_end: 'Voltar a tocar',
    quiet_until: 'Sem som até {time}. Os avisos continuam na lista.'
  },

  // ui/pages/settings.js
  settings: {
    today: 'hoje',
    yesterday: 'ontem',
    days_ago: 'há {days} dias',
    saved: 'salvo {ago}',
    latest_plan: 'O mais recente da sua ascendência',
    latest_plan_note: 'O app escolhe sozinho',
    paste_hint: 'Cole o link ou o código do Path of Building',
    paste_label: 'Link ou código do build',
    import_go: 'Importar e medir',
    import_sites: 'Maxroll, pobb.in, poe.ninja, pob.codes e poe2db',
    importing: 'Importando',
    imported: '{name} importado',
    measuring: 'Medindo peças, suportes e níveis. Leva um ou dois minutos.',
    pob_opening: 'Abrindo o Path of Building. Escolha o build',
    pob_listed: 'Está na lista do Path of Building como',
    code_copied: 'Código copiado. Cole em Import/Export, no Path of Building',
    name_captureKey: 'Medir um item',
    note_captureKey: 'Quanto ele muda no seu personagem',
    name_craftKey: 'Ideia de craft',
    note_craftKey: 'O próximo passo no item e o preço da moeda',
    name_tabKey: 'Ler a aba do stash',
    note_tabKey: 'Uma imagem da aba aberta, lida nesta máquina',
    name_areaKey: 'Ver a área atual',
    note_areaKey: 'Recompensas permanentes e regras de onde você está, pelo log do jogo',
    key_taken: 'Outro programa já usa esse atalho. Escolha outro.',
    key_change: 'Trocar o atalho de {name}',
    key_pick: 'Escolher teclas',
    key_of: 'Atalho de {name}',
    key_press: 'Aperte as teclas',
    key_help: 'Use Ctrl, Alt ou Shift com outra tecla. Esc cancela.',
    key_changed: 'Atalho trocado',
    key_off: 'Atalho desligado',
    other_active: 'Em uso agora, já é o principal do cartão',
    other_gone: 'O build não está mais no Path of Building',
    other_drop: 'Tirar {name} do cartão',
    other_add: 'Adicionar personagem',
    other_none: 'Nenhum outro personagem salvo.',
    other_cost: 'Usa um segundo motor, de 300 a 750 MB de memória. Ele abre na primeira medição e fecha depois de 2 minutos parado.',
    version: 'versão {version}',
    in_use: 'em uso',
    privacy_local: 'O personagem, o stash, os builds guardados, o histórico e a lista de desejos ficam nesta máquina. Só vão junto das perguntas que você faz ao assistente, e fora o personagem dá para desligar cada um.',
    privacy_net: 'O app baixa preços do {ninja}, ícones do {db}, o build do link que você colar e as próprias atualizações.',
    privacy_reads: 'As contas são do Path of Building Community. O item e a aba do stash só são lidos quando você aperta um atalho. A imagem da aba não é salva nem enviada. E o log do jogo, só se você permitir.',
    only_app: 'As configurações só existem no app instalado.',
    character: 'Personagem',
    character_note: 'O build que o app mede, salvo no seu Path of Building.',
    open_in_pob: 'Abrir no Path of Building',
    copy_code: 'Copiar o código',
    import_note: 'Traga um personagem por link ou código. O login da conta do jogo fica no Path of Building: a GGG não está liberando aplicativos novos.',
    guide: 'Guia',
    guide_note: 'A build que você segue. Ela aparece na Trilha e na Árvore.',
    guide_send: 'Enviar arquivos',
    guide_how: 'Como trazer outro guia',
    keys: 'Atalhos no jogo',
    keys_note: 'Para um item, deixe o mouse nele e aperte. O app lê uma vez a cada aperto.',
    others: 'Outros personagens',
    others_note: 'O cartão de medir um item mostra também o ganho neles. Até três.',
    log: 'Log do jogo',
    assistant_note: 'Usa a conta que você já tem. O app não pede nem guarda chave.',
    agent: 'Agente',
    no_agent: 'Nenhum agente nesta máquina. Instale o {claude} ou o {codex} e entre na sua conta pelo terminal.',
    shared: 'O que o assistente pode ler',
    shared_note: 'Só quando você pergunta, e a resposta diz o que usou. Desligar vale para as próximas leituras: o que ele já leu continua na conversa.',
    update: 'Atualização',
    privacy: 'Privacidade',
    model_of: 'Modelo do {agent}',
    model: 'Modelo',
    keep_using: 'Pode continuar usando o app.',
    takes: 'Leva um ou dois minutos.',
    recalculating: 'Recalculando',
    use_and_measure: 'Usar e recalcular',
    app_version: 'Versão {version}',
    version_ready: 'a {version} está pronta',
    version_newest: 'é a mais nova',
    looking: 'Procurando…',
    install: 'Instalar e reabrir',
    look_now: 'Procurar agora',
    downloading: 'Baixando…',
    downloading_part: 'Baixando {part}%',
    installing: 'Instalando…'
  },

  // ui/pages/ledger.js
  ledger: {
    category_farm: 'Farm',
    category_sale: 'Venda',
    category_purchase: 'Compra',
    category_craft: 'Craft',
    category_other: 'Outro',
    csv_head: 'Data;Hora;Liga;Item;Quantidade;Preço em divine;Valor em divine;Categoria',
    tab_with: 'aba com {items}',
    tab_more: 'mais {count}',
    gain: 'Ganho',
    kept_safe: 'O app não troca o que está guardado.',
    read_twice: 'Leia as abas do stash quando começar a jogar e de novo quando parar. O app compara só as que você ler nas duas vezes.',
    left_out: { one: '{n} aba ficou fora da conta, com uma contagem só: {tabs}.', other: '{n} abas ficaram fora da conta, com uma contagem só: {tabs}.' },
    in_doubt: 'Fora da conta, porque a leitura ficou sem nome: {items}.',
    unpriced: { one: '{n} item sem preço ficou fora dos valores.', other: '{n} itens sem preço ficaram fora dos valores.' },
    unmoved: { one: '{n} item ficou fora da mudança de preço, sem preço em uma das contagens.', other: '{n} itens ficaram fora da mudança de preço, sem preço em uma das contagens.' },
    came: 'Entrou',
    went: 'Saiu',
    balance: 'Saldo',
    per_hour: 'Saldo por hora',
    span: { one: 'Entre {from} e {to}, em {n} aba.', other: 'Entre {from} e {to}, em {n} abas.' },
    moved: 'À parte, a mudança de preço do que já estava guardado: <b class="b">{value}</b>.',
    count_again: 'Falta contar de novo no fim da sessão.',
    at: 'às {time}',
    drop_count: 'Tirar a contagem das {time}',
    count_dropped: 'Contagem das {time} tirada',
    say_origin: { one: 'Dizer a origem de {n} item', other: 'Dizer a origem de {n} itens' },
    came_and_went: 'Entrou e saiu',
    nothing_changed: 'Nada mudou entre as duas contagens.',
    counts: 'Contagens',
    see_sale: 'Ver venda',
    category_of: 'Categoria de {name}',
    drop_entry: 'Tirar {name}',
    from_sale: 'por {name}',
    sold_item: 'item vendido',
    top_note: 'valores em divine, no preço da hora de cada contagem ou venda',
    export: 'Exportar CSV',
    only_app: 'O livro-caixa só existe no app instalado.',
    cannot_open: 'Não deu para abrir o livro-caixa',
    no_sessions: 'O app ainda não sabe quando você jogou',
    no_sessions_note: 'Sem as sessões, ele não compara o começo com o fim.',
    open_session: 'Abrir Sessão',
    nothing: 'Nada para lançar ainda',
    nothing_note: 'Leia as abas do stash quando começar a jogar e de novo quando parar. O que entrou e saiu aparece aqui.',
    where_from: 'De onde veio?',
    came_by: 'Entrou por',
    went_by: 'Saiu por',
    origin_of: 'Origem de {name}',
    all_came: 'Tudo que entrou',
    all_went: 'Tudo que saiu',
    by_day: 'Saldo somado, dia a dia',
    entries: 'Lançamentos',
    by_category: 'Por categoria',
    category: 'Categoria',
    total: 'Total',
    total_unpriced: { one: '{n} lançamento sem preço ficou fora do total.', other: '{n} lançamentos sem preço ficaram fora do total.' },
    totals_later: 'Os totais aparecem quando você disser de onde veio cada item.',
    saved_in: 'Planilha salva em {path}',
    posted: { one: '{n} item lançado como {category}', other: '{n} itens lançados como {category}' },
    entry_gone: '{name} saiu do livro-caixa'
  },

  // ui/pages/character.js
  character: {
    today_values: 'valores de hoje'
  },

  // ui/pages/gear.js
  gear: {
  },

  // ui/pages/gems.js
  gems: {
  },

  // ui/pages/tree.js
  tree: {
  },

  // ui/tree.js
  treeView: {
  },

  // ui/pages/atlas.js
  atlas: {
  },

  // ui/guides.js
  guides: {
  },

  // ui/pages/leveling.js
  leveling: {
  },

  // ui/pages/library.js
  library: {
  },

  // ui/pages/history.js
  history: {
  },

  // ui/pages/respec.js
  respec: {
  },

  // ui/pages/patch.js
  patch: {
  },

  // ui/pages/lab.js
  lab: {
  },

  // ui/pages/fight.js
  fight: {
  },

  // ui/pages/fight-sim.js
  fightSim: {
  },

  // ui/pages/death.js
  death: {
  },

  // ui/pages/compare.js
  compare: {
  },

  // ui/pages/session.js
  session: {
  },

  // ui/game.js
  game: {
  },

  // ui/pages/areas.js
  areas: {
  },

  // ui/area-guide.js
  areaGuide: {
  },

  // ui/pages/upgrades.js
  upgrades: {
  },

  // ui/pages/wishlist.js
  wishlist: {
  },

  // ui/pages/market.js
  market: {
  },

  // ui/pages/stash.js
  stash: {
  },

  // ui/sell-first.js
  sellFirst: {
  },

  // ui/pages/tab.js
  tab: {
  },

  // ui/pages/sales.js
  sales: {
  },

  // ui/tags.js
  tags: {
  },

  // ui/item.js
  item: {
  },

  // ui/pages/crafting.js
  crafting: {
  },

  // ui/pages/recipes.js
  recipes: {
  },

  // ui/craft-steps.js
  craftSteps: {
  },

  // ui/assistant/cards.js
  assistantCards: {
  },

  // ui/assistant/composer.js
  assistantComposer: {
  },

  // ui/assistant/panel.js
  assistantPanel: {
  },

  // ui/assistant/run.js
  assistantRun: {
  },

  // ui/assistant/threads.js
  assistantThreads: {
  },

  // ui/assistant/shared-data.js
  sharedData: {
  },

  // ui/overlay.js
  overlay: {
  },

  // ui/craft-diff.js
  craftDiff: {
  },

  // ui/craft-route.js
  craftRoute: {
  },

  // ui/recipe-card.js
  recipeCard: {
  },

  // ui/my-guides.js
  myGuides: {
  }
};
