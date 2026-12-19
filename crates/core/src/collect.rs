use crate::engine::single;
use crate::{advice, art, item, paths, planner, trade, Character, Engine, Settings};
use crate::character::{group_text, Gem};
use anyhow::{anyhow, bail, Context, Result};
use serde_json::{json, Map, Value};
use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;
use std::thread;

pub const ATTRS: [&str; 3] = ["Str", "Dex", "Int"];
pub const SLOTS: &[&str] = &[
    "Weapon 1", "Weapon 2", "Helmet", "Body Armour", "Gloves", "Boots", "Amulet", "Ring 1", "Ring 2", "Belt", "Flask 1",
    "Flask 2", "Charm 1", "Charm 2", "Charm 3",
];
const MODS: &[&str] = &[
    "10% increased Attack Speed",
    "30% increased Physical Damage",
    "20% increased Projectile Damage",
    "Adds 10 to 20 Physical Damage to Attacks",
    "+1 to Level of all Projectile Skills",
    "+1 to Level of all Melee Skills",
    "30% increased Critical Hit Chance",
    "20% increased Critical Damage Bonus",
    "Gain 10% of Damage as Extra Lightning Damage",
];
const DROP: [&str; 4] = ["CombinedDPS", "Life", "EnergyShield", "TotalEHP"];
const LEVEL: [&str; 5] = ["CombinedDPS", "Life", "Mana", "EnergyShield", "TotalEHP"];
const MAX_HIT: [&str; 7] = [
    "PhysicalMaximumHitTaken", "FireMaximumHitTaken", "ColdMaximumHitTaken", "LightningMaximumHitTaken",
    "ChaosMaximumHitTaken", "Life", "TotalEHP",
];
/// Menor nível de gema e de personagem nos gráficos, se os da pessoa não forem menores
const LOWEST: (u32, u32) = (12, 60);
const STAGE_GEM_LEVEL: u64 = 20;
const TOP_SUPPORTS: usize = 20;
/// Etapa única de quem não segue nenhuma build
const OWN_STAGE: &str = "Seu personagem";

pub type Results = HashMap<String, Value>;
pub type Progress<'a> = &'a (dyn Fn(usize, usize) + Sync);

pub fn num(v: &Value, key: &str) -> f64 {
    v[key].as_f64().unwrap_or(0.0)
}

fn pick(v: &Value, keys: &[&str]) -> Value {
    Value::Object(keys.iter().map(|k| (k.to_string(), v[*k].clone())).collect())
}

/// Motores em paralelo, cada um com o PoB inteiro na memória (cerca de 500 MB).
pub struct Pool {
    engines: Vec<Engine>,
    build: PathBuf,
}

impl Pool {
    pub fn start(root: &Path, build: &Path) -> Result<Self> {
        let size = thread::available_parallelism().map_or(1, |n| n.get() / 2).clamp(1, 4);
        let engines = thread::scope(|s| {
            let starting: Vec<_> = (0..size).map(|_| s.spawn(|| Engine::start(root))).collect();
            starting.into_iter().map(|t| t.join().map_err(|_| anyhow!("o motor do PoB caiu ao iniciar"))?).collect::<Result<_>>()
        })?;
        Ok(Pool { engines, build: build.into() })
    }

    pub fn ask(&mut self, request: Value) -> Result<Value> {
        single(self.engines[0].ask(&self.build, request)?)
    }

    pub fn run(&mut self, jobs: &[Value], progress: Progress) -> Result<Results> {
        let (next, done) = (AtomicUsize::new(0), AtomicUsize::new(0));
        let results = Mutex::new(HashMap::with_capacity(jobs.len()));
        let build = &self.build;
        thread::scope(|s| {
            let running: Vec<_> = self
                .engines
                .iter_mut()
                .map(|engine| {
                    let (next, done, results) = (&next, &done, &results);
                    s.spawn(move || -> Result<()> {
                        while let Some(job) = jobs.get(next.fetch_add(1, Ordering::Relaxed)) {
                            for r in engine.calc(build, std::slice::from_ref(job))? {
                                let name = r["name"].as_str().unwrap_or_default().to_string();
                                results.lock().unwrap().insert(name, r);
                            }
                            progress(done.fetch_add(1, Ordering::Relaxed) + 1, jobs.len());
                        }
                        Ok(())
                    })
                })
                .collect();
            running.into_iter().try_for_each(|t| t.join().map_err(|_| anyhow!("um motor do PoB caiu"))?)
        })?;
        Ok(results.into_inner().unwrap())
    }
}

/// Resultado que a coleta não pode dispensar.
pub fn need<'a>(results: &'a Results, name: &str) -> Result<&'a Value> {
    let r = results.get(name).with_context(|| format!("sem resultado para {name}"))?;
    match r["error"].as_str() {
        Some(error) => bail!("{name}: {error}"),
        None => Ok(r),
    }
}

fn skill_name(catalog: &Value, id: &str) -> String {
    let id = id.rsplit('/').next().unwrap_or(id);
    let gems = catalog["gems"].as_object();
    let known = gems.into_iter().flatten().filter(|(_, g)| g["id"] == id).map(|(n, _)| n.clone()).min();
    let bare = id.replace("SkillGem", "").replace("SupportGem", "");
    let squeezed = bare.trim_start_matches("Ascendancy").to_lowercase();
    let by_name = || {
        let same = |n: &&String| n.chars().filter(|c| c.is_alphanumeric()).collect::<String>().to_lowercase() == squeezed;
        catalog["gems"].as_object()?.keys().find(same).cloned()
    };
    known.or_else(by_name).unwrap_or(bare)
}

fn stage_skills(catalog: &Value, plan: &Value) -> Vec<Value> {
    let ids = |v: &Value| v["id"].as_str().unwrap_or_default().to_string();
    plan["skills"]
        .as_array()
        .into_iter()
        .flatten()
        .map(|s| {
            let supports: Vec<String> =
                s["support_skills"].as_array().into_iter().flatten().map(|x| skill_name(catalog, &ids(x))).collect();
            let id = ids(s);
            json!({ "id": id.rsplit('/').next(), "level": interval(&s["level_interval"]), "supports": supports, "name": skill_name(catalog, &id) })
        })
        .collect()
}

/// O arquivo do planner vem de fora: só passa uma lista de números inteiros.
fn interval(v: &Value) -> Option<Vec<u64>> {
    v.as_array()?.iter().map(Value::as_u64).collect::<Option<Vec<_>>>().filter(|l| !l.is_empty())
}

/// Base da peça que a etapa pede, e o nome se for um único.
fn slot_item(slot: &Value) -> Option<(Option<&str>, &str)> {
    if let Some(unique) = slot["unique_name"].as_str().filter(|n| !n.is_empty()) {
        return Some((Some(unique), unique));
    }
    let base = slot["additional_text"].as_str()?.lines().next()?.trim();
    (!base.is_empty()).then_some((None, base))
}

fn needs_of(what: &str, kind: &str, level: &Value, req: &Value, slot: Option<&str>) -> Option<Value> {
    if ATTRS.iter().all(|a| num(req, a) == 0.0) {
        return None;
    }
    let mut out = json!({ "what": what, "kind": kind, "level": level, "Str": req["Str"], "Dex": req["Dex"], "Int": req["Int"] });
    if let Some(slot) = slot {
        out["slot"] = json!(slot);
    }
    Some(out)
}

fn gem_req<'a>(lookup: &'a Value, name: &str, level: u64) -> Option<&'a Value> {
    lookup["gems"][name].as_array()?.iter().rev().find(|r| r["level"].as_u64().unwrap_or(0) <= level)
}

fn stage_needs(lookup: &Value, skills: &[Value], slots: &[Value]) -> Vec<Value> {
    let gems = skills.iter().filter_map(|s| {
        let name = s["name"].as_str()?;
        needs_of(name, "gema", &json!(STAGE_GEM_LEVEL), gem_req(lookup, name, STAGE_GEM_LEVEL)?, None)
    });
    let items = slots.iter().filter_map(|s| {
        let (unique, name) = slot_item(s)?;
        let base = match unique {
            Some(u) => lookup["uniques"][u].as_str()?,
            None => name,
        };
        let req = lookup["bases"].get(base)?;
        needs_of(name, "item", &req["level"], req, s["inventory_id"].as_str())
    });
    gems.chain(items).collect()
}

/// Recalcula design/data.json. Devolve o DPS atual.
pub fn collect(root: &Path, build: &Path, progress: Progress) -> Result<f64> {
    let design = root.join("design");
    let ch = Character::load(build)?;
    if ch.groups.is_empty() || ch.main().gems.is_empty() {
        bail!("o build não tem gemas na skill principal");
    }
    let tree: Value = serde_json::from_slice(&fs::read(design.join("tree.json"))?).context("lendo tree.json")?;
    let key = planner::ascendancy_key(root, &ch.ascendancy).unwrap_or_default();
    let plan = planner::followed(planner::plans(), Settings::load(root).plan.as_deref(), &key);
    let own = vec![planner::Stage { name: OWN_STAGE.into(), plan: Value::Null }];
    let stages = plan.as_ref().map_or(&own, |p| &p.stages);
    let league = ch.league.clone().unwrap_or_else(|| trade::LEAGUE.into());
    let notes: Value = serde_json::from_slice(&fs::read(design.join("notes.json"))?).context("lendo notes.json")?;
    let mut pool = Pool::start(root, build)?;
    let catalog = pool.ask(json!({ "catalog": true }))?;

    let mut plans: Vec<(Vec<Value>, Vec<Value>)> = Vec::new();
    for stage in stages {
        let slots = stage.plan["inventory_slots"].as_array().cloned().unwrap_or_default();
        let skills = if plan.is_some() { stage_skills(&catalog, &stage.plan) } else { own_skills(&ch) };
        plans.push((skills, slots));
    }
    let mut gear: Vec<(&str, Value)> = Vec::new();
    let extra = ch.gear.keys().map(String::as_str).filter(|s| !SLOTS.contains(s));
    for slot in SLOTS.iter().copied().chain(extra) {
        if let Some(text) = ch.gear.get(slot) {
            gear.push((slot, item::parse(text)));
        }
    }
    let mut ask = ask_for(&ch, &plans, &gear, stages);
    let unknown = notes["unique_bases"].as_object().cloned().unwrap_or_default();
    if let Some(bases) = ask["bases"].as_array_mut() {
        bases.extend(unknown.values().cloned());
    }
    let mut lookup = pool.ask(json!({ "lookup": ask }))?;
    for (name, base) in unknown {
        if lookup["uniques"][&name].is_null() {
            lookup["uniques"][&name] = base;
        }
    }

    let main_gems = &ch.main().gems;
    let candidates: Vec<&String> = catalog["gems"]
        .as_object()
        .into_iter()
        .flatten()
        .filter(|(name, g)| g["support"] == true && !main_gems.iter().any(|m| m.name == **name))
        .map(|(name, _)| name)
        .collect();
    let jobs = first_jobs(&ch, stages, &gear, &candidates);
    let first = pool.run(&jobs, progress)?;
    let base = need(&first, "base")?;

    for (slot, it) in &mut gear {
        let mut drop = Value::Null;
        if SLOTS.contains(slot) {
            let without = need(&first, &format!("slot|{slot}"))?;
            drop = Value::Object(DROP.iter().map(|k| (k.to_string(), json!(num(without, k) - num(base, k)))).collect());
        }
        it["drop"] = drop;
        let typed = it["base"].as_str().unwrap_or_default();
        let mut query = json!({ "type": lookup["bases"][typed]["base"].as_str().unwrap_or(typed) });
        if it["rarity"] == "Unique" {
            query["name"] = it["name"].clone();
        }
        it["trade"] = json!(trade::link(&league, &query));
    }

    let mut supports: Vec<Value> = Vec::new();
    for name in &candidates {
        let Some(r) = first.get(&format!("sup|{name}")) else { continue };
        if r["supports"].as_array().is_some_and(|s| s.iter().any(|x| x == name.as_str())) {
            let mut entry = json!({ "name": name, "dps": r["CombinedDPS"] });
            entry.as_object_mut().unwrap().extend(catalog["gems"][name.as_str()].as_object().cloned().unwrap_or_default());
            supports.push(entry);
        }
    }
    supports.sort_by(|a, b| num(b, "dps").total_cmp(&num(a, "dps")).then_with(|| a["name"].as_str().cmp(&b["name"].as_str())));
    let without = main_gems[1..]
        .iter()
        .map(|g| Ok(json!({ "name": g.name, "dps": need(&first, &format!("without|{}", g.name))?["CombinedDPS"] })))
        .collect::<Result<Vec<_>>>()?;

    let mut stage_out = Vec::new();
    let mut stage_attrs = Vec::new();
    for (stage, (skills, slots)) in stages.iter().zip(&plans) {
        let r = need(&first, &format!("stage|{}", stage.name))?;
        let needs = stage_needs(&lookup, skills, slots);
        let mut slots = slots.clone();
        for slot in &mut slots {
            if let Some((Some(unique), _)) = slot_item(slot) {
                slot["trade"] = json!(trade::link(&league, &json!({ "name": unique })));
            }
        }
        stage_out.push(json!({
            "name": stage.name, "dps": r["CombinedDPS"], "life": r["Life"], "es": r["EnergyShield"],
            "points": if stage.plan.is_null() { ch.nodes.len() } else { stage.passives().len() }, "skills": skills, "slots": slots,
        }));
        let (mut max, mut driver) = (Map::new(), Map::new());
        for a in ATTRS {
            let top = needs.iter().map(|n| num(n, a)).fold(0.0, f64::max);
            max.insert(a.into(), json!(top as i64));
            driver.insert(a.into(), needs.iter().find(|n| top > 0.0 && num(n, a) == top).map_or(Value::Null, |n| n["what"].clone()));
        }
        stage_attrs.push(json!({ "name": stage.name, "max": max, "driver": driver, "needs": needs }));
    }

    let groups = ch
        .groups
        .iter()
        .enumerate()
        .map(|(i, g)| {
            let gems: Vec<Value> = g.gems.iter().map(|gem| gem_json(gem, &catalog)).collect();
            let r = first.get(&format!("group|{}", i + 1));
            json!({ "gems": gems, "slot": g.slot, "dps": r.map(|r| r["CombinedDPS"].clone()) })
        })
        .collect::<Vec<_>>();
    let levels = levels(&ch)
        .map(|l| {
            let mut row = json!({ "level": l });
            row.as_object_mut().unwrap().extend(pick(need(&first, &format!("lvl|{l}"))?, &LEVEL).as_object().cloned().unwrap_or_default());
            Ok(row)
        })
        .collect::<Result<Vec<_>>>()?;
    let mut max_hit = Map::new();
    max_hit.insert(ch.level.to_string(), pick(base, &MAX_HIT));
    for l in [90, 100] {
        max_hit.insert(l.to_string(), pick(need(&first, &format!("lvl|{l}"))?, &MAX_HIT));
    }
    let gem_levels = gem_levels(&ch)
        .map(|l| Ok(json!({ "level": l, "dps": need(&first, &format!("gem|{l}"))?["CombinedDPS"] })))
        .collect::<Result<Vec<_>>>()?;

    let facts = advice::Facts {
        ch: &ch, league: &league, followed: plan.is_some(), base, first: &first, catalog: &catalog, lookup: &lookup, notes: &notes, gear: &gear,
        supports: &supports, without: &without, gem_levels: &gem_levels, stages: &stage_out,
    };
    let advice = advice::build(&facts, &mut pool)?;
    drop(pool);
    supports.truncate(TOP_SUPPORTS);
    let art = art::resolve(&design, &wanted_art(&groups, &gear, &stage_out, &supports, &advice, &lookup));

    let data = json!({
        "char": { "class": ch.class, "asc": ch.ascendancy, "level": ch.level, "league": league, "portrait": portrait(&tree, &ch.ascendancy) },
        "build": build.file_stem().map(|n| n.to_string_lossy()),
        "tree": own_tree(&ch, stages, &lookup),
        "modified": paths::modified(build),
        "base": base,
        "main": ch.main_group,
        "groups": groups,
        "gear": gear.iter().map(|(s, i)| (s.to_string(), i.clone())).collect::<Map<_, _>>(),
        "mods": MODS.iter().map(|m| Ok(json!({ "mod": m, "dps": need(&first, &format!("mod|{m}"))?["CombinedDPS"] }))).collect::<Result<Vec<_>>>()?,
        "levels": levels,
        "gemLevels": gem_levels,
        "supports": supports,
        "without": without,
        "stages": stage_out,
        "plan": plan.as_ref(),
        "maxhit": max_hit,
        "art": art,
        "actions": advice["actions"],
        "combined": advice["combined"],
        "caveats": notes["caveats"],
        "swaps": advice["swaps"],
        "attributes": {
            "current": pick(base, &ATTRS),
            "required": ATTRS.iter().map(|a| (a.to_string(), base[format!("Req{a}")].clone())).collect::<Map<_, _>>(),
            "sources": sources(&first, base, &gear)?,
            "needs": current_needs(&ch, &gear, &lookup),
            "stages": stage_attrs,
            "mainGem": lookup["gems"][main_gems[0].name.as_str()],
        },
    });
    paths::write(&design.join("data.json"), data.to_string().as_bytes())?;
    Ok(num(base, "CombinedDPS"))
}

fn gem_json(gem: &Gem, catalog: &Value) -> Value {
    let mut out = json!({ "name": gem.name, "level": gem.level, "quality": gem.quality, "color": "White", "tags": "", "support": false, "tier": 0 });
    out.as_object_mut().unwrap().extend(catalog["gems"][gem.name.as_str()].as_object().cloned().unwrap_or_default());
    out
}

fn ask_for(ch: &Character, plans: &[(Vec<Value>, Vec<Value>)], gear: &[(&str, Value)], stages: &[planner::Stage]) -> Value {
    let mut gems: BTreeSet<&str> = ch.groups.iter().flat_map(|g| g.gems.iter().map(|x| x.name.as_str())).collect();
    let mut bases: BTreeSet<&str> = gear.iter().filter_map(|(_, i)| i["base"].as_str()).collect();
    let mut uniques = BTreeSet::new();
    for (skills, slots) in plans {
        gems.extend(skills.iter().filter_map(|s| s["name"].as_str()));
        for (unique, name) in slots.iter().filter_map(slot_item) {
            if unique.is_some() { uniques.insert(name) } else { bases.insert(name) };
        }
    }
    let passives: BTreeSet<&str> = stages.iter().flat_map(|s| s.passives()).collect();
    json!({ "gems": gems, "bases": bases, "uniques": uniques, "passives": passives })
}

fn first_jobs(ch: &Character, stages: &[planner::Stage], gear: &[(&str, Value)], candidates: &[&String]) -> Vec<Value> {
    let main = &ch.main().gems;
    let mut jobs = vec![json!({ "name": "base" })];
    let equipped: Map<String, Value> = gear.iter().map(|(s, _)| (s.to_string(), json!(""))).collect();
    jobs.push(json!({ "name": "naked", "items": equipped }));
    for (slot, _) in gear {
        jobs.push(json!({ "name": format!("slot|{slot}"), "items": { *slot: "" } }));
    }
    for s in stages {
        let mut job = json!({ "name": format!("stage|{}", s.name) });
        if !s.plan.is_null() {
            job["passives"] = json!(s.passives());
        }
        jobs.push(job);
    }
    for (i, g) in ch.groups.iter().enumerate().filter(|(_, g)| !g.gems.is_empty()) {
        jobs.push(json!({ "name": format!("group|{}", i + 1), "group": i + 1 }));
        if !std::ptr::eq(g, ch.main()) {
            jobs.push(json!({ "name": format!("off|{}", i + 1), "disable": [i + 1] }));
        }
    }
    jobs.extend(MODS.iter().map(|m| json!({ "name": format!("mod|{m}"), "mods": m })));
    jobs.extend(levels(ch).map(|l| json!({ "name": format!("lvl|{l}"), "level": l })));
    for level in gem_levels(ch) {
        let mut gems = main.clone();
        gems[0].level = level;
        jobs.push(json!({ "name": format!("gem|{level}"), "skill": group_text(&gems) }));
    }
    for (i, gem) in main.iter().enumerate().skip(1) {
        let mut gems = main.clone();
        gems.remove(i);
        jobs.push(json!({ "name": format!("without|{}", gem.name), "skill": group_text(&gems) }));
    }
    for name in candidates {
        let mut gems = main.clone();
        gems.push(Gem { name: name.to_string(), level: 1, quality: 0 });
        jobs.push(json!({ "name": format!("sup|{name}"), "skill": group_text(&gems) }));
    }
    jobs
}

fn sources(first: &Results, base: &Value, gear: &[(&str, Value)]) -> Result<Vec<Value>> {
    let mut out = vec![pick(need(first, "naked")?, &ATTRS)];
    out[0]["source"] = json!("Árvore e classe");
    for (slot, it) in gear {
        let without = need(first, &format!("slot|{slot}"))?;
        let gives = ATTRS.map(|a| num(base, a) - num(without, a));
        if gives.iter().any(|v| *v != 0.0) {
            out.push(json!({ "source": it["name"], "slot": slot, "Str": gives[0], "Dex": gives[1], "Int": gives[2] }));
        }
    }
    Ok(out)
}

fn current_needs(ch: &Character, gear: &[(&str, Value)], lookup: &Value) -> Vec<Value> {
    let gems = ch.groups.iter().flat_map(|g| &g.gems).filter_map(|g| {
        needs_of(&g.name, "gema", &json!(g.level), gem_req(lookup, &g.name, g.level.into())?, None)
    });
    let items = gear.iter().filter_map(|(slot, it)| {
        let req = lookup["bases"].get(it["base"].as_str()?)?;
        needs_of(it["name"].as_str()?, "item", &req["level"], req, Some(slot))
    });
    gems.chain(items).collect()
}

fn wanted_art(groups: &[Value], gear: &[(&str, Value)], stages: &[Value], supports: &[Value], advice: &Value, lookup: &Value) -> art::Wanted {
    let text = |v: &Value| v.as_str().map(str::to_string);
    let list = |v: &Value| v.as_array().cloned().unwrap_or_default();
    let mut gems: BTreeSet<String> = supports.iter().filter_map(|s| text(&s["name"])).collect();
    gems.extend(groups.iter().flat_map(|g| list(&g["gems"])).filter_map(|g| text(&g["name"])));
    gems.extend(list(&advice["swaps"]).iter().filter_map(|s| text(&s["to"])));
    let mut items = BTreeSet::new();
    for (_, it) in gear {
        let (name, base) = (it["name"].as_str().unwrap_or_default(), it["base"].as_str().unwrap_or_default());
        let page = if it["rarity"] == "Unique" { name } else { lookup["bases"][base]["base"].as_str().unwrap_or(base) };
        items.insert((name.to_string(), page.to_string()));
    }
    for stage in stages {
        for skill in list(&stage["skills"]) {
            gems.extend(text(&skill["name"]));
            gems.extend(list(&skill["supports"]).iter().filter_map(text));
        }
        for slot in list(&stage["slots"]) {
            if let Some((_, name)) = slot_item(&slot) {
                items.insert((name.to_string(), name.to_string()));
            }
        }
    }
    art::Wanted { gems, items }
}

fn own_skills(ch: &Character) -> Vec<Value> {
    let skills = ch.groups.iter().filter_map(|g| g.gems.split_first());
    skills.map(|(skill, supports)| json!({ "name": skill.name, "level": null, "supports": supports.iter().map(|s| &s.name).collect::<Vec<_>>() })).collect()
}

fn own_tree(ch: &Character, stages: &[planner::Stage], lookup: &Value) -> Value {
    let plans: Map<String, Value> = stages
        .iter()
        .map(|s| {
            let ids: Vec<&Value> = s.passives().iter().filter_map(|p| lookup["passives"].get(*p)).collect();
            (s.name.clone(), if s.plan.is_null() { json!(ch.nodes) } else { json!(ids) })
        })
        .collect();
    json!({ "mine": ch.nodes, "plans": plans })
}

/// Folha de arte da classe e o recorte da ascendência.
fn portrait(tree: &Value, ascendancy: &str) -> Value {
    let Some(image) = tree["art"]["asc"][ascendancy]["image"].as_str() else { return Value::Null };
    let sheet = format!("background-{}.webp", image.trim_start_matches("class").split(':').next().unwrap_or_default().to_lowercase());
    json!({ "rect": tree["art"]["sprites"][sheet.as_str()][image], "sheet": sheet })
}

fn gem_levels(ch: &Character) -> impl Iterator<Item = u32> {
    ch.main().gems[0].level.clamp(1, LOWEST.0)..=21
}

fn levels(ch: &Character) -> impl Iterator<Item = u32> {
    ((ch.level / 10 * 10).clamp(1, LOWEST.1)..=100).filter(|l| l % 5 == 0)
}
