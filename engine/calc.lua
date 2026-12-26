-- Usage: luajit calc.lua, one JSON request per line in stdin  (cwd = vendor/pob/src)
local json = require("dkjson")
-- current LuaJIT refuses the "#@" first line of the Path of Building files
function dofile(path)
  local f = assert(io.open(path))
  local src = f:read("*a"):gsub("^#[^\n]*", "")
  f:close()
  return assert(loadstring(src, "@" .. path))()
end
dofile("HeadlessWrapper.lua")
-- O Path of Building deixa a memória crescer 4 vezes antes de limpar; aqui há um jogo aberto ao lado
collectgarbage("setpause", 200)

-- Path of Building 0.26.0 does not flag Whirling Blades as a projectile, which leaves projectile damage out
if os.getenv("POB_UNPATCHED") ~= "1" then
  local flags = data.skills.WhirlingBladesPlayer.statSets[1].baseFlags
  flags.attack, flags.projectile = true, true
end

-- Path of Building 0.26.0 only reads this line when it depends on Vulnerability
local low_life = "You count as on Low Life"
if not modLib.parseModCache[low_life][1] then
  modLib.parseModCache[low_life] = { { modLib.createMod("Condition:LowLife", "FLAG", true, "") } }
end

local KEYS = { "CombinedDPS", "TotalDPS", "AverageDamage", "Speed", "CritChance", "Life", "EnergyShield",
  "Mana", "FireResist", "ColdResist", "LightningResist", "ChaosResist", "Str", "Dex", "Int", "ReqStr", "ReqDex",
  "ReqInt", "Spirit", "SpiritUnreserved", "Evasion", "Armour", "TotalEHP", "ManaLeechGainRate", "LifeLeechGainRate",
  "EffectiveMovementSpeedMod", "CritMultiplier", "HitChance", "ManaCost", "ManaUnreserved", "LifeUnreserved",
  "PhysicalMaximumHitTaken", "FireMaximumHitTaken", "ColdMaximumHitTaken", "LightningMaximumHitTaken",
  "ChaosMaximumHitTaken", "EvadeChance", "BlockChance", "SpellSuppressionChance", "LifeRegenRecovery", "Accuracy",
  "ManaRegenRecovery", "AreaOfEffectRadiusMetres" }
local OFFENCE = { "CombinedDPS", "TotalDPS", "AverageDamage", "Speed", "CritChance", "CritMultiplier", "HitChance" }
local DAMAGE = { "Physical", "Lightning", "Cold", "Fire", "Chaos" }

-- A refusal that Rust and the interface recognize by its code
local function refuse(code, message, params)
  error({ code = code, message = message, params = setmetatable(params or {}, { __jsontype = "object" }) }, 0)
end

local function item_from(text, slot)
  -- the detailed copy writes 35(31-35), and Path of Building would keep only the range
  text = text:gsub("(%d)%(%-?[%d%.]+%-%-?[%d%.]+%)", "%1")
  local item = new("Item"):Item(text)
  if not item.base and text:find("\n%-%-%-%-%-%-%-%-") and not text:find("Rarity:") then refuse("not_in_english", "the item is not in English") end
  if not item.base then refuse("unknown_item", "this text is not an item that Path of Building knows", { slot = slot }) end
  return item
end

local function slot_named(name)
  return build.itemsTab.slots[name] or refuse("unknown_slot", "unknown slot: " .. tostring(name), { slot = name })
end

local function rebuild()
  build.buildFlag = true
  runCallback("OnFrame")
end

-- Quando o Path of Building mostra o dano por uso, o dano por tempo fica fora da soma
local function with_dot(out)
  if (out.CombinedDPS or 0) == 0 and (out.TotalDotDPS or 0) > 0 then out.CombinedDPS = out.TotalDotDPS end
  return out
end

-- Minion skills leave the player's own damage at zero: the damage is on the minion
local function with_minion(out)
  local minion = with_dot(out).Minion and with_dot(out.Minion)
  if minion and (out.CombinedDPS or 0) == 0 then
    for _, k in ipairs(OFFENCE) do out[k] = minion[k] end
  end
  return out
end

local function node_ids(version)
  local ids = {}
  for id, node in pairs(__mainObject__.main:LoadTree(version).nodes) do
    if node.stringId then ids[node.stringId] = id end
  end
  return ids
end

-- Onde começa e termina a marca da árvore em uso; o build pode guardar outras antes dela
local function active_spec(xml)
  local wanted, count, from, to = tonumber(xml:match('<Tree [^>]-activeSpec="(%d+)"')) or 1, 0, nil, nil
  local first, last = xml:find("<Spec%s[^>]*>")
  while first and count < wanted do
    count, from, to = count + 1, first, last
    first, last = xml:find("<Spec%s[^>]*>", last + 1)
  end
  return from, to
end

local function tree_version(xml)
  local from, to = active_spec(xml)
  return from and xml:sub(from, to):match('treeVersion="([^"]+)"')
end

local function with_nodes(xml, job)
  local from, to = active_spec(xml)
  if not from then return xml end
  local ids = job.passives and node_ids(tree_version(xml))
  local head = xml:sub(from, to):gsub('(%snodes=")([^"]*)', function(start, nodes)
    local list = {}
    if ids then
      for _, sid in ipairs(job.passives) do list[#list + 1] = ids[sid] end
    else
      list[1] = nodes ~= "" and nodes or nil
    end
    for _, id in ipairs(job.nodes or {}) do list[#list + 1] = id end
    return start .. table.concat(list, ",")
  end, 1)
  return xml:sub(1, from - 1) .. head .. xml:sub(to + 1)
end

-- A árvore em uso trocada por outra inteira, com os pontos de cada conjunto de armas e os atributos escolhidos
local function with_tree(xml, tree)
  local from, to = active_spec(xml)
  if not from then refuse("engine_failed", "the build has no passive tree") end
  local head, body, rest = xml:sub(from, to), "", xml:sub(to + 1)
  if head:find("/>$") then
    head, rest = head:gsub("/>$", ">"), "</Spec>" .. rest
  else
    local stop = rest:find("</Spec>", 1, true)
    body, rest = rest:sub(1, stop - 1), rest:sub(stop)
  end
  head = head:gsub('%snodes="[^"]*"', ""):gsub(">$", ' nodes="' .. table.concat(tree.nodes, ",") .. '">')
  body = body:gsub("<WeaponSet%d[^>]*/>", ""):gsub("<WeaponSet%d[^>]*>%s*</WeaponSet%d>", "")
  for set, nodes in pairs(tree.sets or {}) do body = body .. ('<WeaponSet%s nodes="%s"/>'):format(set, table.concat(nodes, ",")) end
  local function chosen(name) return table.concat((tree.attributes or {})[name] or {}, ",") end
  body = body .. ('<Overrides><AttributeOverride strNodes="%s" dexNodes="%s" intNodes="%s"/></Overrides>'):format(chosen("Str"), chosen("Dex"), chosen("Int"))
  return xml:sub(1, from - 1) .. head .. body .. rest
end

-- XML of the build in memory while no scenario is applied to it
local clean
-- Path of Building keeps the calculator of the last scenario until the next rebuild
local stale = false

-- Totens e alguns buffs abrem numa parte sem dano; esta é a parte com mais dano da skill principal e o XML a que ela pertence
local part, part_of

local function use_part(group, chosen)
  group.mainActiveSkill = chosen.skill
  for _, gem in ipairs(group.gemList) do gem.statSet[chosen.effect] = chosen.set end
end

-- Testa cada parte do grupo principal quando a salva não causa dano; nil quando a salva serve ou nenhuma causa
local function strongest_part()
  local group = build.skillsTab.socketGroupList[build.mainSocketGroup]
  if not group or (with_minion(build.calcsTab.mainOutput).CombinedDPS or 0) > 0 then return end
  local saved, options, best, most = { skill = group.mainActiveSkill }, {}, nil, 0
  for i, skill in ipairs(group.displaySkillList or {}) do
    local effect = skill.activeEffect.grantedEffect
    for set in ipairs(effect.statSets or {}) do options[#options + 1] = { skill = i, effect = effect.id, set = set } end
  end
  local sets = {}
  for i, gem in ipairs(group.gemList) do sets[i] = copyTable(gem.statSet) end
  for _, option in ipairs(options) do
    use_part(group, option)
    rebuild()
    local dps = with_minion(build.calcsTab.mainOutput).CombinedDPS or 0
    if dps > most then best, most = option, dps end
  end
  group.mainActiveSkill = saved.skill
  for i, gem in ipairs(group.gemList) do gem.statSet = sets[i] end
  if best then use_part(group, best) end
  rebuild()
  return best
end

local function load_xml(xml)
  loadBuildFromXML(xml, "lab")
  if part then use_part(build.skillsTab.socketGroupList[build.mainSocketGroup], part) end
end

local function open_clean(xml)
  if clean ~= xml then
    load_xml(xml)
    if part then rebuild() end
  elseif stale then
    rebuild()
  end
  clean, stale = xml, false
end

-- The pasted text has no room for the part of the skill, or the minion, that the player chose
local PART = { "statSet", "skillPart", "skillStageCount", "skillMinion", "skillMinionItemSet", "skillMinionSkill",
  "skillMinionSkillStatSetIndexLookup" }

local function keep_part(from, to)
  if from and to and from.nameSpec == to.nameSpec then
    for _, k in ipairs(PART) do to[k] = type(from[k]) == "table" and copyTable(from[k]) or from[k] end
  end
end

-- O que o número principal conta: golpe, dano por tempo, cada uso, um totem, um minion ou nada
local function measure_of(out, main)
  if (out.CombinedDPS or 0) == 0 then return "none" end
  if out.Minion and out.CombinedDPS == out.Minion.CombinedDPS then return "minion" end
  if main and main.activeEffect.statSet.skillFlags.totem then return "totem" end
  if (out.AverageDamage or 0) == 0 and (out.TotalDotDPS or 0) > 0 then return "dot" end
  return main and main.skillData.showAverage and "use" or "hit"
end

-- Lines that Path of Building would skip without a word
local function unread_lines(mods)
  local unread = {}
  for line in mods:gmatch("[^\r\n]+") do
    local text = line:match("^%s*(.-)%s*$")
    if text ~= "" then
      local found, extra = modLib.parseMod(text)
      if not found or extra then unread[#unread + 1] = text end
    end
  end
  return unread
end

-- Mods do item que o Path of Building não entende inteiros, e que por isso ficam fora da conta
local function ignored_mods(item)
  local ignored = {}
  for _, line in ipairs(item.explicitModLines) do
    if line.extra then ignored[#ignored + 1] = line.line end
  end
  return ignored
end

-- O Path of Building só lê `input.customMods` de quem não tem nenhum bloco próprio com texto, então os mods de uma pergunta
-- entram num bloco depois dos da pessoa; sem texto, o bloco sai
local asked = { title = "ExileWay", enabled = true }
local function ask_mods(text)
  local tab = build.configTab
  local blocks = tab.configSets[tab.activeConfigSetId].customModsList
  if blocks[#blocks] == asked then table.remove(blocks) end
  asked.text = text
  if text then blocks[#blocks + 1] = asked end
end

local function run(xml, job)
  if job.tree then xml = with_tree(xml, job.tree) end
  if job.passives or job.nodes then xml = with_nodes(xml, job) end
  if clean ~= xml then load_xml(xml) end
  clean = nil
  local groups, input = build.skillsTab.socketGroupList, build.configTab.input
  local selected, level, auto = build.mainSocketGroup, build.characterLevel, build.characterLevelAutoMode
  local misfits, skipped, placed = {}, {}, {}
  for slot, text in pairs(job.items or {}) do
    local target = slot_named(slot)
    if text == "" then
      target:SetSelItemId(0)
    else
      local item = item_from(text, slot)
      build.itemsTab:AddItem(item, true)
      target:SetSelItemId(item.id)
      placed[slot] = item
      for _, line in ipairs(ignored_mods(item)) do skipped[#skipped + 1] = line end
    end
  end
  -- só depois de todas no lugar: a mão secundária depende da arma principal
  for slot, item in pairs(placed) do
    if not build.itemsTab:IsItemValidForSlot(item, slot) then misfits[#misfits + 1] = slot end
  end
  for key, value in pairs(job.config or {}) do input[key] = value end
  if job.mods then ask_mods(job.mods) end
  if job.mods or job.config then build.configTab:BuildModList() end
  if job.level then
    build.characterLevel = job.level
    build.characterLevelAutoMode = false
  end
  if job.group then build.mainSocketGroup = job.group end
  local disabled, pasted = {}, nil
  for _, i in ipairs(job.disable or {}) do
    disabled[i], groups[i].enabled = groups[i].enabled, false
  end
  if job.skill then
    -- the pasted group replaces the original: with both on, the support requirements count twice
    local original = groups[selected]
    if original and original.gemList[1] and job.skill:find(original.gemList[1].nameSpec, 1, true) == 1 then
      disabled[selected], original.enabled = original.enabled, false
    end
    build.skillsTab:PasteSocketGroup(job.skill)
    pasted = groups[#groups]
    if disabled[selected] ~= nil and original then
      keep_part(original.gemList[1], pasted.gemList[1])
      pasted.mainActiveSkill = original.mainActiveSkill
    end
    build.mainSocketGroup = #groups
  end
  rebuild()
  stale = true
  -- cada grupo é medido uma vez só, então vale procurar a parte com dano
  local found = job.group and job.group ~= selected and strongest_part()
  local out, res = with_minion(build.calcsTab.mainOutput), { name = job.name }
  if #misfits > 0 then res.misfits = misfits end
  if #skipped > 0 then res.skipped = skipped end
  -- o Path of Building tira em silêncio o ponto que não chega ao começo da classe
  local loose = {}
  for _, id in ipairs(job.tree and job.tree.nodes or {}) do
    if not build.spec.allocNodes[id] then loose[#loose + 1] = id end
  end
  if #loose > 0 then res.loose = loose end
  local unread = unread_lines(job.mods or "")
  if #unread > 0 then res.unread = unread end
  for _, k in ipairs(KEYS) do
    if type(out[k]) == "number" then res[k] = out[k] end
  end
  res.damage = {}
  local hand = out.MainHand or (out.Minion and out.CombinedDPS == out.Minion.CombinedDPS and out.Minion) or out
  res.minion = out.Minion and out.Minion.Life and { life = out.Minion.Life, ehp = out.Minion.TotalEHP } or nil
  for _, t in ipairs(DAMAGE) do
    res.damage[t] = hand[t .. "HitAverage"] or 0
  end
  local group = build.skillsTab.socketGroupList[build.mainSocketGroup]
  res.skill = group and group.displayLabel
  local main = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player.mainSkill
  res.measure, res.disabled = measure_of(out, main), main and main.disableReason
  if main and (found or part and (job.group or selected) == selected) then
    local effect, set = main.activeEffect.grantedEffect, main.activeEffect.statSet.statSet
    res.part = set and set.label ~= effect.name and effect.name .. ": " .. set.label or effect.name
  end
  res.supports = {}
  for _, effect in ipairs(main and main.effectList or {}) do
    if effect.grantedEffect.support then
      table.insert(res.supports, effect.grantedEffect.name)
    end
  end
  -- items, config and tree cannot be undone safely, so the next scenario loads the XML again
  if not (job.items or job.config or job.passives or job.nodes or job.tree or found) then
    -- the rebuild can add the skills granted by items after the pasted group
    for i = #groups, 1, -1 do
      if groups[i] == pasted then table.remove(groups, i) end
    end
    for i, enabled in pairs(disabled) do groups[i].enabled = enabled end
    build.mainSocketGroup, build.characterLevel, build.characterLevelAutoMode = selected, level, auto
    if job.mods then
      ask_mods()
      build.configTab:BuildModList()
    end
    clean = xml
  end
  return res
end

local ATTRS = { "Str", "Dex", "Int" }

local function kind_of(effect)
  local types = effect and effect.skillTypes or {}
  if types[SkillType.Minion] or types[SkillType.CreatesMinion] then return "minion" end
  return types[SkillType.Attack] and "attack" or "spell"
end

-- Every gem, and the quest rewards that are not marked in the build
local function catalog(xml)
  open_clean(xml)
  local res = { name = "catalog", gems = {}, quests = {}, patch = (latestTreeVersion:gsub("_", ".")) }
  for _, gem in pairs(data.gems) do
    local color, top = "White", 0
    for _, a in ipairs(ATTRS) do
      if (gem["req" .. a] or 0) > top then color, top = a, gem["req" .. a] end
    end
    local effect = gem.grantedEffect
    res.gems[gem.name] = { color = color, kind = kind_of(effect), tags = gem.tagString or "", tier = gem.Tier or 0,
      support = effect and effect.support or false, lineage = effect and effect.isLineage or false,
      id = (gem.gameId or ""):match("[^/]*$") }
  end
  -- o totem não ataca nem conjura: o tipo que interessa é o da parte medida
  local group = build.skillsTab.socketGroupList[build.mainSocketGroup]
  local gem = group and group.gemList[1] and res.gems[group.gemList[1].nameSpec]
  local main = build.calcsTab.mainEnv and build.calcsTab.mainEnv.player.mainSkill
  if part and gem and main then gem.kind = kind_of(main.activeEffect.grantedEffect) end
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

-- Requirements by gem level and by base; `uniques` maps name to base and `passives` maps stringId to node
local function lookup(xml, ask)
  -- without the mark, an empty table would become a list in the JSON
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
        local entry = { level = lv, char = char, spirit = row.spiritReservationFlat }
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
  local ids = node_ids(tree_version(xml))
  for _, sid in ipairs(ask.passives) do res.passives[sid] = ids[sid] end
  return res
end

local function plain(text)
  return (tostring(text):gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", ""):gsub("{[^}]*}", ""))
end

-- Whether a mod template such as "Adds (1-2) to (3-4) Damage" can roll this line, and its ranges
local function rolls(template, line)
  local ranges = {}
  local pattern = template:gsub("%((%-?[%d%.]+)%-(%-?[%d%.]+)%)", function(from, to)
    ranges[#ranges + 1] = { tonumber(from), tonumber(to) }
    return "\1"
  end)
  pattern = pattern:gsub("[%^%$%(%)%%%.%[%]%*%+%-%?]", "%%%1"):gsub("\1", "(%%-?[%%d%%.]+)")
  local values = { line:match("^" .. pattern .. "$") }
  if #values == 0 then return end
  for i, range in ipairs(ranges) do
    local value = tonumber(values[i])
    if not value or value < math.min(unpack(range)) - 1e-6 or value > math.max(unpack(range)) + 1e-6 then return end
  end
  return ranges
end

local function shape(mod) return mod[1]:gsub("[%d%.%(%)%-]", "") end

-- Position of a mod among the ones of its group that the base can have; 1 is the best
local function tier_of(mod, pool, item)
  local tier, count = 1, 0
  for _, other in pairs(pool) do
    if other.weightKey and other.group == mod.group and other.type == mod.type and #other == #mod
      and shape(other) == shape(mod) and item:GetModSpawnWeight(other) > 0 then
      count = count + 1
      if other.level > mod.level then tier = tier + 1 end
    end
  end
  return tier, count
end

-- Affixes that could have produced the line, the best tier first
local function affixes_of(item, line, lines)
  local found = {}
  for _, pool in ipairs({ item.affixes or {}, data.itemMods.Desecrated or {} }) do
    for _, mod in pairs(pool) do
      if mod.weightKey and (mod.type == "Prefix" or mod.type == "Suffix") and item:GetModSpawnWeight(mod) > 0 then
        local ranges, whole = nil, true
        for _, template in ipairs(mod) do
          local hit = rolls(template, line)
          ranges = ranges or hit
          if not hit then
            for _, other in ipairs(lines) do hit = hit or rolls(template, other.line) end
          end
          whole = whole and hit ~= nil
        end
        if ranges and whole then
          local tier, of = tier_of(mod, pool, item)
          found[#found + 1] = { affix = mod.type, name = mod.affix, tier = tier, of = of, ranges = ranges, mod = mod }
        end
      end
    end
  end
  table.sort(found, function(a, b) return a.tier < b.tier or (a.tier == b.tier and a.name < b.name) end)
  return found
end

local function only_affix(found)
  for _, mod in ipairs(found) do
    if mod.affix ~= found[1].affix then return end
  end
  return found[1] and found[1].affix
end

local function origin(line)
  return line.fractured and "fractured" or line.desecrated and "desecrated" or line.crafted and "crafted" or nil
end

local function explicit_mods(item)
  local lines, mods, sure = item.explicitModLines, {}, { Prefix = 0, Suffix = 0 }
  local rolled = item.rarity == "RARE" or item.rarity == "MAGIC"
  for i, line in ipairs(lines) do
    local found = rolled and affixes_of(item, line.line, lines) or {}
    mods[i] = { line = plain(line.line), origin = origin(line), found = found }
    local affix = only_affix(found)
    if affix then sure[affix] = sure[affix] + 1 end
  end
  for _, mod in ipairs(mods) do
    -- when one side is already full, an ambiguous line can only be on the other
    local affix = only_affix(mod.found) or sure.Suffix == 3 and "Prefix" or sure.Prefix == 3 and "Suffix" or nil
    local best, last
    for _, option in ipairs(mod.found) do
      if option.affix == affix then best, last = best or option, option end
    end
    mod.found, mod.affix = nil, affix
    if best then
      mod.name, mod.tier, mod.of, mod.ranges = best.name, best.tier, best.of, best.ranges
      if last.tier ~= best.tier then mod.worst = last.tier end
    end
  end
  return mods
end

local function socketed_runes(item)
  local base, specific = item:GetSocketedAugmentTypes()
  local runes = {}
  for _, name in ipairs(item.runes or {}) do
    local rune = data.itemMods.Runes[name]
    if rune then
      local lines = {}
      for _, mods in ipairs({ rune[base] or {}, specific ~= base and rune[specific] or {} }) do
        for _, line in ipairs(mods) do lines[#lines + 1] = line end
      end
      runes[#runes + 1] = { name = name, lines = lines }
    end
  end
  return runes
end

-- Sockets, runes and the origin and tier of each mod
local function detail_of(item)
  local implicits = {}
  for _, line in ipairs(item.implicitModLines) do implicits[#implicits + 1] = plain(line.line) end
  return { corrupted = item.corrupted or false, sockets = item.itemSocketCount or 0, quality = item.quality,
    level = item.itemLevel, runes = socketed_runes(item), implicits = implicits, mods = explicit_mods(item) }
end

local function inspect(xml)
  open_clean(xml)
  local res = { name = "inspect", items = setmetatable({}, { __jsontype = "object" }) }
  for name, slot in pairs(build.itemsTab.slots) do
    local item = build.itemsTab.items[slot.selItemId]
    if item and item.base then
      res.items[name] = detail_of(item)
    end
  end
  return res
end

-- Gems, uniques and notables that contain every requested word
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
  for _, node in pairs(__mainObject__.main:LoadTree(tree_version(xml)).nodes) do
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

-- Every mod filter of the trade site, from the list that Path of Building ships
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
  with_minion(base)
  return function(out, from)
    with_minion(out)
    with_minion(from)
    return dps * ((out.CombinedDPS or 0) - (from.CombinedDPS or 0)) / math.max(base.CombinedDPS or 0, 1)
      + ehp * ((out.TotalEHP or 0) - (from.TotalEHP or 0)) / math.max(base.TotalEHP or 0, 1)
  end
end

-- What each unit of every possible mod of the slot is worth for this character, on a blank item of the same base
-- Encaixes de jewel ligados na árvore, sempre na mesma ordem
local function jewel_slots()
  local names = {}
  for id, slot in pairs(build.itemsTab.sockets) do
    if build.spec.allocNodes[id] then names[#names + 1] = slot.slotName end
  end
  table.sort(names)
  return names
end

-- "Jewel" vira um encaixe do personagem: o livre ou, sem nenhum, o do jewel que menos contribui
local function settle_slot(ask)
  if ask.slot ~= "Jewel" then return end
  local calc, base = build.calcsTab:GetMiscCalculator()
  local score, least, chosen = scorer(ask.goal, base), nil, nil
  for _, name in ipairs(jewel_slots()) do
    if not build.itemsTab.items[slot_named(name).selItemId] then
      least, chosen = nil, name
      break
    end
    local loss = -score(calc({ repSlotName = name }), base)
    if not least or loss < least then least, chosen = loss, name end
  end
  if not chosen then refuse("no_jewel_socket", "the passive tree has no jewel socket") end
  -- shortcut: só jewels comuns; os de raio dependem do lugar na árvore, incluir se alguém pedir
  ask.slot, ask.base = chosen, ask.base or "Ruby"
end

local function attributes_of(out)
  local have = {}
  for _, a in ipairs({ "Str", "Dex", "Int" }) do have[a] = math.max(0, math.floor(out[a] or 0)) end
  return have
end

local function weigh(xml, ask)
  open_clean(xml)
  settle_slot(ask)
  local slot = slot_named(ask.slot)
  local current = build.itemsTab.items[slot.selItemId]
  if not (current or ask.base) then refuse("empty_slot", "nothing in " .. ask.slot .. ": give the item base", { slot = ask.slot }) end
  local blank = item_from("Rarity: RARE\nBlank\n" .. (ask.base or current.baseName))
  local option, category = LoadModule("Classes/TradeHelpers").getTradeCategory(ask.slot, blank)
  if not category then refuse("no_trade_category", "the trade site has no category for " .. ask.slot, { slot = ask.slot }) end
  local calc, base = build.calcsTab:GetMiscCalculator()
  local empty = calc({ repSlotName = ask.slot, repItem = blank })
  if category == "Jewel" then category = "BaseJewel" end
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
  return { name = "weigh", category = option, base = blank.baseName, mods = mods, current = score(base, empty) * 1000,
    slot = ask.slot, attributes = attributes_of(empty) }
end

-- De onde sai o ponto: 0 é o comum, 1 e 2 são os conjuntos de armas, e a ascendência tem os dela
local function pool_of(node, mode) return node.ascendancyName and "ascendancy" or mode end

-- Pontos que o jogo dá junto de outros, e que por isso não se tiram nem se põem
local function costless(node)
  return node.type == "ClassStart" or node.type == "AscendClassStart" or node.isFreeAllocate or node.isGrantedPassive
end

-- Começos de outras classes que um jewel ou uma passiva entre estes pontos libera
local function extra_starts(spec, nodes)
  local starts = {}
  local function open(class)
    local id = class and spec.tree.classStartNodeNameMap[class]
    if id then starts[id] = true end
  end
  for socket, item in pairs(spec.jewels) do
    local jewel = nodes[socket] and build.itemsTab.items[item]
    open(jewel and jewel.jewelData and jewel.jewelData.alternateClassStart)
  end
  for id in pairs(nodes) do
    local node = spec.nodes[id]
    for _, class in ipairs(node.modList:List(nil, "AlternateClassStart")) do open(class) end
  end
  return starts
end

-- Um jewel ou keystone entre `nodes` deixa pôr este ponto sem ligação com o resto
local function leaps(node, nodes)
  for _, source in ipairs(node.intuitiveLeapLikesAffecting or {}) do if nodes[source.id] then return true end end
  return false
end

-- Pontos que só existem enquanto outro está alocado
local function allowed(node, nodes)
  for _, id in ipairs(node.unlockConstraint and node.unlockConstraint.nodes or {}) do if not nodes[id] then return false end end
  return not node.variantRequirement or nodes[node.variantRequirement.nodeId] ~= nil
end

-- Caminho da árvore do personagem até outra, em etapas de poucos pontos, cada uma com a árvore ainda ligada.
-- shortcut: cada ponto é pesado sozinho e uma vez só, então a ordem é boa e não a melhor; medir combinações se isso levar a quedas evitáveis
local function respec(xml, ask)
  open_clean(xml)
  local spec, calc, base = build.spec, build.calcsTab:GetMiscCalculator()
  -- a árvore em memória muda aqui, então o próximo pedido carrega o XML de novo
  clean = nil
  local want, chosen, other_ascendancy, unknown = {}, {}, {}, {}
  for _, entry in ipairs(ask.nodes) do
    local node = spec.nodes[entry.id]
    if not node then unknown[#unknown + 1] = entry.id
    elseif node.ascendancyName and node.ascendancyName ~= spec.curAscendClassBaseName and node.ascendancyName ~= spec.curAscendClassName then
      other_ascendancy[#other_ascendancy + 1] = entry.id
    elseif not costless(node) then
      -- keystone, encaixe e ascendência valem nos dois conjuntos de armas
      local both = node.ascendancyName or node.type == "Keystone" or node.type == "Socket" or node.containJewelSocket
      want[entry.id], chosen[entry.id] = both and 0 or entry.set or 0, entry.attribute
    end
  end
  -- O que o outro build não liga ao começo desta classe fica de fora: abrir espaço para isso seria gasto à toa
  local lost = {}
  do
    local starts, known, queue = extra_starts(spec, want), {}, {}
    for id, node in pairs(spec.allocNodes) do if costless(node) then known[id], queue[#queue + 1] = true, node end end
    for id in pairs(starts) do known[id], queue[#queue + 1] = true, spec.nodes[id] end
    for id in pairs(want) do
      if leaps(spec.nodes[id], want) then known[id], queue[#queue + 1] = true, spec.nodes[id] end
    end
    while #queue > 0 do
      local node = table.remove(queue)
      local set = want[node.id] or 0
      for _, other in ipairs(node.linked) do
        if want[other.id] and not known[other.id] and (set == 0 or set == want[other.id]) then known[other.id], queue[#queue + 1] = true, other end
      end
    end
    for id in pairs(want) do if not known[id] and not spec.allocNodes[id] then lost[#lost + 1] = id end end
    for _, id in ipairs(lost) do want[id] = nil end
  end
  local keeps_ascendancy = true
  for id in pairs(want) do keeps_ascendancy = keeps_ascendancy and not spec.nodes[id].ascendancyName end

  local score, worth, marked, blocked, free = scorer("balanced", base), {}, {}, {}, {}
  local function wanted(node) return want[node.id] == (node.allocMode or 0) end
  local function leaving(node)
    if costless(node) or keeps_ascendancy and node.ascendancyName then return false end
    return marked[node.id] or not wanted(node)
  end
  -- tudo medido antes de mexer, porque a calculadora lê a árvore que está em memória
  for id in pairs(want) do
    if not spec.allocNodes[id] then worth[id] = score(calc({ addNodes = { [spec.nodes[id]] = true } }), base) end
  end
  for id, node in pairs(spec.allocNodes) do
    if leaving(node) then worth[id] = -score(calc({ removeNodes = { [node] = true } }), base) end
  end
  local function value(node) return worth[node.id] or 0 end
  -- O que se liga ao começo usando só os pontos que `keep` aceita. A lista de dependências do Path of Building não serve:
  -- ela não vê que um ponto de um conjunto de armas se apoia nos comuns
  local function connected(keep)
    local kept, firm, queue = {}, {}, {}
    for id, node in pairs(spec.allocNodes) do kept[id] = keep(node) or nil end
    local starts = extra_starts(spec, kept)
    local function add(node)
      if kept[node.id] and not firm[node.id] and allowed(node, kept) then firm[node.id], queue[#queue + 1] = true, node end
    end
    for _, node in pairs(spec.allocNodes) do
      if costless(node) then add(node) end
      for _, other in ipairs(node.linked) do if starts[other.id] then add(node) end end
    end
    repeat
      while #queue > 0 do
        local node = table.remove(queue)
        for _, other in ipairs(node.linked) do
          if other.alloc and spec:CanPathThroughAllocMode(other.allocMode or 0, node) then add(other) end
        end
      end
      for _, node in pairs(spec.allocNodes) do if leaps(node, firm) then add(node) end end
    until #queue == 0
    return firm, starts
  end
  -- Os pontos que cairiam junto com este
  local function holds(node)
    local now, without, list = connected(function() return true end), connected(function(other) return other ~= node end), {}
    for id in pairs(now) do if id ~= node.id and not without[id] then list[#list + 1] = spec.nodes[id] end end
    return list
  end
  local function sorted_nodes()
    local list = {}
    for _, node in pairs(spec.allocNodes) do list[#list + 1] = node end
    table.sort(list, function(a, b) return a.id < b.id end)
    return list
  end

  local function reachable(node, firm, starts)
    if not allowed(node, firm) then return false end
    if leaps(node, firm) then return true end
    for _, other in ipairs(node.linked) do
      if starts[other.id] then return true end
      if firm[other.id] and spec:CanPathThroughAllocMode(want[node.id], other)
        and (node.ascendancyName ~= nil) == (other.ascendancyName ~= nil) then return true end
    end
    return false
  end
  -- Um ponto pequeno vale pelo que ele abre: a melhor média do caminho a partir dele
  local function promise(first)
    local best, seen, queue = -math.huge, { [first.id] = true }, { { first, value(first), 1 } }
    for _, step in ipairs(queue) do
      local node, sum, count = unpack(step)
      best = math.max(best, sum / count)
      for _, other in ipairs(node.linked) do
        if want[other.id] and not other.alloc and not seen[other.id] then
          seen[other.id], queue[#queue + 1] = true, { other, sum + value(other), count + 1 }
        end
      end
    end
    return best
  end

  local function next_removal(pool)
    local best
    for _, node in ipairs(sorted_nodes()) do
      if leaving(node) and pool_of(node, node.allocMode or 0) == pool and #holds(node) == 0
        and (not best or value(node) < value(best)) then best = node end
    end
    return best
  end
  local function next_addition(pool, short)
    local best, most
    -- um ponto novo preso a um que sai teria de ser pago duas vezes
    local firm, starts = connected(function(node) return not leaving(node) end)
    local ids = {}
    for id in pairs(want) do ids[#ids + 1] = id end
    table.sort(ids)
    for _, id in ipairs(ids) do
      local node = spec.nodes[id]
      local own = pool_of(node, want[id])
      if not node.alloc and not marked[id] and not blocked[id] and own == pool
        and (short or node.isMultipleChoiceOption or (free[own] or 0) > 0) and reachable(node, firm, starts) then
        local gain = promise(node)
        if not best or gain > most then best, most = node, gain end
      end
    end
    return best
  end

  local function pay(pool, node, by)
    if not node.isMultipleChoiceOption then free[pool] = (free[pool] or 0) + by end
  end
  local function record(list, id, pool) list[#list + 1] = { id = id, pool = tostring(pool) } end
  local function drop(node, stage)
    local before = {}
    for id, other in pairs(spec.allocNodes) do before[id] = pool_of(other, other.allocMode or 0) end
    spec:DeallocSingleNode(node)
    spec:BuildAllDependsAndPaths()
    for id, pool in pairs(before) do
      if not spec.allocNodes[id] then
        pay(pool, spec.nodes[id], 1)
        record(stage.remove, id, pool)
      end
    end
    for id, by in pairs(marked) do
      if not spec.allocNodes[by] then marked[id] = nil end
    end
  end
  local function put(node, stage)
    local pool = pool_of(node, want[node.id])
    node.alloc, node.allocMode, spec.allocNodes[node.id] = true, want[node.id], node
    spec:BuildAllDependsAndPaths()
    if not spec.allocNodes[node.id] then blocked[node.id] = true return end
    if (free[pool] or 0) < 1 and not node.isMultipleChoiceOption then stage.short = stage.short + 1 else pay(pool, node, -1) end
    record(stage.add, node.id, pool)
  end
  -- Sem ponto solto que possa sair, o que se apoia num ponto de saída sai antes e volta por outro lado
  local function detour()
    local best, least
    for _, node in ipairs(sorted_nodes()) do
      if leaving(node) and not marked[node.id] then
        local list = holds(node)
        if #list > 0 and (not best or #list < #least) then best, least = node, list end
      end
    end
    for _, node in ipairs(least or {}) do marked[node.id] = best.id end
    return best ~= nil
  end

  local res = { name = "respec", stages = {}, unreachable = lost, unknown = unknown, other_ascendancy = other_ascendancy }
  local out_count, in_count, taken, start = 0, 0, 0, {}
  for id, node in pairs(spec.allocNodes) do
    start[id] = true
    if leaving(node) then out_count = out_count + 1 end
  end
  for id, mode in pairs(want) do
    if not start[id] or spec.nodes[id].allocMode ~= mode then in_count = in_count + 1 end
  end
  res.gone, res.came = out_count, in_count
  -- poucos pontos por vez, e no máximo umas doze medições
  local step = math.max(4, math.ceil(math.max(out_count, in_count) / 12))

  local function snapshot()
    local tree = { nodes = {}, sets = setmetatable({}, { __jsontype = "object" }), attributes = { Str = {}, Dex = {}, Int = {} } }
    for _, node in ipairs(sorted_nodes()) do
      if not (node.isGrantedPassive and node.isFreeAllocate) then
        tree.nodes[#tree.nodes + 1] = node.id
        local set = node.allocMode or 0
        if set > 0 then
          local key = tostring(set)
          tree.sets[key] = tree.sets[key] or {}
          table.insert(tree.sets[key], node.id)
        end
        local list = not start[node.id] and tree.attributes[chosen[node.id]]
        if list then list[#list + 1] = node.id end
      end
    end
    return tree
  end
  local POOLS = { 0, 1, 2, 3, "ascendancy" }
  local function close(stage)
    if #stage.remove + #stage.add == 0 then return false end
    stage.tree = snapshot()
    res.stages[#res.stages + 1] = stage
    return true
  end
  local function open_stage(pool) return { pool = tostring(pool), remove = {}, add = {}, short = 0 } end
  local function fill(pool, short)
    local stage = open_stage(pool)
    while #stage.remove < step do
      local node = not short and next_removal(pool)
      if not node then break end
      drop(node, stage)
    end
    while #stage.add < (short and step or 2 * step) do
      local node = next_addition(pool, short)
      if not node then break end
      put(node, stage)
    end
    return close(stage)
  end
  local function pending()
    for id, mode in pairs(want) do
      if not blocked[id] and (not spec.allocNodes[id] or spec.nodes[id].allocMode ~= mode) then return true end
    end
    return false
  end
  local function advance()
    -- tirar mais do que o outro build usa custaria ouro sem dar nada
    if not pending() then return false end
    for _, pool in ipairs(POOLS) do if fill(pool) then return true end end
    local _, by = next(marked)
    if by then
      -- nem o desvio soltou o ponto: ele sai com tudo o que segura
      local node = spec.nodes[by]
      local stage = open_stage(pool_of(node, node.allocMode or 0))
      drop(node, stage)
      return close(stage)
    end
    if detour() then return true end
    for _, pool in ipairs(POOLS) do if fill(pool, true) then return true end end
    return false
  end
  while advance() do end

  res.spare = 0
  for _, stage in ipairs(res.stages) do taken = taken + #stage.remove end
  for _, node in pairs(spec.allocNodes) do if leaving(node) then res.spare = res.spare + 1 end end
  for id, mode in pairs(want) do
    if (spec.nodes[id].allocMode or 0) ~= mode or not spec.allocNodes[id] then res.unreachable[#res.unreachable + 1] = id end
  end
  -- pontos que ficam no fim, mas saem no meio porque se apoiavam em outros
  res.twice = taken - (out_count - res.spare)
  res.undecided = 0
  for id in pairs(want) do
    if not start[id] and spec.nodes[id].isAttribute and not chosen[id] then res.undecided = res.undecided + 1 end
  end
  return res
end

-- Errors that Path of Building raises come as text with the file position
local function failure(err)
  if type(err) == "table" and err.code then return err end
  return { code = "engine_failed", message = (tostring(err):gsub("^.-:%d+: ", "")) }
end

local EQUIPPED = { "Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Ring 3", "Belt" }
local RATED = { "CombinedDPS", "Life", "EnergyShield", "TotalEHP", "FireResist", "ColdResist", "LightningResist", "ChaosResist", "SpiritUnreserved" }

-- Attribute points still needed when the item adds to what the character already lacks
local function added_shortfall(out, base, attribute)
  local function lacking(stats) return math.max(0, (stats["Req" .. attribute] or 0) - (stats[attribute] or 0)) end
  return lacking(out) > lacking(base) and lacking(out) or 0
end

-- Path of Building accepts items in slots that the character has not unlocked
local function can_wear(item, name)
  local slot = build.itemsTab.slots[name]
  return slot and slot:IsShown() and build.itemsTab:IsItemValidForSlot(item, name)
end

local function worn_in(slot)
  local item = build.itemsTab.items[build.itemsTab.slots[slot].selItemId]
  return item and { title = item.title or item.name, base = item.baseName } or nil
end

-- Items copied from the game or from the trade site, each one in the best slot it fits
local function rate(xml, ask)
  open_clean(xml)
  local calc, base = build.calcsTab:GetMiscCalculator()
  local score, overall, res = scorer(ask.goal, base), scorer("balanced", base), { name = "rate", items = {}, dps = base.CombinedDPS or 0 }
  local slots = jewel_slots()
  for i, slot in ipairs(EQUIPPED) do table.insert(slots, i, slot) end
  for i, text in ipairs(ask.items) do
    local ok, entry = pcall(function()
      local item, best, fits = item_from(text), nil, {}
      for _, slot in ipairs(slots) do
        if can_wear(item, slot) and (not ask.slot or ask.slot == slot) then
          local out = calc({ repSlotName = slot, repItem = item })
          -- the balanced score breaks ties: by defence alone, a weapon is worth the same in both hands
          local value, tie = score(out, base), overall(out, base)
          local fit = { slot = slot, score = value, tie = tie, delta = {}, now = {}, missing = {}, worn = worn_in(slot) }
          for _, k in ipairs(RATED) do fit.now[k], fit.delta[k] = base[k] or 0, (out[k] or 0) - (base[k] or 0) end
          for _, a in ipairs(ATTRS) do fit.missing[a] = added_shortfall(out, base, a) end
          fits[#fits + 1] = fit
          if not best or value > best.score or (value == best.score and tie > best.tie) then best = fit end
        end
      end
      if ask.detail and #fits > 1 then
        local others = {}
        for _, fit in ipairs(fits) do if fit ~= best then others[#others + 1] = fit end end
        best.others = others
      end
      if not best then refuse("does_not_fit", "this item fits no slot of the character") end
      best.title, best.base, best.level = item.title or item.name, item.baseName, item.requirements and item.requirements.level or 0
      best.rarity = item.rarity
      local ignored = ignored_mods(item)
      if #ignored > 0 then best.skipped = ignored end
      if ask.detail then best.detail = detail_of(item) end
      return best
    end)
    res.items[i] = ok and entry or { error = failure(entry) }
  end
  return res
end

-- The line of a mod in the middle of its ranges
local function middle(template)
  return (template:gsub("%((%-?[%d%.]+)%-(%-?[%d%.]+)%)", function(from, to)
    local value = (tonumber(from) + tonumber(to)) / 2
    return tostring((from .. to):find(".", 1, true) and math.floor(value * 100 + 0.5) / 100 or math.ceil(value))
  end))
end

-- Prefixes and suffixes on the item; the detailed copy of the game names them, the plain one leaves them to the lines
local function affix_count(item, text)
  local count, exact = { Prefix = 0, Suffix = 0 }, false
  for side in text:gmatch("{[^\n]-(%a+) Modifier") do
    if count[side] then count[side], exact = count[side] + 1, true end
  end
  if exact then return count, true end
  local lines, counted = item.explicitModLines, {}
  for _, line in ipairs(lines) do
    local found = affixes_of(item, line.line, lines)
    local affix, hybrid = only_affix(found), found[1] and #found[1].mod > 1 and found[1].mod
    if not affix then return nil, false, #lines end
    if not (hybrid and counted[hybrid]) then count[affix] = count[affix] + 1 end
    if hybrid then counted[hybrid] = true end
  end
  return count, false
end

-- What a rune adds to this kind of item
local function rune_lines(rune, item)
  local general, specific = item:GetSocketedAugmentTypes()
  local mods = specific and rune[specific] or rune[general]
  return mods and (mods.type or "Rune") == "Rune" and mods
end

-- As linhas do item que um mod pode ter escrito, quando todas as dele estão lá
local function lines_of(mod, lines)
  local hits = {}
  for _, template in ipairs(mod) do
    local hit
    for i, line in ipairs(lines) do hit = hit or rolls(template, line.line) and i end
    if not hit then return {} end
    hits[#hits + 1] = hit
  end
  return hits
end

-- What the item can still receive, and how much each addition is worth on this character
local function craft(xml, ask)
  open_clean(xml)
  local item, calc, base = item_from(ask.text), build.calcsTab:GetMiscCalculator()
  if item.rarity == "UNIQUE" then refuse("craft_unique", "unique items do not take new mods") end
  local score, slot, with = scorer("balanced", base), nil, nil
  for _, name in ipairs(EQUIPPED) do
    if can_wear(item, name) then
      local out = calc({ repSlotName = name, repItem = item })
      if not with or score(out, base) > score(with, base) then slot, with = name, out end
    end
  end
  if not slot or not item.affixes then refuse("does_not_fit", "this item fits no slot of the character") end
  local function percent(out, from, key) return ((out[key] or 0) - (from[key] or 0)) / math.max(base[key] or 0, 1) * 100 end
  local function gain(out, from) return { dps = percent(out, from, "CombinedDPS"), ehp = percent(out, from, "TotalEHP") } end

  local detail, count, exact, lines = detail_of(item), affix_count(item, ask.text)
  local rarity, title, taken = item.rarity, item.title or item.name, {}
  for _, line in ipairs(item.explicitModLines) do
    for _, option in ipairs(affixes_of(item, line.line, item.explicitModLines)) do taken[option.mod.group] = true end
  end
  item.rarity, item.title = "RARE", item.title or "Item"
  local raw = item:BuildRaw()
  local function plus(added)
    local list = {}
    for _, line in ipairs(added) do list[#list + 1] = middle(line) end
    local out = calc({ repSlotName = slot, repItem = item_from(raw .. "\n" .. table.concat(list, "\n")) })
    return gain(out, with), table.concat(list, "\n")
  end

  for i, mod in ipairs(detail.mods) do
    local rest = item_from(raw)
    if rest.explicitModLines[i] then
      table.remove(rest.explicitModLines, i)
      rest:BuildAndParseRaw()
      mod.keeps = gain(with, calc({ repSlotName = slot, repItem = rest }))
    end
  end

  local top, level = {}, item.itemLevel or 100
  for _, mod in pairs(item.affixes) do
    if (mod.type == "Prefix" or mod.type == "Suffix") and mod.weightKey and mod.level <= level and not taken[mod.group]
      and item:GetModSpawnWeight(mod) > 0 then
      local key = mod.group .. "|" .. mod.type .. "|" .. shape(mod)
      if not top[key] or top[key].level < mod.level then top[key] = mod end
    end
  end
  local res = { name = "craft", title = title, base = item.baseName, rarity = rarity, level = item.itemLevel, slot = slot,
    worn = worn_in(slot), corrupted = item.corrupted or item.mirrored or false, now = gain(with, base), mods = detail.mods, count = count,
    exact = exact, lines = lines, limit = (item.type == "Jewel" and 2 or 3), possible = { Prefix = 0, Suffix = 0 }, additions = {},
    essences = {}, runes = {}, free_sockets = 0, sockets = detail.sockets, socketed = {} }
  for i, rune in ipairs(detail.runes) do res.socketed[i] = rune.name end
  for _, mod in pairs(top) do
    res.possible[mod.type] = res.possible[mod.type] + 1
    local worth, line = plus(mod)
    local tier, of = tier_of(mod, item.affixes, item)
    if worth.dps + worth.ehp > 0.05 then
      res.additions[#res.additions + 1] = { line = line, affix = mod.type, tier = tier, of = of, level = mod.level, gain = worth }
    end
  end
  local seen = {}
  for _, essence in pairs(data.essences) do
    local mod = item.affixes[essence.mods[item.type]]
    -- as perfeitas e as corrompidas valem em itens raros, no lugar de um mod ao acaso
    local swaps = essence.tierLevel == 1 or essence.name:find("^Perfect") ~= nil
    for _, i in ipairs(mod and mod.type and lines_of(mod, item.explicitModLines) or {}) do
      local held = detail.mods[i]
      held.essences = held.essences or {}
      table.insert(held.essences, { name = essence.name, swaps = swaps })
    end
    if mod and mod.type and not taken[mod.group] then
      seen[mod] = seen[mod] or { plus(mod) }
      local worth, line = unpack(seen[mod])
      if worth.dps + worth.ehp > 0.05 then
        res.essences[#res.essences + 1] = { name = essence.name, line = line, affix = mod.type, gain = worth, swaps = swaps }
      end
    end
  end
  for _, name in ipairs(item.runes or {}) do
    if data.itemMods.Runes[name] then res.free_sockets = res.free_sockets - 1 end
  end
  res.free_sockets = math.max(0, res.free_sockets + (item.itemSocketCount or 0))
  if res.free_sockets > 0 then
    for name, rune in pairs(data.itemMods.Runes) do
      local mods = rune_lines(rune, item)
      if mods and (mods.levelReq or 0) <= build.characterLevel then
        local worth, line = plus(mods)
        if worth.dps + worth.ehp > 0.05 then res.runes[#res.runes + 1] = { name = name, line = line, gain = worth } end
      end
    end
  end
  for _, list in ipairs({ res.additions, res.essences, res.runes }) do
    table.sort(list, function(a, b)
      local x, y = a.gain.dps + a.gain.ehp, b.gain.dps + b.gain.ehp
      return x > y or (x == y and (a.name or a.line) < (b.name or b.line))
    end)
  end
  return res
end

-- Tier dos mods e quantos entram, da melhor peça possível até uma que muita gente acha
local RUNGS = { { 1, 6 }, { 2, 6 }, { 2, 5 }, { 3, 4 }, { 3, 3 }, { 4, 3 }, { 4, 2 } }
-- Famílias medidas de novo depois do primeiro mod: as outras já rendiam menos no começo
local SHORTLIST = 20

-- Filtros do trade para um mod, pedindo o menor valor do tier
local function trade_filters(mod, into)
  for hash, lines in pairs(mod.tradeHashes or {}) do
    local sum, count = 0, 0
    for value in lines[1]:gsub("%((%-?[%d%.]+)%-%-?[%d%.]+%)", "%1"):gmatch("%d[%d%.]*") do sum, count = sum + tonumber(value), count + 1 end
    local id = "explicit.stat_" .. string.format("%.0f", hash)
    into[id] = (into[id] or 0) + (count > 0 and not lines[1]:find("reduced") and sum / count or 0)
  end
end

-- A melhor peça que o espaço pode ter neste personagem e versões mais simples, cada uma medida inteira
local function ladder(xml, ask)
  open_clean(xml)
  settle_slot(ask)
  local current = build.itemsTab.items[slot_named(ask.slot).selItemId]
  if not (current or ask.base) then refuse("empty_slot", "nothing in " .. ask.slot .. ": give the item base", { slot = ask.slot }) end
  local base_name = ask.base or current.baseName
  local head = "Rarity: RARE\nTheorycraft\n" .. base_name .. "\nQuality: 20\nImplicits: 0\n"
  local blank = item_from(head, ask.slot)
  if not build.itemsTab:IsItemValidForSlot(blank, ask.slot) then refuse("does_not_fit", "this base does not fit the slot", { slot = ask.slot }) end
  local option, category = LoadModule("Classes/TradeHelpers").getTradeCategory(ask.slot, blank)
  if not category then refuse("no_trade_category", "the trade site has no category for " .. ask.slot, { slot = ask.slot }) end
  local calc, base = build.calcsTab:GetMiscCalculator()
  local score = scorer(ask.goal, base)
  local function text_of(mods)
    local lines = {}
    for _, mod in ipairs(mods) do for _, line in ipairs(mod) do lines[#lines + 1] = middle(line) end end
    return head .. table.concat(lines, "\n"), lines
  end
  local function measure(mods) return with_minion(calc({ repSlotName = ask.slot, repItem = item_from(text_of(mods)) })) end

  local families, by_key = {}, {}
  for _, mod in pairs(blank.affixes or {}) do
    if (mod.type == "Prefix" or mod.type == "Suffix") and mod.weightKey and blank:GetModSpawnWeight(mod) > 0
      -- para vestir, o mod exige 80% do nível dele
      and math.floor(mod.level * 0.8) <= build.characterLevel then
      local key = mod.group .. "|" .. mod.type .. "|" .. shape(mod)
      if not by_key[key] then
        by_key[key] = { key = key }
        families[#families + 1] = by_key[key]
      end
      table.insert(by_key[key], mod)
    end
  end
  for _, family in ipairs(families) do table.sort(family, function(a, b) return a.level > b.level end) end

  local side = blank.type == "Jewel" and 2 or 3
  local picked, count, groups, best = {}, { Prefix = 0, Suffix = 0 }, {}, measure({})
  while #picked < 2 * side do
    local top, top_out
    for _, family in ipairs(families) do
      local mod = family[1]
      family.gain = 0
      if count[mod.type] < side and not groups[mod.group] then
        local mods = {}
        for i, other in ipairs(picked) do mods[i] = other[1] end
        mods[#mods + 1] = mod
        local out = measure(mods)
        family.gain = score(out, best)
        if family.gain > 1e-4 and (not top or family.gain > top.gain or (family.gain == top.gain and family.key < top.key)) then top, top_out = family, out end
      end
    end
    if not top then break end
    picked[#picked + 1], best = top, top_out
    count[top[1].type], groups[top[1].group] = count[top[1].type] + 1, true
    table.sort(families, function(a, b) return a.gain > b.gain or (a.gain == b.gain and a.key < b.key) end)
    -- shortcut: um mod que só rende junto de outro pode ficar de fora; aumentar SHORTLIST se aparecer numa classe
    while #families > SHORTLIST do table.remove(families) end
  end

  local res = { name = "ladder", slot = ask.slot, category = option, base = blank.baseName, worn = worn_in(ask.slot), steps = {},
    attributes = attributes_of(measure({})), today = { dps = base.CombinedDPS or 0, ehp = base.TotalEHP or 0 } }
  local seen = {}
  for _, rung in ipairs(RUNGS) do
    local mods, filters, tiers = {}, {}, {}
    for i = 1, math.min(rung[2], #picked) do
      local tier = math.min(rung[1], #picked[i])
      mods[i], tiers[i] = picked[i][tier], tier
      trade_filters(mods[i], filters)
    end
    local text, lines = text_of(mods)
    if #mods > 0 and not seen[text] then
      seen[text] = true
      local out, list, missing = measure(mods), {}, {}
      -- daqui para baixo a peça em uso é melhor
      if #res.steps > 0 and score(out, base) <= 0 then break end
      for id, min in pairs(filters) do list[#list + 1] = { id = id, min = min > 0 and min or nil } end
      table.sort(list, function(a, b) return a.id < b.id end)
      for _, a in ipairs(ATTRS) do missing[a] = added_shortfall(out, base, a) end
      res.steps[#res.steps + 1] = { text = text, mods = lines, tiers = tiers, filters = list, missing = missing,
        dps = out.CombinedDPS or 0, ehp = out.TotalEHP or 0 }
    end
  end
  return res
end

-- Settings of the fight itself, which the caller controls
local FIGHT = { enemyIsBoss = true, enemyDistance = true, conditionEnemyLowLife = true }

-- Yes or no conditions and counters that Path of Building offers for this build; `used` marks the ones a mod depends on
local function fight_options()
  local tab, list, seen = build.configTab, {}, {}
  for _, option in ipairs(LoadModule("Modules/ConfigOptions")) do
    local control = option.var and tab.varControls[option.var]
    local usable = option.type == "check" or option.type == "count" and not option.var:find("^enemy")
    if control and usable and not seen[option.var] and not FIGHT[option.var] and not option.var:find("^quest") then
      seen[option.var] = true
      local ok, shown = pcall(function() return type(control.shown) ~= "function" and control.shown or type(control.shown) == "function" and control.shown() end)
      local used = false
      for key in pairs(option) do used = used or type(key) == "string" and key:find("^if") ~= nil end
      if ok and shown then
        list[#list + 1] = { id = option.var, label = plain(option.label or option.var):gsub(":$", ""), kind = option.type, used = used,
          on = tab.input[option.var] or nil }
      end
    end
  end
  return list
end

-- Muda a luta dentro de `body` e devolve o build como estava, mesmo se a conta falhar
local function in_fight(xml, body)
  open_clean(xml)
  local tab, touched, undo = build.configTab, {}, {}
  local fight = {}
  function fight.set(id, value)
    if touched[id] == nil then touched[id] = { tab.input[id] } end
    tab.input[id] = value
  end
  function fight.switch(effect, on)
    undo[effect] = undo[effect] or { effect.owner, effect.field, effect.owner[effect.field] }
    effect.owner[effect.field] = on
  end
  function fight.measure()
    tab:BuildModList()
    rebuild()
    return with_minion(build.calcsTab.mainOutput)
  end
  local ok, res = pcall(body, fight)
  for id, was in pairs(touched) do tab.input[id] = was[1] end
  ask_mods()
  for _, was in pairs(undo) do was[1][was[2]] = was[3] end
  tab:BuildModList()
  stale = true
  if not ok then error(res, 0) end
  return res
end

local function mana_of(out)
  return { pool = out.ManaUnreserved or 0, cost = out.ManaPerSecondCost or (out.ManaCost or 0) * (out.Speed or 0),
    gain = (out.ManaRegenRecovery or 0) + (out.ManaLeechGainRate or 0) }
end

local BOTTLES = { "Flask 1", "Flask 2", "Charm 1", "Charm 2", "Charm 3" }

-- Buffs, marcas, frascos e charms do build, com a duração e a recarga que o motor sabe; `owner` e `field` ligam e desligam cada um
local function fight_effects()
  local env, list, seen = build.calcsTab.mainEnv, {}, {}
  local db, main = env.player.modDB, env.player.mainSkill
  if main then seen[main.activeEffect.srcInstance or main] = true end
  for _, skill in ipairs(env.player.activeSkillList) do
    local gem = skill.activeEffect.srcInstance
    for g, group in ipairs(build.skillsTab.socketGroupList) do
      -- shortcut: o buff que vem de um item fica sempre ligado; incluir se alguém pedir
      local i = skill.socketGroup == group and not group.source and skill.buffList and skill.buffList[1] and isValueInArray(group.gemList, gem)
      if i and not seen[gem] then
        seen[gem] = true
        local mods, cfg, known = skill.skillModList, skill.skillCfg, skill.skillData
        local base = (known.duration or 0) + mods:Sum("BASE", cfg, "Duration", "PrimaryDuration")
        local cooldown = known.cooldown and calcSkillCooldown(mods, cfg, known) or nil
        list[#list + 1] = { id = "skill:" .. g .. ":" .. i, label = gem.nameSpec, kind = "skill", on = true, owner = gem, field = "enabled",
          duration = base > 0 and base * calcLib.mod(mods, cfg, "Duration", "PrimaryDuration") or nil, cooldown = cooldown }
      end
    end
  end
  for _, name in ipairs(BOTTLES) do
    local slot = build.itemsTab.slots[name]
    local item = slot and build.itemsTab.items[slot.selItemId]
    local flask, charm = item and item.base.flask and item.flaskData, item and item.base.charm and item.charmData
    local bottle = flask or charm
    if bottle and bottle.duration then
      local entry = { id = "slot:" .. name, label = item.title or item.baseName, kind = charm and "charm" or "flask", on = slot.active or false,
        uses = bottle.chargesUsed > 0 and math.floor(bottle.chargesMax / bottle.chargesUsed) or nil,
        duration = bottle.duration * (1 + db:Sum("INC", nil, charm and "CharmDuration" or "FlaskDuration") / 100) }
      if flask and item.base.flask.mana then
        local total = flask.manaBase * (1 + db:Sum("INC", nil, "FlaskManaRecovery") / 100) * db:More(nil, "FlaskManaRecovery")
        entry.kind, entry.on = "mana_flask", true
        entry.instant, entry.gradual = total * flask.instantPerc / 100, total * (1 - flask.instantPerc / 100)
        entry.duration = entry.duration / (1 + db:Sum("INC", nil, "FlaskRecoveryRate", "FlaskManaRecoveryRate") / 100)
      else
        entry.owner, entry.field = slot, "active"
      end
      -- o frasco de vida parado não muda o dano
      if charm or slot.active or entry.kind == "mana_flask" then list[#list + 1] = entry end
    end
  end
  return list
end

-- Dano contra um inimigo que começa com a vida cheia e termina em Low Life, com as condições que a pessoa mantém
local function fight(xml, ask)
  return in_fight(xml, function(f)
    local tab, options = build.configTab, fight_options()
    local function dps() return f.measure().CombinedDPS or 0 end
    local found = { name = "fight", standard = dps(), threshold = data.misc.LowPoolThreshold, options = options, effects = {} }
    for i, effect in ipairs(fight_effects()) do
      effect.owner, effect.field = nil, nil
      found.effects[i] = effect
    end
    if ask.enemy then f.set("enemyIsBoss", ask.enemy) end
    if ask.distance then f.set("enemyDistance", ask.distance) end
    f.set("conditionEnemyLowLife", nil)
    if ask.measure then
      local plain_dps = dps()
      local wanted = type(ask.measure) == "table" and {}
      for _, id in ipairs(wanted and ask.measure or {}) do wanted[id] = true end
      for _, option in ipairs(options) do if not wanted or wanted[option.id] then
        local was = tab.input[option.id]
        f.set(option.id, nil)
        local off = was and dps() or plain_dps
        f.set(option.id, option.kind == "check" or 1)
        option.gain = off > 0 and (dps() / off - 1) * 100 or 0
        f.set(option.id, was)
      end end
    end
    if ask.active then
      for _, option in ipairs(options) do f.set(option.id, ask.active[option.id]) end
    end
    local out = f.measure()
    found.opening = out.CombinedDPS or 0
    found.hit, found.speed, found.projectiles = out.AverageDamage, out.Speed, out.ProjectileCount
    found.mana = mana_of(out)
    found.measure = measure_of(out, build.calcsTab.mainEnv.player.mainSkill)
    -- o que o motor já conta pela média, sem sorteio
    found.averages = { crit = out.CritChance, hit = out.HitChance, ignite = out.IgniteDPS, bleed = out.BleedDPS, poison = out.PoisonDPS }
    f.set("conditionEnemyLowLife", true)
    found.finish = dps()
    return found
  end)
end

-- Mede cada estado da luta uma vez; `up` diz tudo o que está ativo nele, e o resto fica desligado
local function fight_states(xml, ask)
  return in_fight(xml, function(f)
    local options, effects, res = fight_options(), fight_effects(), { name = "fight_states", states = {} }
    f.set("enemyIsBoss", ask.enemy)
    if ask.distance then f.set("enemyDistance", ask.distance) end
    for i, state in ipairs(ask.states) do
      for _, option in ipairs(options) do f.set(option.id, state.up[option.id]) end
      for _, effect in ipairs(effects) do if effect.owner then f.switch(effect, state.up[effect.id] or false) end end
      f.set("conditionEnemyLowLife", state.low or nil)
      local out = f.measure()
      res.states[i] = { dps = out.CombinedDPS or 0, speed = out.Speed or 0, mana = mana_of(out) }
    end
    return res
  end)
end

-- O que cada defesa muda na conta do golpe, na ordem mostrada; o valor é o de quem não tem a defesa
local HIT_STEPS = {
  { id = "resistance", off = { ["%sResistTakenHitMulti"] = 1 } },
  { id = "armour", off = { ["%sEffectiveAppliedArmour"] = 0 } },
  { id = "reduction", off = { ["Base%sDamageReductionWhenHit"] = 0, ["%sEnemyOverwhelm"] = 0 } },
  { id = "taken", off = { ["%stakenFlat"] = 0, ["%sAfterReductionTakenHitMulti"] = 1 } },
}
local HARDEST_HIT = 1e8

local function hurt_by(raw, kind, player) return (build.calcsTab.calcs.takenHitFromDamage(raw, kind, player)) end

-- Menor golpe que chega com `value` depois das defesas; nil quando elas não deixam passar tanto
local function before_defences(value, kind, player)
  local low, high = 0, value
  while hurt_by(high, kind, player) < value do
    low, high = high, high * 2
    if high > HARDEST_HIT then return end
  end
  while high - low > 1 do
    local mid = math.floor((low + high) / 2)
    if hurt_by(mid, kind, player) < value then low = mid else high = mid end
  end
  return math.ceil(high)
end

-- Quanto cada defesa tirou: o motor refaz o golpe sem nenhuma e as devolve uma por vez
local function hit_steps(raw, kind, player)
  local out, saved, steps = player.output, {}, {}
  for i, step in ipairs(HIT_STEPS) do
    saved[i] = {}
    for key, value in pairs(step.off) do
      for _, t in ipairs(DAMAGE) do
        local name = key:format(t)
        saved[i][name] = out[name] == nil and "missing" or out[name]
        out[name] = value
      end
    end
  end
  local ok, before = pcall(hurt_by, raw, kind, player)
  -- sobra aqui o que não é de nenhuma das quatro
  local other = ok and raw - before
  for i, step in ipairs(HIT_STEPS) do
    for name, value in pairs(saved[i]) do out[name] = value ~= "missing" and value or nil end
    if ok then
      local now = hurt_by(raw, kind, player)
      steps[step.id], before = before - now, now
    end
  end
  if not ok then error(before, 0) end
  steps.taken = steps.taken + other
  return steps
end

-- O golpe inteiro com a vida, o escudo e o resto cheios
local function endure(raws)
  local player, calcs = build.calcsTab.mainEnv.player, build.calcsTab.calcs
  local all = {}
  for kind, raw in pairs(raws) do
    local _, parts = calcs.takenHitFromDamage(raw, kind, player)
    for t, amount in pairs(parts) do all[t] = (all[t] or 0) + amount end
  end
  local pools, lost = calcs.reducePoolsByDamage(nil, all, player), {}
  for _, by in pairs(pools.resourcesLostToTypeDamage) do
    for pool, amount in pairs(by) do lost[pool] = (lost[pool] or 0) + amount end
  end
  -- a última fração de vida não segura ninguém de pé
  local alive = pools.Life >= 1
  return { alive = alive, margin = alive and pools.hitPoolRemaining or -math.max(1, math.ceil(pools.OverkillDamage)), life = pools.Life,
    shield = pools.EnergyShield, lost = lost, parts = all }
end

-- O valor informado vira o golpe antes das defesas do personagem como ele está agora
local function raws_of(ask)
  local player, raws = build.calcsTab.mainEnv.player, {}
  for kind, value in pairs(ask.hit) do
    raws[kind] = ask.after and before_defences(value, kind, player) or not ask.after and value or nil
    if not raws[kind] then refuse("hit_impossible", "the defences never let this much damage through", { kind = kind }) end
  end
  return raws
end

-- O maior valor que um mod sozinho dá num item, como "+# to maximum Life"
local function strongest_mod(template)
  local wanted, most = template:lower(), 0
  for _, mod in pairs(data.itemMods.Item) do
    local open = false
    for _, weight in ipairs(mod.weightVal or {}) do open = open or weight > 0 end
    if open and #mod == 1 then
      local top
      local text = mod[1]:lower():gsub("%([%d%.]+%-([%d%.]+)%)", "%1"):gsub("[%d%.]+", function(n) top = tonumber(n) return "#" end)
      if text == wanted then most = math.max(most, top) end
    end
  end
  return most
end

-- Mudanças de uma defesa só, com o limite de cada uma: a resistência vai até o máximo, e o resto até o maior mod de um item
local function hit_changes(parts, out, lost)
  local list = {}
  local function add(id, kind, template, limit)
    if limit >= 1 then list[#list + 1] = { id = id, kind = kind, template = template, limit = math.ceil(limit) } end
  end
  for _, t in ipairs(DAMAGE) do
    if parts[t] and t ~= "Physical" then
      local short = (out["Missing" .. t .. "Resist"] or 0)
      add("resistance", t, "+#% to " .. t .. " Resistance", short)
      if short <= 0 then add("max_resistance", t, "+#% to maximum " .. t .. " Resistance", strongest_mod("+#% to maximum " .. t .. " Resistance")) end
    end
  end
  for _, pool in ipairs({ { "armour", "+# to Armour" }, { "life", "+# to maximum Life" }, { "energy_shield", "+# to maximum Energy Shield" } }) do
    add(pool[1], nil, pool[2], strongest_mod(pool[2]))
  end
  if lost.mana then add("mana", nil, "+# to maximum Mana", strongest_mod("+# to maximum Mana")) end
  return list
end

-- O jogo não disse quem bateu: monstro comum, sem penetração
local function common_monster(f)
  f.set("enemyIsBoss", "None")
  for _, t in ipairs({ "Fire", "Cold", "Lightning" }) do f.set("enemy" .. t .. "Pen", 0) end
  f.set("enemyPhysicalOverwhelm", 0)
end

local function chances_of(out)
  return { evade = out.EvadeChance or 0, block = out.EffectiveBlockChance or 0, deflect = out.DeflectChance or 0, deflected = out.DeflectEffect or 0 }
end

-- Sem golpe informado: o maior de cada tipo que o personagem aguenta e quanto cada defesa sozinha levantaria o menor deles
local function weak_point(xml)
  return in_fight(xml, function(f)
    common_monster(f)
    f.measure()
    local out, res = build.calcsTab.mainEnv.player.output, { name = "weak_point", hits = {}, resists = {}, changes = {} }
    local function most(kind) return build.calcsTab.mainEnv.player.output[kind .. "MaximumHitTaken"] end
    local weakest
    for _, kind in ipairs(DAMAGE) do
      -- quem é imune a um tipo não tem limite, e esse tipo fica de fora
      if most(kind) and most(kind) < math.huge then
        res.hits[kind] = most(kind)
        if not weakest or most(kind) < res.hits[weakest] then weakest = kind end
      end
      if kind ~= "Physical" then res.resists[kind] = { now = out[kind .. "Resist"], missing = math.max(0, out["Missing" .. kind .. "Resist"] or 0) } end
    end
    res.weakest, res.chances = weakest, chances_of(out)
    if not weakest then return res end
    local now = endure({ [weakest] = res.hits[weakest] })
    for _, change in ipairs(hit_changes(now.parts, out, now.lost)) do
      -- o maior golpe sobe a cada ponto, então o limite de cada defesa é também a menor mudança que dá o ganho inteiro
      ask_mods((change.template:gsub("#", change.limit)))
      f.measure()
      local after = most(weakest)
      if after > res.hits[weakest] then
        res.changes[#res.changes + 1] = { id = change.id, kind = change.kind, amount = change.limit, most = after }
      end
    end
    table.sort(res.changes, function(a, b) return a.most > b.most end)
    return res
  end)
end

-- Um golpe recebido: quanto cada defesa tirou, o que sobrou da vida e a menor mudança de cada defesa que deixaria a pessoa viva
local function hit(xml, ask)
  return in_fight(xml, function(f)
    local options, effects = fight_options(), fight_effects()
    common_monster(f)
    local kept, known = {}, {}
    for _, option in ipairs(options) do
      -- o que está no alvo não muda o golpe dele aqui
      if not option.id:find("^conditionEnemy") then
        kept[#kept + 1] = { id = option.id, label = option.label, kind = option.kind, on = option.on or false }
        known[option.id] = option
      end
    end
    for _, effect in ipairs(effects) do
      if effect.owner then
        kept[#kept + 1] = { id = effect.id, label = effect.label, kind = effect.kind, on = effect.on }
        known[effect.id] = effect
      end
    end
    local function put(id, value)
      if known[id].owner then f.switch(known[id], value and true or false) else f.set(id, value or nil) end
    end
    for _, effect in ipairs(kept) do
      local wanted = ask.active and ask.active[effect.id]
      if wanted ~= nil then
        effect.on = wanted
        put(effect.id, wanted)
      end
    end
    f.measure()
    local raws = raws_of(ask)
    local now = endure(raws)
    if ask.effects then
      local res = { name = "hit", effects = {} }
      for _, effect in ipairs(kept) do
        put(effect.id, not effect.on and (effect.kind == "count" and 1 or true))
        f.measure()
        local ok, other = pcall(raws_of, ask)
        local changed = not ok
        for kind, raw in pairs(ok and other or {}) do changed = changed or math.abs(raw - raws[kind]) > 1 end
        if changed or math.abs(endure(other).margin - now.margin) > 1 then res.effects[#res.effects + 1] = effect end
        put(effect.id, effect.on)
      end
      return res
    end
    local player = build.calcsTab.mainEnv.player
    local out, res = player.output, { name = "hit", types = {}, changes = {} }
    for _, kind in ipairs(DAMAGE) do if raws[kind] then
      local becomes = {}
      for t, percent in pairs(player.damageShiftTable[kind]) do if percent > 0 and t ~= kind then becomes[t] = percent end end
      res.types[#res.types + 1] = { type = kind, raw = raws[kind], taken = hurt_by(raws[kind], kind, player), steps = hit_steps(raws[kind], kind, player),
        resist = out[kind .. "Resist"], becomes = next(becomes) and becomes or nil }
    end end
    res.alive, res.margin, res.life_left, res.shield_left, res.lost = now.alive, now.margin, now.life, now.shield, now.lost
    res.pools = { life = out.LifeRecoverable, energy_shield = out.EnergyShieldRecoveryCap, mana = out.ManaUnreserved }
    res.chances = chances_of(out)
    if now.alive then return res end
    for _, change in ipairs(hit_changes(now.parts, out, now.lost)) do
      local function try(amount)
        ask_mods((change.template:gsub("#", amount)))
        f.measure()
        return endure(raws)
      end
      local best = try(change.limit)
      if best.alive then
        local low, high = 0, change.limit
        while high - low > 1 do
          local mid = math.floor((low + high) / 2)
          if try(mid).alive then high = mid else low = mid end
        end
        change.amount = high
      else
        change.missing = -best.margin
      end
      change.template = nil
      -- uma defesa que nem no limite muda este golpe fica de fora
      if best.margin ~= now.margin then res.changes[#res.changes + 1] = change end
    end
    return res
  end)
end

local function emit(name, fn, ...)
  local ok, res = pcall(fn, ...)
  if not ok then clean = nil end
  io.write("@@", json.encode(ok and res or { name = name, error = failure(res) }), "\n")
end

local function batch(request)
  local xml = request.xml
  -- a skill principal escolhida no app vale só aqui: o arquivo do build não muda
  if request.main then xml = xml:gsub('mainSocketGroup="%d+"', ('mainSocketGroup="%d"'):format(request.main), 1) end
  if part_of ~= xml then
    part, part_of = nil, xml
    -- um build com defeito dá o erro no pedido que o usar
    local ok, best = pcall(function() open_clean(xml) return strongest_part() end)
    if ok then part = best else clean = nil end
  end
  if request.catalog then emit("catalog", catalog, xml) end
  if request.lookup then emit("lookup", lookup, xml, request.lookup) end
  if request.inspect then emit("inspect", inspect, xml) end
  if request.search then emit("search", search, xml, request.search) end
  if request.trade_stats then emit("trade_stats", trade_stats) end
  if request.weigh then emit("weigh", weigh, xml, request.weigh) end
  if request.ladder then emit("ladder", ladder, xml, request.ladder) end
  if request.rate then emit("rate", rate, xml, request.rate) end
  if request.fight then emit("fight", fight, xml, request.fight) end
  if request.fight_states then emit("fight_states", fight_states, xml, request.fight_states) end
  if request.hit then emit("hit", hit, xml, request.hit) end
  if request.weak_point then emit("weak_point", weak_point, xml) end
  if request.respec then emit("respec", respec, xml, request.respec) end
  if request.craft then emit("craft", craft, xml, request.craft) end
  for _, job in ipairs(request.jobs or {}) do
    emit(job.name, run, xml, job)
  end
end

io.write("@@READY\n")
io.flush()
for line in io.lines() do
  local ok, request = pcall(json.decode, line)
  if ok and request then ok, request = pcall(batch, request) end
  if not ok then io.write("@@", json.encode({ name = "request", error = failure(request) }), "\n") end
  io.write("@@END\n")
  io.flush()
end
