-- Uso: luajit calc.lua jobs.json | luajit calc.lua --serve  (cwd = vendor/pob/src)
local json = require("dkjson")
local serving = arg[1] == "--serve"
local jobs = serving and { fix_whirling = os.getenv("POB_PURO") ~= "1" } or json.decode(io.open(arg[1]):read("*a"))
-- o LuaJIT atual não aceita a primeira linha "#@" dos arquivos do PoB
function dofile(path)
  local f = assert(io.open(path))
  local src = f:read("*a"):gsub("^#[^\n]*", "")
  f:close()
  return assert(loadstring(src, "@" .. path))()
end
dofile("HeadlessWrapper.lua")

-- o PoB 0.26.0 não marca o Whirling Blades como projétil, e o dano de projétil fica de fora
if jobs.fix_whirling then
  local flags = data.skills.WhirlingBladesPlayer.statSets[1].baseFlags
  flags.attack, flags.projectile = true, true
end

local KEYS = { "CombinedDPS", "TotalDPS", "AverageDamage", "Speed", "CritChance", "Life", "EnergyShield",
  "Mana", "FireResist", "ColdResist", "LightningResist", "ChaosResist", "Str", "Dex", "Int", "ReqStr", "ReqDex",
  "ReqInt", "Spirit", "SpiritUnreserved", "Evasion", "Armour", "TotalEHP", "ManaLeechGainRate", "LifeLeechGainRate",
  "EffectiveMovementSpeedMod", "CritMultiplier", "HitChance", "ManaCost", "ManaUnreserved", "LifeUnreserved",
  "PhysicalMaximumHitTaken", "FireMaximumHitTaken", "ColdMaximumHitTaken", "LightningMaximumHitTaken",
  "ChaosMaximumHitTaken", "EvadeChance", "BlockChance", "SpellSuppressionChance", "LifeRegenRecovery", "Accuracy",
  "ManaRegenRecovery", "AreaOfEffectRadiusMetres" }
local DAMAGE = { "Physical", "Lightning", "Cold", "Fire", "Chaos" }

local function rebuild()
  build.buildFlag = true
  runCallback("OnFrame")
end

local function node_ids(version)
  local ids = {}
  for id, node in pairs(__mainObject__.main:LoadTree(version).nodes) do
    if node.stringId then ids[node.stringId] = id end
  end
  return ids
end

local function with_nodes(xml, job)
  local ids = node_ids(xml:match('treeVersion="([^"]+)"'))
  return (xml:gsub('(<Spec [^>]-nodes=")([^"]*)', function(head, nodes)
    local list = {}
    if job.passives then
      for _, sid in ipairs(job.passives) do list[#list + 1] = ids[sid] end
    else
      list[1] = nodes
    end
    for _, id in ipairs(job.nodes or {}) do list[#list + 1] = id end
    return head .. table.concat(list, ",")
  end, 1))
end

-- XML do build que está na memória sem nenhum cenário aplicado
local clean

local function run(xml, job)
  if job.passives or job.nodes then xml = with_nodes(xml, job) end
  if clean ~= xml then loadBuildFromXML(xml, "lab") end
  clean = nil
  local groups, input = build.skillsTab.socketGroupList, build.configTab.input
  local selected, level, auto, mods = build.mainSocketGroup, build.characterLevel, build.characterLevelAutoMode, input.customMods
  for slot, text in pairs(job.items or {}) do
    if text == "" then
      build.itemsTab.slots[slot]:SetSelItemId(0)
    else
      local item = new("Item"):Item(text)
      assert(item.base, "item nao reconhecido em " .. slot)
      build.itemsTab:AddItem(item, true)
      build.itemsTab.slots[slot]:SetSelItemId(item.id)
    end
  end
  for key, value in pairs(job.config or {}) do input[key] = value end
  if job.mods then input.customMods = job.mods end
  if job.mods or job.config then build.configTab:BuildModList() end
  if job.level then
    build.characterLevel = job.level
    build.characterLevelAutoMode = false
  end
  if job.group then build.mainSocketGroup = job.group end
  local disabled = {}
  for _, i in ipairs(job.disable or {}) do
    disabled[i], groups[i].enabled = groups[i].enabled, false
  end
  if job.skill then
    -- o grupo colado substitui o original: com os dois ligados, os requisitos dos suportes contam em dobro
    local original = groups[selected]
    if original and original.gemList[1] and job.skill:find(original.gemList[1].nameSpec, 1, true) == 1 then
      disabled[selected], original.enabled = original.enabled, false
    end
    build.skillsTab:PasteSocketGroup(job.skill)
    build.mainSocketGroup = #groups
  end
  rebuild()
  local out, res = build.calcsTab.mainOutput, { name = job.name }
  for _, k in ipairs(KEYS) do
    if type(out[k]) == "number" then res[k] = out[k] end
  end
  res.damage = {}
  local hand = out.MainHand or out
  for _, t in ipairs(DAMAGE) do
    res.damage[t] = hand[t .. "HitAverage"] or 0
  end
  local group = build.skillsTab.socketGroupList[build.mainSocketGroup]
  res.skill = group and group.displayLabel
  local main = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player.mainSkill
  res.supports = {}
  for _, effect in ipairs(main and main.effectList or {}) do
    if effect.grantedEffect.support then
      table.insert(res.supports, effect.grantedEffect.name)
    end
  end
  -- itens, config e árvore não se desfazem com segurança: o próximo cenário recarrega o XML
  if not (job.items or job.config or job.passives or job.nodes) then
    if job.skill then table.remove(groups) end
    for i, enabled in pairs(disabled) do groups[i].enabled = enabled end
    build.mainSocketGroup, build.characterLevel, build.characterLevelAutoMode = selected, level, auto
    if job.mods then
      input.customMods = mods
      build.configTab:BuildModList()
    end
    clean = xml
  end
  return res
end

local ATTRS = { "Str", "Dex", "Int" }

-- Catálogo do PoB: todas as gemas, e as recompensas de quest desmarcadas no build
local function catalog(xml)
  if clean ~= xml then loadBuildFromXML(xml, "lab") end
  clean = xml
  local res = { name = "catalog", gems = {}, quests = {} }
  for _, gem in pairs(data.gems) do
    local color, top = "White", 0
    for _, a in ipairs(ATTRS) do
      if (gem["req" .. a] or 0) > top then color, top = a, gem["req" .. a] end
    end
    local effect = gem.grantedEffect
    res.gems[gem.name] = { color = color, tags = gem.tagString or "", tier = gem.Tier or 0,
      support = effect and effect.support or false, lineage = effect and effect.isLineage or false,
      id = (gem.gameId or ""):match("[^/]*$") }
  end
  for key, value in pairs(build.configTab.input) do
    if key:find("^quest") and value == false then table.insert(res.quests, key) end
  end
  return res
end

local function base_of(name)
  local found = data.itemBasesByName[name]
  if found then return name, found[1] end
  local best
  for key in pairs(data.itemBasesByName) do
    if name:find(key, 1, true) and (not best or #key > #best) then best = key end
  end
  if best then return best, data.itemBasesByName[best][1] end
end

-- Requisitos por nível de gema e por base; `uniques` e `passives` resolvem nome -> base e stringId -> nó
local function lookup(xml, ask)
  -- sem a marca, uma tabela vazia viraria lista no JSON
  local function map() return setmetatable({}, { __jsontype = "object" }) end
  local res = { name = "lookup", gems = map(), bases = map(), uniques = map(), passives = map() }
  local by_name = {}
  for _, gem in pairs(data.gems) do by_name[gem.name] = gem end
  for _, name in ipairs(ask.gems) do
    local gem = by_name[name]
    local effect, levels = gem and gem.grantedEffect, {}
    for lv = 1, effect and 21 or 0 do
      local row = effect.levels[lv]
      if row then
        local char = row.levelRequirement or 0
        local entry = { level = lv, char = char }
        for _, a in ipairs(ATTRS) do entry[a] = calcLib.getGemStatRequirement(char, gem["req" .. a], effect.support) end
        levels[#levels + 1] = entry
      end
    end
    if #levels > 0 then res.gems[name] = levels end
  end
  local wanted = {}
  for _, name in ipairs(ask.uniques) do wanted[name] = true end
  for _, list in pairs(data.uniques) do
    for _, text in ipairs(type(list) == "table" and list or {}) do
      local name, base = tostring(text):match("^%s*([^\n]+)\n([^\n]+)")
      if wanted[name] then res.uniques[name] = base end
    end
  end
  local bases = { unpack(ask.bases) }
  for _, base in pairs(res.uniques) do bases[#bases + 1] = base end
  for _, name in ipairs(bases) do
    local key, base = base_of(name)
    if base then
      res.bases[name] = { base = key, level = base.req.level or 0, Str = base.req.str or 0, Dex = base.req.dex or 0, Int = base.req.int or 0 }
    end
  end
  local ids = node_ids(xml:match('treeVersion="([^"]+)"'))
  for _, sid in ipairs(ask.passives) do res.passives[sid] = ids[sid] end
  return res
end

local function plain(text)
  return (tostring(text):gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", ""):gsub("{[^}]*}", ""))
end

-- Busca no banco do PoB: gemas, únicos e notáveis que contêm todas as palavras pedidas
local function search(xml, ask)
  local words, found = {}, {}
  for word in ask.text:lower():gmatch("%S+") do words[#words + 1] = word end
  local function consider(kind, name, text)
    if ask.kind and ask.kind ~= kind then return end
    local where, low = name:lower(), text:lower()
    local score = 0
    for _, word in ipairs(words) do
      if where:find(word, 1, true) then score = score + 10
      elseif low:find(word, 1, true) then score = score + 1
      else return end
    end
    if where == ask.text:lower() then score = score + 1000 end
    found[#found + 1] = { kind = kind, name = name, text = text, score = score }
  end
  for _, gem in pairs(data.gems) do
    local effect = gem.grantedEffect
    local lines = { effect and effect.description or "", "Tags: " .. (gem.tagString or "") }
    for _, set in ipairs(effect and effect.statSets or {}) do
      for _, stat in ipairs(set.constantStats or {}) do lines[#lines + 1] = stat[1] .. ": " .. tostring(stat[2]) end
    end
    consider(effect and effect.support and "support" or "skill", gem.name, plain(table.concat(lines, "\n")))
  end
  for _, list in pairs(data.uniques) do
    for _, raw in ipairs(type(list) == "table" and list or {}) do
      local text = plain(raw):gsub("^%s+", "")
      consider("unique", text:match("^[^\n]+") or "?", text)
    end
  end
  for _, node in pairs(__mainObject__.main:LoadTree(xml:match('treeVersion="([^"]+)"')).nodes) do
    if (node.type == "Notable" or node.type == "Keystone") and node.dn then
      consider("passive", node.dn, (node.ascendancyName and node.ascendancyName .. "\n" or "") .. plain(table.concat(node.sd or {}, "\n")))
    end
  end
  table.sort(found, function(a, b) return a.score > b.score or (a.score == b.score and a.name < b.name) end)
  local res = { name = "search", total = #found, found = {} }
  for i = 1, math.min(#found, ask.limit or 12) do
    found[i].score = nil
    res.found[i] = found[i]
  end
  return res
end

-- Todos os filtros de mod do trade, da lista que o PoB distribui
local function trade_stats()
  local res = { name = "trade_stats", stats = {} }
  for _, group in ipairs(LoadModule("Data/TradeSiteStats")) do
    for _, entry in ipairs(group.entries or {}) do
      res.stats[#res.stats + 1] = { entry.id, plain(entry.text) }
    end
  end
  return res
end

local GOALS = { damage = { 1, 0 }, defence = { 0, 1 }, balanced = { 1, 1 } }

local function scorer(goal, base)
  local dps, ehp = unpack(GOALS[goal] or GOALS.balanced)
  return function(out, from)
    return dps * ((out.CombinedDPS or 0) - (from.CombinedDPS or 0)) / math.max(base.CombinedDPS or 0, 1)
      + ehp * ((out.TotalEHP or 0) - (from.TotalEHP or 0)) / math.max(base.TotalEHP or 0, 1)
  end
end

local function item_from(text)
  local item = new("Item"):Item(text)
  assert(item.base, "não reconheci o item")
  return item
end

-- Quanto cada mod possível no espaço vale para este personagem, por unidade, num item liso da mesma base
local function weigh(xml, ask)
  if clean ~= xml then loadBuildFromXML(xml, "lab") end
  clean = xml
  local slot = assert(build.itemsTab.slots[ask.slot], "espaço desconhecido: " .. tostring(ask.slot))
  local current = build.itemsTab.items[slot.selItemId]
  assert(current or ask.base, "não há nada em " .. ask.slot .. "; diga a base do item")
  local blank = item_from("Rarity: RARE\nLiso\n" .. (ask.base or current.baseName))
  local option, category = LoadModule("Classes/TradeHelpers").getTradeCategory(ask.slot, blank)
  assert(category, "o trade não tem categoria para " .. ask.slot)
  local calc, base = build.calcsTab:GetMiscCalculator()
  local empty = calc({ repSlotName = ask.slot, repItem = blank })
  local score, mods, seen = scorer(ask.goal, base), {}, {}
  for _, entry in pairs(LoadModule("Data/QueryMods").Explicit) do
    local range, id = entry[category], entry.tradeMod.id
    if range and not seen[id] then
      seen[id] = true
      local value = math.ceil((range.min + range.max) / 2)
      local line = entry.specialCaseData.overrideModLine or entry.tradeMod.text
      line = line:gsub("%(Local%)", ""):gsub("%+?#", ((entry.usePositiveSign or line:find("+#", 1, true)) and value >= 0 and "+" or "") .. value)
      blank.explicitModLines[1] = { line = line, custom = true }
      blank:BuildAndParseRaw()
      local gain = score(calc({ repSlotName = ask.slot, repItem = blank }), empty)
      if value ~= 0 and gain > 1e-4 then
        mods[#mods + 1] = { id = id, text = plain(entry.tradeMod.text), value = value, gain = gain * 100, weight = gain * 1000 / value }
      end
    end
  end
  table.sort(mods, function(a, b) return a.gain > b.gain or (a.gain == b.gain and a.id < b.id) end)
  return { name = "weigh", category = option, base = blank.baseName, mods = mods, current = score(base, empty) * 1000 }
end

local EQUIPPED = { "Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Ring 3", "Belt" }
local RATED = { "CombinedDPS", "Life", "EnergyShield", "TotalEHP", "FireResist", "ColdResist", "LightningResist", "ChaosResist", "SpiritUnreserved" }

-- Itens copiados do jogo ou do trade, cada um no melhor espaço em que cabe
local function rate(xml, ask)
  if clean ~= xml then loadBuildFromXML(xml, "lab") end
  clean = xml
  local calc, base = build.calcsTab:GetMiscCalculator()
  local score, overall, res = scorer(ask.goal, base), scorer("balanced", base), { name = "rate", items = {} }
  for i, text in ipairs(ask.items) do
    local ok, entry = pcall(function()
      local item, best = item_from(text)
      for _, slot in ipairs(EQUIPPED) do
        if build.itemsTab.slots[slot] and build.itemsTab:IsItemValidForSlot(item, slot) and (not ask.slot or ask.slot == slot) then
          local out = calc({ repSlotName = slot, repItem = item })
          -- o equilíbrio desempata: pela defesa, uma arma vale o mesmo nas duas mãos
          local value, tie = score(out, base), overall(out, base)
          if not best or value > best.score or (value == best.score and tie > best.tie) then
            best = { slot = slot, score = value, tie = tie, delta = {}, missing = {} }
            for _, k in ipairs(RATED) do best.delta[k] = (out[k] or 0) - (base[k] or 0) end
            for _, a in ipairs(ATTRS) do
              best.missing[a] = math.max(0, (out["Req" .. a] or 0) - (out[a] or 0))
            end
          end
        end
      end
      assert(best, "não cabe em nenhum espaço do personagem")
      best.title, best.base, best.level = item.title or item.name, item.baseName, item.requirements and item.requirements.level or 0
      return best
    end)
    res.items[i] = ok and entry or { error = tostring(entry):gsub("^.-:%d+: ", "") }
  end
  return res
end

local function emit(name, fn, ...)
  local ok, res = pcall(fn, ...)
  if not ok then clean = nil end
  io.write("@@", json.encode(ok and res or { name = name, error = tostring(res) }), "\n")
end

local function batch(request)
  local file = assert(io.open(request.build))
  local xml = file:read("*a")
  file:close()
  if request.catalog then emit("catalog", catalog, xml) end
  if request.lookup then emit("lookup", lookup, xml, request.lookup) end
  if request.search then emit("search", search, xml, request.search) end
  if request.trade_stats then emit("trade_stats", trade_stats) end
  if request.weigh then emit("weigh", weigh, xml, request.weigh) end
  if request.rate then emit("rate", rate, xml, request.rate) end
  for _, job in ipairs(request.jobs or {}) do
    emit(job.name, run, xml, job)
  end
end

if not serving then
  batch(jobs)
  return
end
io.write("@@READY\n")
io.flush()
for line in io.lines() do
  local ok, request = pcall(json.decode, line)
  if ok and request then ok, request = pcall(batch, request) end
  if not ok then io.write("@@", json.encode({ name = "pedido", error = tostring(request) }), "\n") end
  io.write("@@END\n")
  io.flush()
end
