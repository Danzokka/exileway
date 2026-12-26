//! Measures the active build in Path of Building and writes `ui/data.json`, which feeds the screens.

mod jobs;
mod pool;
mod stages;

use crate::root::{modified_at, read_json, write_atomic};
use crate::{advice, art, history, planner, Result, Root, Settings};
use exileway_pob::{Character, Gem, Item};
use exileway_trade::{search_link, DEFAULT_LEAGUE};
use jobs::{first_jobs, gem_levels, levels, mods_for};
use serde::Serialize;
use serde_json::{json, Map, Value};
use std::collections::BTreeSet;
use std::path::Path;

pub(crate) use pool::{Pool, Results};
pub(crate) use stages::{highest, Need, StageGoals, WantedItem};

/// Version of the content of `data.json`; the screens collect again when they find another one.
pub const DATA_VERSION: u32 = 5;
/// Name of the only stage of a player who follows no build.
pub const OWN_STAGE: &str = "own";
/// Slots shown on the character screen, in order.
pub const SLOTS: [&str; 15] = [
    "Weapon 1",
    "Weapon 2",
    "Helmet",
    "Body Armour",
    "Gloves",
    "Boots",
    "Amulet",
    "Ring 1",
    "Ring 2",
    "Belt",
    "Flask 1",
    "Flask 2",
    "Charm 1",
    "Charm 2",
    "Charm 3",
];
pub(crate) const ATTRIBUTES: [&str; 3] = ["Str", "Dex", "Int"];
const DROP: [&str; 4] = ["CombinedDPS", "Life", "EnergyShield", "TotalEHP"];
const LEVEL: [&str; 5] = ["CombinedDPS", "Life", "Mana", "EnergyShield", "TotalEHP"];
const MAX_HIT: [&str; 7] = [
    "PhysicalMaximumHitTaken",
    "FireMaximumHitTaken",
    "ColdMaximumHitTaken",
    "LightningMaximumHitTaken",
    "ChaosMaximumHitTaken",
    "Life",
    "TotalEHP",
];
const TOP_SUPPORTS: usize = 20;

/// Called with how many scenarios are done and how many there are.
pub type Progress<'a> = &'a (dyn Fn(usize, usize) + Sync);

/// An equipped item with what the character loses without it.
#[derive(Debug, Clone, Serialize)]
pub(crate) struct GearPiece {
    #[serde(skip)]
    pub(crate) slot: String,
    #[serde(flatten)]
    pub(crate) item: Item,
    /// The item as Path of Building saves it, ready to be edited and measured.
    text: String,
    pub(crate) drop: Option<Map<String, Value>>,
    /// Sockets, runes and the origin and tier of each mod.
    detail: Value,
    trade: String,
}

impl GearPiece {
    pub(crate) fn lost(&self, stat: &str) -> f64 {
        self.drop.as_ref().and_then(|d| d[stat].as_f64()).unwrap_or(0.0)
    }
}

pub(crate) fn number(v: &Value, key: &str) -> f64 {
    v[key].as_f64().unwrap_or(0.0)
}

fn pick(v: &Value, keys: &[&str]) -> Map<String, Value> {
    keys.iter().map(|k| (k.to_string(), v[*k].clone())).collect()
}

/// Adds the fields of `extra`, replacing the ones that already exist.
fn merged(mut target: Value, extra: &Value) -> Value {
    if let (Some(target), Some(extra)) = (target.as_object_mut(), extra.as_object()) {
        target.extend(extra.clone());
    }
    target
}

/// Measures the build, writes the data of the screens and returns the current DPS.
///
/// # Errors
///
/// Fails when the build has no main skill, the engine stops or a file cannot be read or written.
pub fn collect(root: &Root, build: &Path, progress: Progress<'_>) -> Result<f64> {
    let ui = root.ui();
    let modified = modified_at(build);
    let character = root.character(build)?;
    let main = character.main_gems()?;
    let tree: Value = read_json(&ui.join("tree.json"))?;
    let notes: advice::Notes = read_json(&ui.join("notes.json"))?;
    let key = planner::ascendancy_key(root, &character.ascendancy).unwrap_or_default();
    let plan = planner::followed(planner::plans(root), Settings::load(root).plan.as_deref(), &key);
    let own = [planner::Stage { name: OWN_STAGE.into(), plan: Value::Null }];
    let stages = plan.as_ref().map_or(&own[..], |p| &p.stages);
    let league = character.league.as_deref().unwrap_or(DEFAULT_LEAGUE);

    let mut pool = Pool::start(root, build, character.main_group)?;
    let catalog = pool.ask(json!({ "catalog": true }))?;
    let goals: Vec<StageGoals> = match &plan {
        Some(plan) => plan.stages.iter().map(|s| StageGoals::from_plan(&s.plan, &catalog)).collect(),
        None => vec![StageGoals::from_character(&character)],
    };
    let skill = &catalog["gems"][&main[0].name];
    let mods = mods_for(skill["kind"].as_str().unwrap_or_default(), skill["tags"].as_str().unwrap_or_default());
    let mut gear = equipped(&character);
    let mut inspected = pool.ask(json!({ "inspect": true }))?;
    for piece in &mut gear {
        piece.detail = inspected["items"][piece.slot.as_str()].take();
    }
    let lookup = look_up(&mut pool, &character, &goals, &gear, stages, &notes)?;
    let candidates: Vec<&str> = catalog["gems"]
        .as_object()
        .into_iter()
        .flatten()
        .filter(|(name, gem)| gem["support"] == true && !main.iter().any(|m| m.name == **name))
        .map(|(name, _)| name.as_str())
        .collect();
    let first = pool.run(&first_jobs(&character, main, stages, &gear, &candidates, &mods), progress)?;
    let base = first.need("base")?;

    for piece in &mut gear {
        measure_piece(piece, &first, base, &lookup, league)?;
    }
    let mut supports = working_supports(&candidates, &first, &catalog);
    let without = main[1..]
        .iter()
        .map(|g| Ok(json!({ "name": g.name, "dps": first.need(&format!("without|{}", g.name))?["CombinedDPS"] })))
        .collect::<Result<Vec<_>>>()?;
    let (mut stage_results, mut stage_attributes) = (Vec::new(), Vec::new());
    for (stage, goals) in stages.iter().zip(&goals) {
        let result = first.need(&format!("stage|{}", stage.name))?;
        stage_results.push(stage_json(&character, stage, goals, result, league));
        let needs = goals.needs(&lookup);
        let (max, driver) = highest(&needs);
        stage_attributes.push(json!({ "name": stage.name, "max": max, "driver": driver, "needs": needs }));
    }
    let groups = groups(&character, base, &first, &catalog);
    let gem_levels = gem_levels(main)
        .map(|l| Ok(json!({ "level": l, "dps": first.need(&format!("gem|{l}"))?["CombinedDPS"] })))
        .collect::<Result<Vec<_>>>()?;

    let subject = advice::Subject { character: &character, skill: &main[0].name, edges: &tree["edges"] };
    let patch = catalog["patch"].as_str().unwrap_or_default();
    let facts = advice::Facts {
        character: &character,
        main,
        league,
        followed: plan.is_some(),
        base,
        first: &first,
        catalog: &catalog,
        lookup: &lookup,
        notes: &notes,
        subject,
        patch,
        gear: &gear,
        supports: &supports,
        without: &without,
        gem_levels: &gem_levels,
        goals: &goals,
    };
    let advice = advice::build(&facts, &mut pool)?;
    drop(pool);
    supports.truncate(TOP_SUPPORTS);
    let art = art::resolve(&ui, &wanted_art(&character, &gear, &goals, &supports, &advice.swaps, &lookup));

    let data = json!({
        "version": DATA_VERSION,
        "char": {
            "class": character.class, "asc": if character.ascendancy == "None" { "" } else { &character.ascendancy }, "level": character.level, "league": league,
            "portrait": portrait(&tree, &character.ascendancy),
        },
        "build": build.file_stem().map(|n| n.to_string_lossy()),
        "tree": own_tree(&character, stages, &lookup),
        "modified": modified,
        "base": base,
        "main": character.main_group,
        "mainSaved": Character::load(build)?.main_group,
        "groups": groups,
        "gear": gear.iter().map(|piece| (piece.slot.clone(), json!(piece))).collect::<Map<_, _>>(),
        "mods": mods.iter().map(|m| Ok(json!({ "mod": m, "dps": first.need(&format!("mod|{m}"))?["CombinedDPS"] }))).collect::<Result<Vec<_>>>()?,
        "levels": level_rows(&character, &first)?,
        "gemLevels": gem_levels,
        "supports": supports,
        "without": without,
        "stages": stage_results,
        "plan": plan,
        "maxhit": max_hits(&character, base, &first)?,
        "art": art,
        "actions": advice.actions,
        "notes": advice.notes,
        "path": advice.path,
        "combined": advice.combined,
        "caveats": notes.caveats_for(&subject, patch),
        "swaps": advice.swaps,
        "attributes": {
            "current": pick(base, &ATTRIBUTES),
            "required": ATTRIBUTES.iter().map(|a| (a.to_string(), base[format!("Req{a}")].clone())).collect::<Map<_, _>>(),
            "sources": attribute_sources(&first, base, &gear)?,
            "needs": current_needs(&character, &gear, &lookup),
            "stages": stage_attributes,
            "mainGem": lookup["gems"][main[0].name.as_str()],
        },
    });
    write_atomic(&root.measurements(), data.to_string().as_bytes())?;
    // A medição já vale sem o histórico; a tela dele tenta de novo e mostra o erro.
    let _ = history::record(root, build, modified, base);
    Ok(number(base, "CombinedDPS"))
}

fn equipped(character: &Character) -> Vec<GearPiece> {
    let extra = character.gear.keys().map(String::as_str).filter(|s| !SLOTS.contains(s));
    let piece = |slot: &str| {
        let text = character.gear.get(slot)?;
        Some(GearPiece {
            slot: slot.into(),
            item: Item::parse(text),
            text: text.trim().into(),
            drop: None,
            detail: Value::Null,
            trade: String::new(),
        })
    };
    SLOTS.into_iter().chain(extra).filter_map(piece).collect()
}

/// Requirements of every gem and base in sight, plus the uniques that Path of Building does not have yet.
fn look_up(
    pool: &mut Pool,
    character: &Character,
    goals: &[StageGoals],
    gear: &[GearPiece],
    stages: &[planner::Stage],
    notes: &advice::Notes,
) -> Result<Value> {
    let new_uniques = notes.unique_bases.clone();
    let mut gems: BTreeSet<&str> = character.groups.iter().flat_map(|g| g.gems.iter().map(|x| x.name.as_str())).collect();
    let mut bases: BTreeSet<&str> = gear.iter().map(|piece| piece.item.base.as_str()).collect();
    bases.extend(new_uniques.values().filter_map(Value::as_str));
    let mut uniques = BTreeSet::new();
    for goals in goals {
        gems.extend(goals.skills.iter().map(|s| s.name.as_str()));
        for wanted in goals.slots.iter().filter_map(WantedItem::from_slot) {
            if wanted.unique {
                uniques.insert(wanted.name)
            } else {
                bases.insert(wanted.name)
            };
        }
    }
    let passives: BTreeSet<&str> = stages.iter().flat_map(|s| s.passives()).collect();
    let mut lookup = pool.ask(json!({ "lookup": { "gems": gems, "bases": bases, "uniques": uniques, "passives": passives } }))?;
    for (name, base) in new_uniques {
        if lookup["uniques"][&name].is_null() {
            lookup["uniques"][&name] = base;
        }
    }
    Ok(lookup)
}

fn measure_piece(piece: &mut GearPiece, first: &Results, base: &Value, lookup: &Value, league: &str) -> Result<()> {
    if SLOTS.contains(&piece.slot.as_str()) {
        let without = first.need(&format!("slot|{}", piece.slot))?;
        piece.drop = Some(DROP.iter().map(|k| (k.to_string(), json!(number(without, k) - number(base, k)))).collect());
    }
    let item = &piece.item;
    let mut query = json!({ "type": lookup["bases"][&item.base]["base"].as_str().unwrap_or(&item.base) });
    if item.is_unique() {
        query["name"] = json!(item.name);
    }
    piece.trade = search_link(league, &query);
    Ok(())
}

/// Supports that work on the main skill, from the highest DPS to the lowest.
fn working_supports(candidates: &[&str], first: &Results, catalog: &Value) -> Vec<Value> {
    let measured = |name: &&str| {
        let result = first.get(&format!("sup|{name}"))?;
        let works = result["supports"].as_array()?.iter().any(|s| s == *name);
        works.then(|| merged(json!({ "name": name, "dps": result["CombinedDPS"] }), &catalog["gems"][*name]))
    };
    let mut supports: Vec<Value> = candidates.iter().filter_map(measured).collect();
    supports.sort_by(|a, b| number(b, "dps").total_cmp(&number(a, "dps")).then_with(|| a["name"].as_str().cmp(&b["name"].as_str())));
    supports
}

fn stage_json(character: &Character, stage: &planner::Stage, goals: &StageGoals, result: &Value, league: &str) -> Value {
    let mut slots = goals.slots.clone();
    for slot in &mut slots {
        let unique = WantedItem::from_slot(slot).filter(|w| w.unique).map(|w| search_link(league, &json!({ "name": w.name })));
        if let Some(link) = unique {
            slot["trade"] = json!(link);
        }
    }
    let points = if stage.plan.is_null() { character.nodes.len() } else { stage.passives().len() };
    json!({
        "name": stage.name, "dps": result["CombinedDPS"], "life": result["Life"], "es": result["EnergyShield"],
        "points": points, "skills": goals.skills, "slots": slots, "runes": stage.plan["runes"],
    })
}

fn groups(character: &Character, base: &Value, first: &Results, catalog: &Value) -> Vec<Value> {
    let gem_json = |gem: &Gem| {
        let unknown = json!({ "name": gem.name, "level": gem.level, "quality": gem.quality, "color": "White", "tags": "", "support": false, "tier": 0 });
        merged(unknown, &catalog["gems"][gem.name.as_str()])
    };
    let group_json = |(i, group): (usize, &exileway_pob::Group)| {
        let dps = first.get(&format!("group|{}", i + 1)).map(|r| r["CombinedDPS"].clone());
        let off = first.get(&format!("off|{}", i + 1)).filter(|r| r["error"].is_null());
        let spirit = off.map(|r| number(r, "SpiritUnreserved") - number(base, "SpiritUnreserved"));
        let measure = first.get(&format!("group|{}", i + 1)).map(|r| r["measure"].clone());
        json!({
            "gems": group.gems.iter().map(gem_json).collect::<Vec<_>>(), "slot": group.slot, "dps": dps, "measure": measure, "spirit": spirit,
        })
    };
    character.groups.iter().enumerate().map(group_json).collect()
}

fn level_rows(character: &Character, first: &Results) -> Result<Vec<Value>> {
    let row = |level: u32| Ok(merged(json!({ "level": level }), &Value::Object(pick(first.need(&format!("lvl|{level}"))?, &LEVEL))));
    levels(character).map(row).collect()
}

fn max_hits(character: &Character, base: &Value, first: &Results) -> Result<Map<String, Value>> {
    let mut out = Map::new();
    out.insert(character.level.to_string(), Value::Object(pick(base, &MAX_HIT)));
    for level in [90, 100] {
        out.insert(level.to_string(), Value::Object(pick(first.need(&format!("lvl|{level}"))?, &MAX_HIT)));
    }
    Ok(out)
}

fn attribute_sources(first: &Results, base: &Value, gear: &[GearPiece]) -> Result<Vec<Value>> {
    let naked = Value::Object(pick(first.need("naked")?, &ATTRIBUTES));
    let mut out = vec![merged(json!({ "source": "tree_and_class" }), &naked)];
    for piece in gear {
        let without = first.need(&format!("slot|{}", piece.slot))?;
        let [strength, dexterity, intelligence] = ATTRIBUTES.map(|a| number(base, a) - number(without, a));
        if [strength, dexterity, intelligence].iter().any(|v| *v != 0.0) {
            out.push(json!({ "source": piece.item.name, "slot": piece.slot, "Str": strength, "Dex": dexterity, "Int": intelligence }));
        }
    }
    Ok(out)
}

fn current_needs(character: &Character, gear: &[GearPiece], lookup: &Value) -> Vec<Need> {
    let gems = character.groups.iter().flat_map(|g| &g.gems).filter_map(|g| Need::for_gem(lookup, &g.name, g.level.into()));
    let items = gear.iter().filter_map(|piece| Need::for_item(lookup, &piece.item.name, &piece.item.base, Some(&piece.slot)));
    gems.chain(items).collect()
}

fn wanted_art(
    character: &Character,
    gear: &[GearPiece],
    goals: &[StageGoals],
    supports: &[Value],
    swaps: &[Value],
    lookup: &Value,
) -> art::Wanted {
    let text = |v: &Value| v.as_str().map(str::to_string);
    let mut wanted = art::Wanted::default();
    wanted.gems.extend(supports.iter().filter_map(|s| text(&s["name"])));
    wanted.gems.extend(character.groups.iter().flat_map(|g| &g.gems).map(|g| g.name.clone()));
    wanted.gems.extend(swaps.iter().filter_map(|s| text(&s["to"])));
    for GearPiece { item, detail, .. } in gear {
        let page = if item.is_unique() { &item.name } else { lookup["bases"][&item.base]["base"].as_str().unwrap_or(&item.base) };
        wanted.items.insert((item.name.clone(), page.to_string()));
        let runes = detail["runes"].as_array().into_iter().flatten().filter_map(|r| text(&r["name"]));
        wanted.items.extend(runes.map(|name| (name.clone(), name)));
    }
    for goals in goals {
        wanted.gems.extend(goals.skills.iter().flat_map(|s| s.supports.iter().chain([&s.name])).cloned());
        let items = goals.slots.iter().filter_map(WantedItem::from_slot);
        wanted.items.extend(items.map(|w| (w.name.to_string(), w.name.to_string())));
    }
    wanted
}

fn own_tree(character: &Character, stages: &[planner::Stage], lookup: &Value) -> Value {
    let nodes = |stage: &planner::Stage| {
        let ids: Vec<&Value> = stage.passives().iter().filter_map(|p| lookup["passives"].get(*p)).collect();
        if stage.plan.is_null() {
            json!(character.nodes)
        } else {
            json!(ids)
        }
    };
    json!({ "mine": character.nodes, "plans": stages.iter().map(|s| (s.name.clone(), nodes(s))).collect::<Map<_, _>>() })
}

/// Art sheet of the class and where the ascendancy is in it.
fn portrait(tree: &Value, ascendancy: &str) -> Option<Value> {
    let image = tree["art"]["asc"][ascendancy]["image"].as_str()?;
    let class = image.trim_start_matches("class").split(':').next().unwrap_or_default().to_lowercase();
    let sheet = format!("background-{class}.webp");
    Some(json!({ "rect": tree["art"]["sprites"][sheet.as_str()][image], "sheet": sheet }))
}
