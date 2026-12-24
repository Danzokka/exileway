//! Needs vendor/ from scripts/vendor.sh; run with --ignored.
#![cfg(unix)]

use exileway_core::{Root, Tools};
use serde_json::{json, Value};
use std::path::Path;
use std::{env, fs};

const FOLDERS: [&str; 2] = ["vendor", "engine"];
const UI_FILES: [&str; 2] = ["tree.json", "notes.json"];

fn root(name: &str) -> Root {
    let repo = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..").canonicalize().unwrap();
    let root = env::temp_dir().join(format!("exileway-{name}-{}", std::process::id()));
    for dir in ["builds", "ui"] {
        fs::create_dir_all(root.join(dir)).unwrap();
    }
    fs::copy(repo.join("crates/exileway-core/tests/monk.xml"), root.join("builds/monk.xml")).unwrap();
    fs::write(root.join("settings.json"), r#"{ "build": "monk" }"#).unwrap();
    for file in UI_FILES {
        fs::copy(repo.join("ui").join(file), root.join("ui").join(file)).unwrap();
    }
    for dir in FOLDERS {
        std::os::unix::fs::symlink(repo.join(dir), root.join(dir)).unwrap();
    }
    Root::new(root)
}

#[test]
#[ignore = "needs vendor/"]
fn tools_answer_from_the_engine() {
    let root = root("tools");
    let mut tools = Tools::new(root.clone());

    let character = tools.call("character", &json!({})).unwrap();
    assert_eq!(character["class"], "Monk");
    let life = character["stats"]["Life"].as_f64().unwrap();

    let more = tools.call("simulate", &json!({ "mods": ["+100 to maximum Life"] })).unwrap();
    assert!(more["changes"]["Life"]["after"].as_f64().unwrap() >= life + 100.0);

    let mut fire_resist = |line: &str| {
        let belt = format!("Rarity: RARE\nTest\nMail Belt\nImplicits: 0\n{line}");
        let mods = json!(["-30% to Fire Resistance while on Low Life"]);
        let args = json!({ "mods": mods, "items": [{ "slot": "Belt", "text": belt }] });
        tools.call("simulate", &args).unwrap()["changes"]["FireResist"].clone()
    };
    assert_ne!(fire_resist("You count as on Low Life"), fire_resist("+1 to maximum Life"));

    let boots = |life: u32| format!("Rarity: RARE\nTest\nWrapped Sandals\nImplicits: 0\n+{life} to maximum Life");
    let rated = tools.call("rate_items", &json!({ "items": [boots(10), boots(90), "junk"] })).unwrap();
    assert_eq!(rated["items"][0]["index"], 1);
    assert_eq!(rated["items"][0]["slot"], "Boots");
    assert_eq!(rated["items"][2]["error"]["code"], "unknown_item");
    assert!(rated["dps"].is_number());
    let ring = "Rarity: RARE\nTest\nSapphire Ring\nImplicits: 0\n+1 to maximum Life";
    let rated = tools.call("rate_items", &json!({ "items": [ring] })).unwrap();
    assert_ne!(rated["items"][0]["slot"], "Ring 3");
    assert!(rated["items"][0]["now"]["Life"].as_f64().unwrap() > 0.0);

    let amulet = "Rarity: RARE\nTest\nGold Amulet\nItem Level: 82\nImplicits: 0\n+80 to maximum Life\n+76 to Accuracy Rating";
    let rated = tools.call("rate_items", &json!({ "items": [amulet], "detail": true })).unwrap();
    let life = &rated["items"][0]["detail"]["mods"][0];
    assert_eq!((life["affix"].as_str(), life["tier"].as_u64()), (Some("Prefix"), Some(4)));

    let found = tools.call("find_upgrades", &json!({ "slot": "Boots", "goal": "defence", "base": "Wrapped Sandals" })).unwrap();
    assert!(found["link"].as_str().unwrap().starts_with("https://www.pathofexile.com/trade2/search/poe2/"));
    assert!(found["best_mods"].as_array().unwrap().iter().any(|m| m["text"].as_str().unwrap().contains("maximum Life")));

    let link =
        tools.call("trade_link", &json!({ "category": "armour.boots", "stats": [{ "text": "movement speed", "min": 25 }] })).unwrap();
    assert!(link["filters"][0].as_str().unwrap().contains("Movement Speed"));

    let unique = tools.call("lookup", &json!({ "text": "coward's legacy", "kind": "unique" })).unwrap();
    assert_eq!(unique["found"][0]["name"], "Coward's Legacy");
    fs::remove_dir_all(&root).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn refusals_carry_a_code() {
    let root = root("refusals");
    let mut tools = Tools::new(root.clone());
    let unknown_slot = tools.call("find_upgrades", &json!({ "slot": "Tail" })).unwrap_err();
    assert_eq!((unknown_slot.code(), unknown_slot.params()), ("unknown_slot", json!({ "slot": "Tail" })));
    let bad_item = tools.call("simulate", &json!({ "items": [{ "slot": "Boots", "text": "junk" }] })).unwrap_err();
    assert_eq!((bad_item.code(), bad_item.params()), ("unknown_item", json!({ "slot": "Boots" })));
    assert_eq!(tools.call("dance", &json!({})).unwrap_err().code(), "unknown_tool");
    let after_refusals: Value = tools.call("character", &json!({})).unwrap();
    assert_eq!(after_refusals["class"], "Monk");
    fs::remove_dir_all(&root).unwrap();
}

fn witch(gems: &str) -> String {
    format!(
        r#"<PathOfBuilding2><Build level="90" targetVersion="0_1" className="Witch" ascendClassName="None" mainSocketGroup="1" viewMode="TREE"/><Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true" mainActiveSkill="1" set1="true" set2="true">{gems}</Skill></SkillSet></Skills><Items activeItemSet="1"/><Config/></PathOfBuilding2>"#
    )
}

#[test]
#[ignore = "needs vendor/"]
fn damage_is_found_outside_the_first_part_of_the_skill() {
    let root = root("parts");
    let build = env::temp_dir().join(format!("exileway-parts-{}/builds/monk.xml", std::process::id()));
    let dps = |gems: &str, args: Value| {
        fs::write(&build, witch(gems)).unwrap();
        let mut tools = Tools::new(root.clone());
        tools.call("simulate", &args).unwrap()["changes"]["CombinedDPS"].clone()
    };
    let up = json!({ "gem_level": 20 });

    let minion = dps(r#"<Gem enabled="true" quality="0" count="1" level="10" nameSpec="Skeletal Arsonist"/>"#, up.clone());
    assert!(minion["before"].as_f64().unwrap() > 0.0, "{minion}");
    assert!(minion["after"].as_f64() > minion["before"].as_f64(), "{minion}");

    let projectile = dps(r#"<Gem enabled="true" quality="0" count="1" level="10" nameSpec="Essence Drain"/>"#, up.clone());
    let over_time = r#"<Gem enabled="true" quality="0" count="1" level="10" nameSpec="Essence Drain"><StatSetIndex grantedEffect="EssenceDrainPlayer" index="2"/></Gem>"#;
    let over_time = dps(over_time, up);
    assert_ne!(projectile["after"], over_time["after"]);
    fs::remove_dir_all(&root).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn craft_route_counts_the_room_of_the_item() {
    let root = root("craft");
    let mut tools = Tools::new(root.clone());
    let mut route = |text: &str| tools.call("craft_route", &json!({ "text": text }));
    let plain = "Rarity: RARE\nTest\nWrapped Sandals\nItem Level: 80\nImplicits: 0\n+80 to maximum Life\n+34% to Fire Resistance";
    let rare = route(plain).unwrap();
    assert_eq!((&rare["count"], &rare["slot"]), (&json!({ "Prefix": 1, "Suffix": 1 }), &json!("Boots")));
    let actions = |advice: &Value| advice["route"].as_array().unwrap().iter().map(|s| s["action"].clone()).collect::<Vec<_>>();
    assert!(actions(&rare).contains(&json!("exalt")));

    let detailed = "Item Class: Boots\nRarity: Magic\nHale Wrapped Sandals\n--------\nItem Level: 80\n--------\n{ Prefix Modifier \"Hale\" (Tier: 9) — Life }\n+15(10-19) to maximum Life";
    let magic = route(detailed).unwrap();
    assert_eq!((&magic["exact"], &magic["count"]), (&json!(true), &json!({ "Prefix": 1, "Suffix": 0 })));
    assert_eq!(actions(&magic)[0], "augment");

    let unique = route("Rarity: UNIQUE\nCoward's Legacy\nMail Belt\nImplicits: 0\n+1 to maximum Life").unwrap_err();
    assert_eq!(unique.code(), "craft_unique");
    fs::remove_dir_all(&root).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn items_are_rated_against_the_real_character_after_a_scenario() {
    let root = root("stale");
    let mut tools = Tools::new(root.clone());
    let item = "Rarity: RARE\nTest\nWrapped Sandals\nItem Level: 80\nImplicits: 0\n+80 to maximum Life";
    let rate = json!({ "items": [item] });
    let before = tools.call("rate_items", &rate).unwrap();
    tools.call("simulate", &json!({ "mods": ["+500 to maximum Life", "50% increased Attack Speed"] })).unwrap();
    assert_eq!(tools.call("rate_items", &rate).unwrap(), before);
    fs::remove_dir_all(&root).unwrap();
}
