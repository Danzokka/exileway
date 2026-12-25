-- Usage: luajit calc.lua jobs.json | luajit calc.lua --serve  (cwd = vendor/pob/src)
local json = require("dkjson")
local serving = arg[1] == "--serve"
local jobs = serving and { fix_whirling = os.getenv("POB_UNPATCHED") ~= "1" } or json.decode(io.open(arg[1]):read("*a"))
-- current LuaJIT refuses the "#@" first line of the Path of Building files
function dofile(path)
  local f = assert(io.open(path))
  local src = f:read("*a"):gsub("^#[^\n]*", "")
  f:close()
  return assert(loadstring(src, "@" .. path))()
end
dofile("HeadlessWrapper.lua")

-- Path of Building 0.26.0 does not flag Whirling Blades as a projectile, which leaves projectile damage out
if jobs.fix_whirling then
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

-- Minion skills leave the player's own damage at zero: the damage is on the minion
local function with_minion(out)
  local minion = out.Minion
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

-- XML of the build in memory while no scenario is applied to it
local clean
-- Path of Building keeps the calculator of the last scenario until the next rebuild
local stale = false

local function open_clean(xml)
  if clean ~= xml then
    loadBuildFromXML(xml, "lab")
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

local function run(xml, job)
  if job.passives or job.nodes then xml = with_nodes(xml, job) end
  if clean ~= xml then loadBuildFromXML(xml, "lab") end
  clean = nil
  local groups, input = build.skillsTab.socketGroupList, build.configTab.input
  local selected, level, auto, mods = build.mainSocketGroup, build.characterLevel, build.characterLevelAutoMode, input.customMods
  local misfits, skipped = {}, {}
  for slot, text in pairs(job.items or {}) do
    local target = slot_named(slot)
    if text == "" then
      target:SetSelItemId(0)
    else
      local item = item_from(text, slot)
      build.itemsTab:AddItem(item, true)
      target:SetSelItemId(item.id)
      if not build.itemsTab:IsItemValidForSlot(item, slot) then misfits[#misfits + 1] = slot end
      for _, line in ipairs(item.explicitModLines) do
        if line.extra then skipped[#skipped + 1] = line.line end
      end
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
    if disabled[selected] ~= nil and original then keep_part(original.gemList[1], pasted.gemList[1]) end
    build.mainSocketGroup = #groups
  end
  rebuild()
  stale = true
  local out, res = with_minion(build.calcsTab.mainOutput), { name = job.name }
  if #misfits > 0 then res.misfits = misfits end
  if #skipped > 0 then res.skipped = skipped end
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
  res.supports = {}
  for _, effect in ipairs(main and main.effectList or {}) do
    if effect.grantedEffect.support then
      table.insert(res.supports, effect.grantedEffect.name)
    end
  end
  -- items, config and tree cannot be undone safely, so the next scenario loads the XML again
  if not (job.items or job.config or job.passives or job.nodes) then
    -- the rebuild can add the skills granted by items after the pasted group
    for i = #groups, 1, -1 do
      if groups[i] == pasted then table.remove(groups, i) end
    end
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

local function kind_of(effect)
  local types = effect and effect.skillTypes or {}
  if types[SkillType.Minion] or types[SkillType.CreatesMinion] then return "minion" end
  return types[SkillType.Attack] and "attack" or "spell"
end

-- Every gem, and the quest rewards that are not marked in the build
local function catalog(xml)
  open_clean(xml)
  local res = { name = "catalog", gems = {}, quests = {} }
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
local function weigh(xml, ask)
  open_clean(xml)
  local slot = slot_named(ask.slot)
  local current = build.itemsTab.items[slot.selItemId]
  if not (current or ask.base) then refuse("empty_slot", "nothing in " .. ask.slot .. ": give the item base", { slot = ask.slot }) end
  local blank = item_from("Rarity: RARE\nBlank\n" .. (ask.base or current.baseName))
  local option, category = LoadModule("Classes/TradeHelpers").getTradeCategory(ask.slot, blank)
  if not category then refuse("no_trade_category", "the trade site has no category for " .. ask.slot, { slot = ask.slot }) end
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
  for i, text in ipairs(ask.items) do
    local ok, entry = pcall(function()
      local item, best, fits = item_from(text), nil, {}
      for _, slot in ipairs(EQUIPPED) do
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
    essences = {}, runes = {}, free_sockets = 0 }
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
    if mod and mod.type and not taken[mod.group] then
      seen[mod] = seen[mod] or { plus(mod) }
      local worth, line = unpack(seen[mod])
      if worth.dps + worth.ehp > 0.05 then
        res.essences[#res.essences + 1] = { name = essence.name, line = line, affix = mod.type, gain = worth,
          -- the perfect and the corrupted ones work on rare items, in place of a random mod
          swaps = essence.tierLevel == 1 or essence.name:find("^Perfect") ~= nil }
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

-- Damage against an enemy that starts with full life and ends on Low Life, with the conditions the player keeps up
local function fight(xml, ask)
  open_clean(xml)
  local tab, touched = build.configTab, {}
  local function set(id, value)
    if touched[id] == nil then touched[id] = { tab.input[id] } end
    tab.input[id] = value
  end
  local function measure()
    tab:BuildModList()
    rebuild()
    return with_minion(build.calcsTab.mainOutput)
  end
  local function dps() return measure().CombinedDPS or 0 end
  local options = fight_options()
  local ok, res = pcall(function()
    local found = { name = "fight", standard = dps(), threshold = data.misc.LowPoolThreshold, options = options }
    if ask.enemy then set("enemyIsBoss", ask.enemy) end
    if ask.distance then set("enemyDistance", ask.distance) end
    set("conditionEnemyLowLife", nil)
    if ask.measure then
      local plain_dps = dps()
      local wanted = type(ask.measure) == "table" and {}
      for _, id in ipairs(wanted and ask.measure or {}) do wanted[id] = true end
      for _, option in ipairs(options) do if not wanted or wanted[option.id] then
        local was = tab.input[option.id]
        set(option.id, nil)
        local off = was and dps() or plain_dps
        set(option.id, option.kind == "check" or 1)
        option.gain = off > 0 and (dps() / off - 1) * 100 or 0
        set(option.id, was)
      end end
    end
    if ask.active then
      for _, option in ipairs(options) do set(option.id, ask.active[option.id]) end
    end
    local out = measure()
    found.opening = out.CombinedDPS or 0
    found.hit, found.speed, found.projectiles = out.AverageDamage, out.Speed, out.ProjectileCount
    found.mana = { pool = out.ManaUnreserved or 0, cost = out.ManaPerSecondCost or (out.ManaCost or 0) * (out.Speed or 0),
      gain = (out.ManaRegenRecovery or 0) + (out.ManaLeechGainRate or 0) }
    set("conditionEnemyLowLife", true)
    found.finish = dps()
    return found
  end)
  for id, was in pairs(touched) do tab.input[id] = was[1] end
  tab:BuildModList()
  stale = true
  if not ok then error(res, 0) end
  return res
end

local function emit(name, fn, ...)
  local ok, res = pcall(fn, ...)
  if not ok then clean = nil end
  io.write("@@", json.encode(ok and res or { name = name, error = failure(res) }), "\n")
end

local function batch(request)
  local file = assert(io.open(request.build))
  local xml = file:read("*a")
  file:close()
  if request.catalog then emit("catalog", catalog, xml) end
  if request.lookup then emit("lookup", lookup, xml, request.lookup) end
  if request.inspect then emit("inspect", inspect, xml) end
  if request.search then emit("search", search, xml, request.search) end
  if request.trade_stats then emit("trade_stats", trade_stats) end
  if request.weigh then emit("weigh", weigh, xml, request.weigh) end
  if request.rate then emit("rate", rate, xml, request.rate) end
  if request.fight then emit("fight", fight, xml, request.fight) end
  if request.craft then emit("craft", craft, xml, request.craft) end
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
  if not ok then io.write("@@", json.encode({ name = "request", error = failure(request) }), "\n") end
  io.write("@@END\n")
  io.flush()
end
