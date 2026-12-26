use crate::args::ScenarioArgs;
use crate::format::{number, percent, signed, whole};
use crate::library::build_path;
use anyhow::{bail, Context, Result};
use exileway_core::Root;
use exileway_pob::{Character, Engine, Rejection, Scenario};
use serde_json::{json, Value};
use std::fs;
use std::path::PathBuf;

const ROWS: [(&str, &str); 15] = [
    ("DPS", "CombinedDPS"),
    ("Life", "Life"),
    ("Energy shield", "EnergyShield"),
    ("Effective life", "TotalEHP"),
    ("Mana", "Mana"),
    ("Free Spirit", "SpiritUnreserved"),
    ("Fire", "FireResist"),
    ("Cold", "ColdResist"),
    ("Lightning", "LightningResist"),
    ("Chaos", "ChaosResist"),
    ("Strength", "Str"),
    ("Dexterity", "Dex"),
    ("Intelligence", "Int"),
    ("Required Dexterity", "ReqDex"),
    ("Required Intelligence", "ReqInt"),
];
const CHARACTER_LEVELS: [u32; 9] = [60, 65, 70, 75, 80, 85, 90, 95, 100];

struct Session {
    build: PathBuf,
    character: Character,
    engine: Engine,
}

impl Session {
    fn open(root: &Root, name: Option<&str>) -> Result<Self> {
        let build = build_path(root, name)?;
        let character = root.character(&build)?;
        eprintln!("loading Path of Building…");
        Ok(Session { engine: Engine::start(root.as_path())?, build, character })
    }

    fn calc(&mut self, jobs: &[Value]) -> Result<Vec<Value>> {
        let results = self.engine.ask(&self.build, json!({ "main": self.character.main_group, "jobs": jobs }))?;
        match results.iter().find_map(Rejection::from_result) {
            Some(rejection) => bail!("Path of Building refused the scenario: {rejection}"),
            None => Ok(results),
        }
    }
}

pub(crate) fn summary(root: &Root, build: Option<&str>, as_json: bool) -> Result<()> {
    let mut session = Session::open(root, build)?;
    let base = session.calc(&[json!({ "name": "base" })])?.remove(0);
    if as_json {
        println!("{base}");
        return Ok(());
    }
    let character = &session.character;
    let skill = character.main_gems().map_or("no main skill", |gems| &gems[0].name);
    println!("{} · {} level {} · {skill}", character.class, character.ascendancy, character.level);
    for (label, key) in ROWS {
        println!("{label:<22}{:>10}", whole(number(&base, key)));
    }
    Ok(())
}

/// Item file, without the notes that the player may keep above the item.
fn read_item(file: &str) -> Result<String> {
    let text = fs::read_to_string(file).with_context(|| format!("reading {file}"))?;
    let is_item = |line: &str| line.starts_with("Item Class:") || line.starts_with("Rarity:");
    let start = text.lines().position(is_item).unwrap_or(0);
    Ok(text.lines().skip(start).collect::<Vec<_>>().join("\n"))
}

pub(crate) fn compare(root: &Root, build: Option<&str>, args: ScenarioArgs, as_json: bool) -> Result<()> {
    let items = args.items.into_iter().map(|(slot, file)| Ok((slot, read_item(&file)?))).collect::<Result<_>>()?;
    let scenario = Scenario { mods: args.mods, items, gem_level: args.gem_level, level: args.level, swap: args.swap };
    let mut session = Session::open(root, build)?;
    let job = scenario.to_job("scenario", &session.character)?;
    let results = session.calc(&[json!({ "name": "base" }), job])?;
    let [base, changed] = &results[..] else { bail!("the engine did not return both results") };
    if as_json {
        println!("{}", json!({ "base": base, "scenario": changed }));
        return Ok(());
    }
    println!("{:<22}{:>10}{:>10}   difference", "stat", "now", "scenario");
    for (label, key) in ROWS {
        let (before, after) = (number(base, key), number(changed, key));
        println!("{label:<22}{:>10}{:>10}   {}{}", whole(before), whole(after), signed(after - before), percent(after, before));
    }
    if ["Str", "Dex", "Int"].iter().any(|a| number(changed, a) < number(changed, &format!("Req{a}"))) {
        println!("\nwarning: the scenario requires more attributes than you have");
    }
    Ok(())
}

pub(crate) fn items(root: &Root, build: Option<&str>, as_json: bool) -> Result<()> {
    let mut session = Session::open(root, build)?;
    let gear = session.character.gear.clone();
    let mut jobs = vec![json!({ "name": "base" })];
    jobs.extend(gear.keys().map(|slot| json!({ "name": slot, "items": { slot.as_str(): "" } })));
    let results = session.calc(&jobs)?;
    let (base, without) = results.split_first().context("the engine returned nothing")?;
    let mut rows: Vec<Value> = gear
        .iter()
        .zip(without)
        .map(|((slot, text), result)| {
            let lost = |key: &str| number(result, key) - number(base, key);
            let name = text.lines().nth(1).unwrap_or_default();
            json!({ "slot": slot, "item": name, "dps": lost("CombinedDPS"), "life": lost("Life"), "ehp": lost("TotalEHP") })
        })
        .collect();
    let worth = |row: &Value| number(row, "dps") / 1000.0 + number(row, "ehp") / 2000.0;
    rows.sort_by(|a, b| worth(a).total_cmp(&worth(b)));
    if as_json {
        println!("{}", json!(rows));
        return Ok(());
    }
    println!("what you lose without the piece\n{:<14}{:<44}{:>9}{:>9}{:>9}", "slot", "item", "DPS", "life", "EHP");
    for row in &rows {
        let cell = |key: &str| signed(number(row, key));
        let (slot, item) = (row["slot"].as_str().unwrap_or_default(), row["item"].as_str().unwrap_or_default());
        println!("{slot:<14}{item:<44}{:>9}{:>9}{:>9}", cell("dps"), cell("life"), cell("ehp"));
    }
    Ok(())
}

pub(crate) fn gems(root: &Root, build: Option<&str>) -> Result<()> {
    let mut session = Session::open(root, build)?;
    let jobs: Vec<Value> = (1..=session.character.groups.len()).map(|i| json!({ "name": i.to_string(), "group": i })).collect();
    let results = session.calc(&jobs)?;
    for (i, (group, result)) in session.character.groups.iter().zip(&results).enumerate() {
        let Some((skill, supports)) = group.gems.split_first() else { continue };
        let mark = if i + 1 == session.character.main_group { "▶" } else { " " };
        let dps = number(result, "CombinedDPS");
        let dps = if dps > 1.0 { whole(dps) } else { "—".into() };
        let supports: Vec<&str> = supports.iter().map(|s| s.name.as_str()).collect();
        println!("{mark} {:<24} lv {:<3}{dps:>9}  {}", skill.name, skill.level, supports.join(", "));
    }
    Ok(())
}

pub(crate) fn levels(root: &Root, build: Option<&str>) -> Result<()> {
    let mut session = Session::open(root, build)?;
    let main = session.character.main_gems()?[0].name.clone();
    let mut jobs: Vec<Value> = CHARACTER_LEVELS.iter().map(|l| json!({ "name": l.to_string(), "level": l })).collect();
    for level in 12..=21 {
        let scenario = Scenario { gem_level: Some(level), ..Scenario::default() };
        jobs.push(scenario.to_job(&level.to_string(), &session.character)?);
    }
    let results = session.calc(&jobs)?;
    let (by_level, by_gem) = results.split_at(CHARACTER_LEVELS.len().min(results.len()));
    let name = |r: &Value| r["name"].as_str().unwrap_or_default().to_string();
    println!("{:<8}{:>9}{:>9}{:>9}", "level", "life", "mana", "EHP");
    for r in by_level {
        println!("{:<8}{:>9}{:>9}{:>9}", name(r), whole(number(r, "Life")), whole(number(r, "Mana")), whole(number(r, "TotalEHP")));
    }
    println!("\n{:<8}{:>9}  {main}", "gem", "DPS");
    for r in by_gem {
        println!("{:<8}{:>9}", name(r), whole(number(r, "CombinedDPS")));
    }
    Ok(())
}
