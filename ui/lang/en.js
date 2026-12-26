/* os textos em inglês, com as mesmas chaves e na mesma ordem de pt.js; os termos estão em openspec/changes/english-app/design.md */
const EN = {
  // usado por mais de um arquivo
  common: {
    undo: 'Undo',
    see: 'View',
    open: 'Open',
    close: 'Close',
    cancel: 'Cancel',
    discard: 'Discard',
    remove: 'Remove',
    erase: 'Delete',
    change: 'Change',
    update: 'Update',
    search: 'Search',
    import: 'Import',
    done_already: 'Done',
    allow: 'Allow',
    open_app: 'Open this in the app',
    measure_item: 'Measure an item',
    read_tab: 'Read a tab',
    show_more: 'Show {count} more',
    only_number: 'Type only the number, like 35 or 1,000.',
    amount_of: 'Amount of {name}',
    price: 'Price',
    no_price: 'no price',
    coin: 'Currency',
    league: 'League',
    level: 'Level',
    level_n: 'level {level}',
    class_level: '{name}, level {level}',
    of_dps: '{amount} DPS',
    ehp: 'Effective HP',
    life: 'Life',
    es: 'Energy shield',
    armour: 'Armour',
    evasion: 'Evasion',
    resists: 'Resistances',
    runes: 'Runes'
  },

  // o menu e o título de cada tela, pelo id dela
  nav: {
    leveling: 'Leveling',
    library: 'Saved builds',
    changes: 'What changed',
    patch: 'Patch notes',
    character: 'Character',
    history: 'History',
    session: 'Session',
    maps: 'Maps',
    death: 'Explain a death',
    gear: 'Gear',
    gems: 'Gems',
    tree: 'Passive tree',
    atlas: 'Atlas',
    areas: 'Areas and notes',
    fight: 'Real damage',
    lab: 'What if',
    upgrades: 'Upgrade queue',
    compare: 'Compare',
    wishlist: 'Wishlist',
    respec: 'Build switch',
    market: 'Market',
    stash: 'Stash',
    sales: 'Sales',
    ledger: 'Ledger',
    crafting: 'Crafts',
    recipes: 'League crafts',
    settings: 'Settings'
  },

  // ui/index.html e ui/main.js
  shell: {
    notices: 'Notifications',
    assistant: 'Assistant',
    assistant_tip: 'Assistant|Ctrl J',
    assistant_width: 'Assistant width',
    screens: 'Screens',
    details: 'Details',
    go_to: 'Go to',
    search_hint: 'Search for a screen, item, skill or action',
    results: 'Results',
    switch_character: 'Switch character',
    economy: 'Economy',
    fold: 'Collapse',
    fold_bar: 'Collapse the sidebar',
    unfold_bar: 'Expand the sidebar',
    measuring: 'Measuring',
    actions: 'Actions',
    find_buy: 'Find what to buy',
    import_character: 'Import a character',
    update_character: 'Update the character',
    ask_assistant: 'Ask the assistant',
    favorites: 'Market favorites',
    nothing_found: 'Nothing with that name. Search for a screen, item, skill or action.',
    restore: 'Restore',
    maximize: 'Maximize',
    minimize: 'Minimize',
    engine_loading: 'Loading the engine',
    recalculating: 'Recalculating',
    finishing: 'Finishing',
    character_updated: 'Character updated',
    level_behind: 'level {saved}, in game {level}',
    bring_other: 'Bring another character',
    bring_other_note: 'With a Path of Building link or code',
    wait_measure: 'Wait for the measurement to finish before switching',
    in_use: '{name} in use',
    last_save: 'The app measures what is saved in Path of Building. The last save of <b class="b">{build}</b> is level <b class="b">{level}</b>, {date}.',
    game_ahead: 'In game it is already at <b class="wa">{level}</b>.',
    by_pob: 'With Path of Building',
    pob_step_open: 'Open the build <b>{build}</b> and go to <b>Import/Export Build</b>.',
    pob_step_login: 'The first time, sign in with <b>Authorize with Path of Exile</b>.',
    pob_step_import: 'Choose {name} and click <b>Passive Tree and Jewels</b> and <b>Items and Skills</b>.',
    pob_step_save: 'Save with {keys}.',
    the_character: 'the character',
    open_pob: 'Open Path of Building',
    by_link: 'With a link or code',
    same_save: 'Measure the same save again',
    pob_missing: 'Path of Building was not found on this computer',
    waiting_save: 'Waiting for you to save in Path of Building',
    build_saved: '{name} was saved in Path of Building',
    use: 'Use',
    welcome: 'Welcome',
    needs_engine: 'The screens need the Path of Building engine, which only runs in the app.',
    still_no_build: 'Still no build found',
    choose_character: 'Choose your character',
    choose_note: 'These are the builds saved in your Path of Building. You can change it later in Settings.',
    or_bring: 'Or bring another character:',
    no_character: 'Your character is missing',
    no_character_note: 'The app reads your character from Path of Building for Path of Exile 2.',
    first_install: 'Install {link}.',
    first_import: 'In Import/Export Build, sign in to your account and import the character.',
    first_save: 'Save the build with {keys} and come back here.',
    look_again: 'I saved it, look again',
    have_link: 'Already have a Path of Building link or code?',
    updating: 'Updating',
    measuring_again: 'Measuring your character again',
    measuring_again_note: 'This version shows more, and the saved data is from the previous one. It takes a minute or two.'
  },

  // ui/strings.js: espaços do personagem
  slots: {
    'Weapon 1': 'Main hand',
    'Weapon 2': 'Off hand',
    'Weapon 1 Swap': 'Main hand II',
    'Weapon 2 Swap': 'Off hand II',
    Helmet: 'Helmet',
    'Body Armour': 'Body armour',
    Gloves: 'Gloves',
    Boots: 'Boots',
    Amulet: 'Amulet',
    'Ring 1': 'Ring 1',
    'Ring 2': 'Ring 2',
    'Ring 3': 'Ring 3',
    Belt: 'Belt',
    Jewel: 'Jewel',
    'Flask 1': 'Flask 1',
    'Flask 2': 'Flask 2',
    'Charm 1': 'Charm 1',
    'Charm 2': 'Charm 2',
    'Charm 3': 'Charm 3'
  },

  // ui/strings.js: atributos no meio de uma frase
  attributes: {
    Str: 'Strength',
    Dex: 'Dexterity',
    Int: 'Intelligence'
  },

  // ui/strings.js: de onde veio um mod
  origins: {
    fractured: 'fractured',
    desecrated: 'desecrated',
    crafted: 'crafted'
  },

  // ui/strings.js: etiquetas prontas
  marks: {
    keep: 'Keep',
    sell: 'Sell',
    other_character: 'Other character'
  },

  // ui/app.js: tipos de dano
  elements: {
    Physical: 'Physical',
    Fire: 'Fire',
    Cold: 'Cold',
    Lightning: 'Lightning',
    Chaos: 'Chaos'
  },

  // ui/strings.js: efeitos de uma ação
  effects: {
    CombinedDPS: 'DPS',
    TotalEHP: 'Effective HP',
    SpiritUnreserved: 'Free Spirit',
    Resists: 'Resistances'
  },

  // ui/strings.js: o que o número principal conta, quando não é dano por segundo comum
  measures: {
    dot: 'This is damage over time: Path of Building adds up what the target takes per second.',
    use: 'This is the damage of each use, not per second: Path of Building does not calculate how often you use this skill.',
    totem: 'This is the damage of one totem or ballista. With more than one out, the total is higher.',
    minion: 'This is the damage of one minion. With more than one out, the total is higher.'
  },

  // ui/strings.js: tipos de item do Mercado, na ordem em que aparecem
  kinds: {
    Currency: 'Currency',
    UncutGems: 'Uncut Gems',
    LineageSupportGems: 'Lineage Supports',
    Essences: 'Essences',
    Runes: 'Runes',
    SoulCores: 'Soul Cores',
    Idols: 'Idols',
    Ritual: 'Omens',
    Fragments: 'Fragments',
    Breach: 'Breach',
    Abyss: 'Abyss',
    Delirium: 'Delirium',
    Expedition: 'Expedition',
    Verisium: 'Verisium'
  },

  // ui/strings.js: condições de luta do Path of Building
  conditions: {
    conditionFullLife: 'You are on full life',
    conditionLowLife: 'You are on low life',
    onLeyline: 'You are on a Leyline',
    monsterPower: 'Monster Power',
    usePowerCharges: 'You keep Power Charges',
    useFrenzyCharges: 'You keep Frenzy Charges',
    useEnduranceCharges: 'You keep Endurance Charges',
    conditionSprinting: 'You are sprinting',
    buffOnslaught: 'You have Onslaught',
    buffArcaneSurge: 'You have Arcane Surge',
    buffUnholyMight: 'You have Unholy Might',
    buffChaoticMight: 'You have Chaotic Might',
    buffAdrenaline: 'You have Adrenaline',
    guardAmount: 'Guard',
    conditionOnConsecratedGround: 'You are on Consecrated Ground',
    conditionHitMeleeRecently: 'You hit with melee recently',
    conditionStunnedRecently: 'You were stunned recently',
    conditionShapeshifted: 'You are shapeshifted',
    conditionInfusionConsumedRecently: 'You consumed an infusion recently',
    conditionBeenHitRecently: 'You were hit recently',
    conditionTriggeredSkillRecently: 'You triggered a skill recently',
    conditionEnemyDazed: 'The target is Dazed',
    conditionEnemyMaimed: 'The target is Maimed',
    conditionEnemyBlinded: 'The target is Blinded',
    conditionEnemyPinned: 'The target is Pinned',
    conditionEnemyBurning: 'The target is Burning',
    conditionEnemyIgnited: 'The target is Ignited',
    conditionEnemyChilled: 'The target is Chilled',
    conditionEnemyFrozen: 'The target is Frozen',
    conditionEnemyShocked: 'The target is Shocked',
    conditionEnemyIntimidated: 'The target is Intimidated',
    conditionEnemyCrushed: 'The target is Crushed',
    conditionEnemyUnnerved: 'The target is Unnerved',
    conditionEnemyCoveredInAsh: 'The target is Covered in Ash',
    conditionEnemyCoveredInFrost: 'The target is Covered in Frost'
  },

  // ui/strings.js: os códigos de erro que vêm do Rust
  errors: {
    engine_start_failed: 'The PoB engine did not start. Check that the vendor/ folder is complete.',
    engine_stopped: 'The PoB engine stopped halfway through. Try again.',
    engine_protocol: 'The PoB engine gave an unexpected answer. Try again.',
    engine_failed: 'PoB failed to calculate: {message}',
    unknown_item: 'The app did not recognize the item.',
    unknown_item_in: 'The app did not recognize the item in {place}.',
    unknown_slot: 'Unknown slot: {slot}.',
    empty_slot: 'There is nothing in {place}: equip an item or say the base.',
    no_trade_category: 'The trade site has no category for {place}.',
    no_jewel_socket: 'The character’s tree has no allocated jewel socket.',
    set_does_not_fit: 'These pieces do not fit together: two need the same slot.',
    does_not_fit: 'It does not fit in any slot of the character.',
    build_unreadable: 'Could not read the build {path}.',
    build_invalid: 'The build file is damaged. Save it again in PoB.',
    no_main_skill: 'The build has no gems in the main skill.',
    hit_impossible: 'With your current defences, no {element} damage gets through at that value. Check the number or select “Before defences”.',
    hit_impossible_physical: 'With your current defences, no physical damage gets through at that value. Check the number or select “Before defences”.',
    root_not_found: 'The Path of Building folder was not found. Reinstall the app.',
    no_builds: 'No builds yet. Save a character in Path of Building.',
    invalid_build_name: 'Invalid build name: {name}.',
    build_not_found: 'The build {name} was not found.',
    unknown_stage: 'This build no longer has that stage.',
    file_failed: 'Could not read or write {path}.',
    file_invalid: 'The file {path} is damaged.',
    missing_result: 'PoB did not return the result of {name}.',
    unknown_stat: 'The trade site has no filter for "{text}".',
    no_useful_mods: 'No mod in {place} improves the chosen goal.',
    support_not_socketed: '{name} is not in the main skill.',
    invalid_argument: 'Invalid request. Check the fields and try again.',
    too_many_jobs: 'Send 1 to {max} scenarios.',
    already_collecting: 'Already recalculating.',
    agent_not_installed: '{agent} was not found on this computer.',
    agent_start_failed: 'Could not start {agent}.',
    agent_busy: 'Still answering the previous question.',
    agent_stopped: 'The agent stopped: {reason}',
    agent_silent: 'The agent stopped with an error.',
    agent_io: 'The conversation with the agent failed. Try again.',
    overreach: 'The agent tried to run a command on your computer, and the app ended the answer.',
    unknown_agent: 'Unknown agent.',
    invalid_session: 'This conversation cannot continue. Start a new one.',
    exway_missing: 'exway was not found next to the app. Reinstall the app.',
    shortcut_invalid: 'The shortcut {keys} is not valid.',
    shortcut_needs_modifier: 'Add Ctrl, Alt or Shift, so it does not get in the way of the game.',
    shortcut_in_use: 'The shortcut {keys} is already used by another program.',
    craft_unique: 'Unique items cannot get new mods.',
    no_item: 'The game copied nothing. Keep the mouse still over a stack or an item and press again. Each press reads one.',
    not_an_item: 'What you copied is not an item.',
    not_in_english: 'The game copied this item in another language, and the app only reads the English text. Set the game language to English and copy it again.',
    clipboard_busy: 'Another program is using the clipboard. Press again.',
    not_a_build: 'This is not a Path of Exile 2 build. Paste a Path of Building link or code.',
    not_a_guide: 'Choose 1 to 100 .build files.',
    not_a_guide_named: '{name} is not a guide file. Choose the ones that end in .build.',
    unknown_build_link: 'This link has no Path of Building code. On poe.ninja, open the character and copy the code under “Path of Building”.',
    download_failed: 'The build site did not answer. Try again or paste the code.',
    not_a_picture: 'The app cannot read this picture. Use PNG, JPEG or WebP.',
    no_stash_tab: 'No stash tab with items of known price was recognized. Leave the tab open with nothing in front of it.',
    game_not_in_front: 'Press it with the game in front and the stash tab open.',
    shortcut_repeated: 'The shortcut {keys} already belongs to another action of the app.',
    no_game_log: 'Client.txt is not there. Choose the Path of Exile 2 folder.',
    autostart_failed: 'Windows did not allow the change to startup. Try again.',
    tray_failed: 'Could not add the tray icon. The app still closes with the window.',
    no_pob_folder: 'The Path of Building builds folder was not found on this computer. Copy the code and import it there.',
    no_prices: 'poe.ninja did not answer and there are no saved prices yet. Try again.',
    no_price: 'The exchange has no price for {name}.',
    invalid_model: 'The agent does not accept this model.',
    video_no_program: 'yt-dlp was not found on this computer. Install it from the link below or choose the caption file.',
    video_link: 'Use the https link of a single video, from a video site. Playlists and channels do not work.',
    video_no_captions: 'There are no captions, and the app cannot build the steps without them. Use another video or a .vtt or .srt file.',
    video_too_long: 'The captions are too long. The limit is about five hours of speech.',
    video_slow: 'The site took too long. Try again or choose the caption file.',
    video_failed: 'The site did not provide the captions: {reason}. The app does not work around blocks: choose the caption file.',
    video_cancelled: 'Reading cancelled.',
    video_busy: 'Already reading other captions.',
    link_refused: 'Only https links can be opened.',
    link_failed: 'Could not open the browser.',
    update_failed: 'Could not reach the update server.',
    up_to_date: 'You already have the latest version.'
  },

  // ui/strings.js: custo de uma ação
  costs: {
    free: 'free',
    trade: 'trade',
    gems: { one: '{n} gem', other: '{n} gems' },
    points: { one: '{n} point', other: '{n} points' }
  },

  // ui/strings.js: o resto
  strings: {
    ignored_mods: { one: '{n} mod not counted', other: '{n} mods not counted' },
    own_stage: 'Your character',
    act: 'Act',
    level: 'level',
    early_maps: 'Early maps',
    tree_and_class: 'Tree and class',
    damage_per_use: 'Damage per use',
    measured_part: 'Measured part: {part}.',
    wrong_weapon: 'The equipped weapon does not work with it.',
    pob_says: 'Path of Building says: {reason}.',
    no_damage: 'It may be an aura, a mark or a buff that comes from an item.',
    quests_title: 'Have you done these {count} quests?',
    quests_why: 'They give Spirit, life and resistance, and are unchecked in your build. If you did them, check them in Path of Building, Config tab, and recalculate. Nothing changes in game.',
    resists_title: 'Cap your resistances with {places}',
    resists_why: '{names} are the pieces that carry the least DPS and effective HP today.',
    swap_title: 'Swap {from} for {to}',
    swap_least: 'Of the supports that add damage, {from} adds the least: {worth} DPS.',
    swap_none: '{from} adds no DPS.',
    swap_best: '{to} was the best of the {tried} tested in its place.',
    swap_lacks: 'You need {amount} more {attribute}.',
    raise_title: 'Raise {gem} from {from} to {to}',
    raise_why: 'Level {to} already fits your level {level} and your attributes.',
    disable_title: 'Turn off {gem}',
    disable_after: 'Turn off {gem}, only after {after}',
    disable_why: 'It is not in the build you follow and reserves {amount} Spirit.'
  },

  // ui/ui.js
  ui: {
    current: 'current',
    one_less: 'One less',
    one_more: 'One more',
    unseen: { one: 'Notifications, {n} unread', other: 'Notifications, {n} unread' },
    save_info: '{build}, saved {ago}',
    engine_on: 'Path of Building engine running',
    engine_off: 'Path of Building engine stopped',
    new: 'new'
  },

  // ui/app.js
  app: {
    str: 'Strength',
    dex: 'Dexterity',
    int: 'Intelligence',
    open_app: 'Open this in the app.',
    left_list: '{name} left the list',
    item: 'Item',
    looks_tagged: '{name} looks like an item you tagged. Is it the same one?',
    measured: '{name} measured',
    same_dps: 'same DPS',
    lacks: '{amount} {attribute} missing',
    below_cap: 'Below {cap}%: {list}',
    needs: '{name}: {amount} missing'
  },

  // ui/look-settings.js
  look: {
    title: 'Reading',
    note: 'Applies to the app and to the card over the game.',
    language: 'Language',
    system: 'Same as system',
    portuguese: 'Português',
    english: 'English',
    contrast: 'High contrast',
    on: 'On',
    off: 'Off',
    text_size: 'Text size',
    easy_font: 'Easier to read font',
    easy_font_note: 'Similar letters, like I, l and 1, look more different'
  },

  // ui/notifications.js
  notifications: {
    name_offer: 'Purchase request',
    note_offer: 'When someone sends the purchase message in game',
    text_offer: { one: 'Someone wants to buy an item of yours', other: '{n} purchase requests' },
    name_trade: 'Trade accepted',
    note_trade: 'When a direct trade ends',
    text_trade: { one: 'Trade accepted', other: '{n} trades accepted' },
    name_price: 'Target price',
    note_price: 'When a Market favorite crosses the price you set',
    text_price: '{count} favorites crossed the target price',
    name_version: 'New version',
    note_version: 'When there is a version of the app to install',
    text_version: 'Version {version} is ready',
    on_target: '{name} hit the target: {price} {coin}',
    on_target_thin: '{name} hit the target: {price} {coin}, low trade volume',
    target: 'Target price',
    no_target: 'no target',
    target_coin: 'Target price currency',
    warn_me: 'Notify me',
    drop_target: 'Remove the target price',
    target_about: 'The app notifies you when the price crosses this value, up or down.',
    target_once: 'One notification a day, on the first crossing.',
    target_off: 'Target price notifications are off in Settings.',
    above_zero: 'Type a price above zero.',
    target_kept: 'Target saved',
    target_kept_on: 'Target saved, and price notifications were turned on',
    target_gone: '{name} has no target price now',
    title: 'Notifications',
    about_windows: 'With the app in front, in the island at the top, without sound. With the app behind the game, with sound and through Windows.',
    about_island: 'With the app in front, in the island at the top, without sound. With the app behind the game, with sound and in the island list.',
    sound: 'Sound {volume}%',
    no_sound: 'No sound',
    needs_log: 'Needs the game log, under “Game log”',
    volume_of: 'Volume: {name}',
    quiet_hour: 'Mute for one hour',
    quiet_end: 'Unmute',
    quiet_until: 'Muted until {time}. Notifications stay in the list.'
  },

  // ui/pages/settings.js
  settings: {
    today: 'today',
    yesterday: 'yesterday',
    days_ago: '{days} days ago',
    saved: 'saved {ago}',
    latest_plan: 'The latest for your ascendancy',
    latest_plan_note: 'The app chooses by itself',
    paste_hint: 'Paste a Path of Building link or code',
    paste_label: 'Build link or code',
    import_go: 'Import and measure',
    import_sites: 'Maxroll, pobb.in, poe.ninja, pob.codes and poe2db',
    importing: 'Importing',
    imported: '{name} imported',
    measuring: 'Measuring gear, supports and levels. It takes a minute or two.',
    pob_opening: 'Opening Path of Building. Choose the build',
    pob_listed: 'It is in the Path of Building list as',
    code_copied: 'Code copied. Paste it in Import/Export, in Path of Building',
    name_captureKey: 'Measure an item',
    note_captureKey: 'How much it changes on your character',
    name_craftKey: 'Craft idea',
    note_craftKey: 'The next step for the item and the price of the currency',
    name_tabKey: 'Read the stash tab',
    note_tabKey: 'One picture of the open tab, read on this computer',
    name_areaKey: 'Show the current area',
    note_areaKey: 'Permanent rewards and rules of where you are, from the game log',
    key_taken: 'Another program already uses this shortcut. Choose another one.',
    key_change: 'Change the shortcut: {name}',
    key_pick: 'Choose keys',
    key_of: 'Shortcut: {name}',
    key_press: 'Press the keys',
    key_help: 'Use Ctrl, Alt or Shift with another key. Esc cancels.',
    key_changed: 'Shortcut changed',
    key_off: 'Shortcut turned off',
    other_active: 'In use now, already the main one on the card',
    other_gone: 'The build is no longer in Path of Building',
    other_drop: 'Remove {name} from the card',
    other_add: 'Add a character',
    other_none: 'No other character saved.',
    other_cost: 'Uses a second engine, with 300 to 750 MB of memory. It opens on the first measurement and closes after 2 idle minutes.',
    version: 'version {version}',
    in_use: 'in use',
    privacy_local: 'Your character, stash, saved builds, history and wishlist stay on this computer. They only go along with the questions you ask the assistant, and you can turn off each one except the character.',
    privacy_net: 'The app downloads prices from {ninja}, icons from {db}, the build of the link you paste and its own updates.',
    privacy_reads: 'The calculations are from Path of Building Community. The item and the stash tab are only read when you press a shortcut. The picture of the tab is not saved or sent. The game log is only read if you allow it.',
    only_app: 'Settings only exist in the installed app.',
    character: 'Character',
    character_note: 'The build the app measures, saved in your Path of Building.',
    open_in_pob: 'Open in Path of Building',
    copy_code: 'Copy the code',
    import_note: 'Bring a character with a link or code. Signing in to the game account stays in Path of Building: GGG is not approving new applications.',
    guide: 'Guide',
    guide_note: 'The build you follow. It shows up in Leveling and in the Passive tree.',
    guide_send: 'Add files',
    guide_how: 'How to bring another guide',
    keys: 'In-game shortcuts',
    keys_note: 'For an item, keep the mouse over it and press. The app reads once per press.',
    others: 'Other characters',
    others_note: 'The item card also shows the gain on them. Up to three.',
    log: 'Game log',
    assistant_note: 'Uses the account you already have. The app does not ask for or store a key.',
    agent: 'Agent',
    no_agent: 'No agent on this computer. Install {claude} or {codex} and sign in to your account in the terminal.',
    shared: 'What the assistant can read',
    shared_note: 'Only when you ask, and the answer says what it used. Turning one off applies to the next reads: what it already read stays in the conversation.',
    update: 'Update',
    privacy: 'Privacy',
    model_of: '{agent} model',
    model: 'Model',
    keep_using: 'You can keep using the app.',
    takes: 'It takes a minute or two.',
    recalculating: 'Recalculating',
    use_and_measure: 'Use and recalculate',
    app_version: 'Version {version}',
    version_ready: '{version} is ready',
    version_newest: 'up to date',
    looking: 'Checking…',
    install: 'Install and reopen',
    look_now: 'Check now',
    downloading: 'Downloading…',
    downloading_part: 'Downloading {part}%',
    installing: 'Installing…'
  },

  // ui/pages/ledger.js
  ledger: {
    category_farm: 'Farm',
    category_sale: 'Sale',
    category_purchase: 'Purchase',
    category_craft: 'Craft',
    category_other: 'Other',
    csv_head: 'Date,Time,League,Item,Amount,Price in divine,Value in divine,Category',
    tab_with: 'tab with {items}',
    tab_more: '{count} more',
    gain: 'Earnings',
    kept_safe: 'The app does not touch what is saved.',
    read_twice: 'Read your stash tabs when you start playing and again when you stop. The app only compares the ones you read both times.',
    left_out: { one: '{n} tab left out, with a single count: {tabs}.', other: '{n} tabs left out, with a single count: {tabs}.' },
    in_doubt: 'Left out, because the reading had no name for it: {items}.',
    unpriced: { one: '{n} item without a price left out of the values.', other: '{n} items without a price left out of the values.' },
    unmoved: { one: '{n} item left out of the price change, without a price in one of the counts.', other: '{n} items left out of the price change, without a price in one of the counts.' },
    came: 'In',
    went: 'Out',
    balance: 'Balance',
    per_hour: 'Balance per hour',
    span: { one: 'Between {from} and {to}, in {n} tab.', other: 'Between {from} and {to}, in {n} tabs.' },
    moved: 'Apart from that, the price change of what was already stored: <b class="b">{value}</b>.',
    count_again: 'Count again at the end of the session.',
    at: 'at {time}',
    drop_count: 'Remove the {time} count',
    count_dropped: '{time} count removed',
    say_origin: { one: 'Say where {n} item came from', other: 'Say where {n} items came from' },
    came_and_went: 'In and out',
    nothing_changed: 'Nothing changed between the two counts.',
    counts: 'Counts',
    see_sale: 'View sale',
    category_of: 'Category of {name}',
    drop_entry: 'Remove {name}',
    from_sale: 'from {name}',
    sold_item: 'a sold item',
    top_note: 'values in divine, at the price of the time of each count or sale',
    export: 'Export CSV',
    only_app: 'The ledger only exists in the installed app.',
    cannot_open: 'Could not open the ledger',
    no_sessions: 'The app does not know when you played yet',
    no_sessions_note: 'Without the sessions, it cannot compare the start with the end.',
    open_session: 'Open Session',
    nothing: 'Nothing to record yet',
    nothing_note: 'Read your stash tabs when you start playing and again when you stop. What came in and went out shows up here.',
    where_from: 'Where did it come from?',
    came_by: 'Came from',
    went_by: 'Went to',
    origin_of: 'Origin of {name}',
    all_came: 'Everything that came in',
    all_went: 'Everything that went out',
    by_day: 'Running balance, day by day',
    entries: 'Entries',
    by_category: 'By category',
    category: 'Category',
    total: 'Total',
    total_unpriced: { one: '{n} entry without a price left out of the total.', other: '{n} entries without a price left out of the total.' },
    totals_later: 'Totals show up once you say where each item came from.',
    saved_in: 'Spreadsheet saved to {path}',
    posted: { one: '{n} item recorded as {category}', other: '{n} items recorded as {category}' },
    entry_gone: '{name} left the ledger'
  },

  // ui/pages/character.js
  character: {
    today_values: 'today’s values'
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
