//! Needs vendor/ from scripts/vendor.sh; run with --ignored.
#![cfg(unix)]

use exileway_core::game_log::Death;
use exileway_core::library::{self, Source};
use exileway_core::{deaths, history, planner, public_build, respec, sequence, Root, Tools};
use serde_json::{json, Value};
use std::collections::BTreeMap;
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
    let rated =
        tools.call("rate_items", &json!({ "items": [boots(10), boots(90), "junk", "Raridade: Raro\nTeste\n--------\nBotas"] })).unwrap();
    assert_eq!(rated["items"][0]["index"], 1);
    assert_eq!(rated["items"][0]["slot"], "Boots");
    assert_eq!(rated["items"][2]["error"]["code"], "unknown_item");
    assert_eq!(rated["items"][3]["error"]["code"], "not_in_english");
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
fn best_piece_goes_from_the_ceiling_down() {
    let root = root("ladder");
    let mut tools = Tools::new(root.clone());
    let args = json!({ "slot": "Gloves", "base": "Stocky Mitts", "goal": "defence", "max_price": 5 });
    let answer = tools.call("best_piece", &args).unwrap();
    let steps = answer["steps"].as_array().unwrap();
    let gains: Vec<f64> = steps.iter().map(|s| s["ehp_percent"].as_f64().unwrap()).collect();
    assert!(gains.len() > 2 && gains.is_sorted_by(|a, b| a >= b) && gains.iter().all(|g| *g > 0.0), "{gains:?}");
    assert_eq!(steps[0]["ehp_lost_to_ceiling_percent"], 0.0);
    // O texto de um degrau é um item, que as outras ferramentas medem do mesmo jeito.
    let item = json!([{ "slot": "Gloves", "text": steps[0]["text"] }]);
    let again = tools.call("simulate", &json!({ "items": item })).unwrap();
    assert_eq!(again["changes"]["TotalEHP"]["percent"].as_f64().unwrap(), gains[0]);
    fs::remove_dir_all(&root).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn a_set_is_measured_whole_and_fits_the_budget() {
    let root = root("set");
    let mut tools = Tools::new(root.clone());
    let ring = |life: u32| format!("Rarity: RARE\nTest {life}\nGold Ring\nImplicits: 0\n+{life} to maximum Life");
    let boots = "Rarity: RARE\nTest\nWrapped Sandals\nImplicits: 0\n+90 to maximum Life";
    let both = json!({ "items": [{ "text": ring(80) }, { "text": ring(40) }] });
    let answer = tools.call("measure_set", &both).unwrap();
    // Com as duas mãos vazias dá empate, então a ordem dos anéis é livre.
    let mut slots: Vec<&str> = answer["pieces"].as_array().unwrap().iter().filter_map(|p| p["slot"].as_str()).collect();
    slots.sort_unstable();
    assert_eq!(slots, ["Ring 1", "Ring 2"]);
    let items =
        json!([{ "text": ring(80), "price": 5 }, { "text": ring(40), "price": 50 }, { "text": boots, "price": 4 }, { "text": ring(99) }]);
    let answer = tools.call("measure_set", &json!({ "items": items, "budget": 10, "goal": "defence" })).unwrap();
    assert_eq!((answer["price"].as_f64(), &answer["without_price"]), (Some(9.0), &json!([3])));
    assert!(answer["changes"]["TotalEHP"]["percent"].as_f64().unwrap() > 0.0);
    let twice = json!({ "items": [{ "text": boots }, { "text": boots }] });
    assert_eq!(tools.call("measure_set", &twice).unwrap_err().code(), "set_does_not_fit");
    assert_eq!(tools.call("find_upgrades", &json!({ "slot": "Jewel" })).unwrap_err().code(), "no_jewel_socket");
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
    let actions = |advice: &Value| advice["routes"][0]["steps"].as_array().unwrap().iter().map(|s| s["action"].clone()).collect::<Vec<_>>();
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
fn a_craft_step_says_what_changed_on_the_character() {
    let root = root("sequence");
    let mut tools = Tools::new(root.clone());
    let mut read = |text: &str| {
        let advice = tools.call("craft_route", &json!({ "text": text })).unwrap();
        let rate = |texts: [&str; 2], slot: &str| tools.call("rate_items", &json!({ "items": texts, "slot": slot })).ok();
        json!(sequence::open(&root, Some((text, &advice)), None, rate).unwrap())["track"].clone()
    };
    let life = "Item Class: Boots\nRarity: Rare\nTest Track\nWrapped Sandals\n--------\nRequires: Level 48, 89 (unmet) Int\n--------\nSockets: S\n--------\nItem Level: 80\n--------\n{ Prefix Modifier \"Hale\" (Tier: 9) — Life }\n+15(10-19) to maximum Life";
    let speed = "\n{ Prefix Modifier \"Hellion's\" (Tier: 1) — Speed }\n35% increased Movement Speed";
    let fire = "\n{ Suffix Modifier \"of the Volcano\" (Tier: 3) — Elemental, Fire, Resistance }\n+33(31-35)% to Fire Resistance";
    assert_eq!(read(&format!("{life}{speed}"))["start"]["sockets"], 1);
    let track = read(&format!("{life}{fire}").replace("Level 48", "Level 60"));
    let (step, diff) = (&track["steps"][0], &track["diffs"][0]);
    assert_eq!((&diff["gone"], &diff["came"]), (&json!(["35% increased Movement Speed"]), &json!(["+33% to Fire Resistance"])));
    assert_eq!(diff["changed"], json!([]), "os cabeçalhos e as faixas não contam como linha");
    assert!(step["effect"]["ehp"].as_f64().unwrap() > 0.0, "{}", step["effect"]);
    assert_eq!(step["effect"]["level"], json!([48, 60]));
    assert!(step["options"].as_array().unwrap().iter().any(|c| c["name"] == "Chaos Orb"), "{}", step["options"]);
    let essences = &step["after"]["mods"][1]["essences"];
    assert_eq!(essences, &json!([{ "name": "Greater Essence of Insulation", "swaps": false }]), "só a do tier do mod");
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

    // Um mod que o motor não entende é dito, e não some do ganho em silêncio.
    let odd = format!("{item}\n12% increased Bananas on Kill");
    let rated = tools.call("rate_items", &json!({ "items": [odd] })).unwrap();
    assert!(before["items"][0]["skipped"].is_null());
    assert_eq!(rated["items"][0]["skipped"], json!(["12% increased Bananas on Kill"]));
    fs::remove_dir_all(&root).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn a_reference_of_path_of_building_uses_the_names_of_the_engine() {
    let root = root("reference");
    let xml = fs::read_to_string(root.as_path().join("builds/monk.xml")).unwrap().replace("nodes=\"\"", "nodes=\"4,30\"");
    let saved = library::save(&root, &Source { text: xml, ..Source::default() }, None).unwrap();
    let plan = planner::plans(&root).into_iter().find(|p| p.id == saved[0].id).unwrap();
    assert_eq!(plan.stages[0].passives().len(), 2);
    assert_eq!(plan.stages[0].plan["skills"][0]["id"], "SkillGemIceStrike");
    fs::write(root.as_path().join("settings.json"), json!({ "build": "monk", "plan": saved[0].id }).to_string()).unwrap();
    let mut tools = Tools::new(root.clone());
    assert_eq!(tools.call("followed_build", &json!({})).unwrap()["stages"], json!(["Build"]));
    let tree = tools.calc(&[json!({ "name": "stage", "passives": plan.stages[0].passives() })]).unwrap();
    assert!(tree[0]["error"].is_null() && tree[0]["Life"].is_number());
    fs::remove_dir_all(root.as_path()).unwrap();
}

/// Skill principal do build de cada classe e o que o número dela conta.
const CLASSES: [(&str, &str, &str); 10] = [
    ("druid", "Furious Slam", "hit"),
    ("duelist", "Cyclone", "hit"),
    ("huntress", "Lightning Spear", "hit"),
    ("mercenary", "Siege Ballista", "totem"),
    ("monk", "Ice Strike", "hit"),
    ("ranger", "Lightning Arrow", "hit"),
    ("shadow", "Whirling Blades", "hit"),
    ("sorceress", "Incinerate", "dot"),
    ("warrior", "Sunder", "use"),
    ("witch", "Skeletal Arsonist", "minion"),
];

#[test]
#[ignore = "needs vendor/"]
fn every_class_has_damage_and_says_which_one() {
    let root = root("classes");
    let classes = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/classes");
    let mut tools = Tools::new(root.clone());
    for (class, skill, measure) in CLASSES {
        fs::copy(classes.join(format!("{class}.xml")), root.as_path().join(format!("builds/{class}.xml"))).unwrap();
        fs::write(root.as_path().join("settings.json"), json!({ "build": class }).to_string()).unwrap();
        let base = tools.calc(&[json!({ "name": "base" })]).unwrap().remove(0);
        assert_eq!((base["skill"].as_str(), base["measure"].as_str()), (Some(skill), Some(measure)), "{class}");
        assert!(base["CombinedDPS"].as_f64().unwrap() > 1.0, "{class}: {}", base["CombinedDPS"]);
    }
    fs::remove_dir_all(root.as_path()).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn versions_of_an_old_engine_are_measured_again_or_marked() {
    let root = root("history");
    let mut tools = Tools::new(root.clone());
    let build = root.as_path().join("builds/monk.xml");
    let xml = fs::read_to_string(&build).unwrap();
    history::list(&root).unwrap();
    std::thread::sleep(std::time::Duration::from_millis(20));
    fs::write(&build, xml.replace("level=\"60\"", "level=\"70\"")).unwrap();
    let ats: Vec<u64> = history::list(&root).unwrap().iter().map(|v| v["at"].as_u64().unwrap()).collect();
    assert_eq!(ats.len(), 2);

    let compared = history::compare(&mut tools, ats[0], ats[1]).unwrap();
    assert_eq!((&compared["from"]["comparable"], &compared["to"]["comparable"]), (&json!(true), &json!(true)));
    let life = |side: &str| compared[side]["stats"]["Life"].as_f64().unwrap();
    assert!(life("to") > life("from"));
    assert_eq!(history::list(&root).unwrap()[0]["stats"]["Life"], compared["from"]["stats"]["Life"]);

    let opened = history::open(&mut tools, ats[1]).unwrap();
    assert_eq!((&opened["main"], &opened["version"]["level"]), (&json!("Ice Strike"), &json!(70)));
    assert!(opened["now"]["FireMaximumHitTaken"].is_number());

    // Sem poder medir de novo, os números do motor antigo continuam lá, com a marca.
    let folder = fs::read_dir(root.as_path().join("history")).unwrap().next().unwrap().unwrap().path();
    let index = folder.join("versions.json");
    let mut log: Value = serde_json::from_str(&fs::read_to_string(&index).unwrap()).unwrap();
    log["versions"][0]["engine"] = json!("old");
    log["versions"][0]["stats"]["Life"] = json!(1.0);
    fs::write(&index, log.to_string()).unwrap();
    let again = history::compare(&mut tools, ats[0], ats[1]).unwrap();
    assert_eq!(again["from"], compared["from"]);
    fs::write(&index, log.to_string()).unwrap();
    fs::remove_file(root.as_path().join("vendor")).unwrap();
    let marked = history::compare(&mut Tools::new(root.clone()), ats[0], ats[1]).unwrap();
    assert_eq!((&marked["from"]["comparable"], &marked["from"]["stats"]["Life"]), (&json!(false), &json!(1.0)));

    // O motor devolveria os números do build anterior para um arquivo cortado.
    fs::write(folder.join(format!("{}.xml", ats[0])), &xml[..xml.len() / 2]).unwrap();
    assert_eq!(history::open(&mut tools, ats[0]).unwrap_err().code(), "build_unfinished");
    fs::remove_dir_all(&root).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn an_item_is_rated_on_another_character_without_switching() {
    let root = root("other");
    let monk = fs::read_to_string(root.as_path().join("builds/monk.xml")).unwrap();
    fs::write(root.as_path().join("builds/other.xml"), monk.replace("Build level=\"60\"", "Build level=\"30\"")).unwrap();
    let mut tools = Tools::new(root.clone());
    let boots = "Rarity: RARE\nTest\nWrapped Sandals\nImplicits: 0\n+90 to maximum Life";

    let active = tools.call("rate_items", &json!({ "items": [boots] })).unwrap();
    let other = tools.rate_for("other", boots).unwrap();
    assert_ne!(other["items"][0]["now"]["Life"], active["items"][0]["now"]["Life"]);
    assert_eq!(other["items"][0]["slot"], "Boots");
    assert_eq!(root.active_build().unwrap().file_stem().unwrap(), "monk");
    assert_eq!(tools.call("rate_items", &json!({ "items": [boots] })).unwrap(), active);
    assert_eq!(tools.rate_for("nobody", boots).unwrap_err().code(), "build_not_found");
    fs::remove_dir_all(root.as_path()).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn the_example_character_has_a_number_and_something_to_improve() {
    let example = root("example").open_example("Example").unwrap();
    let base = Tools::new(example.clone()).calc(&[json!({ "name": "base" })]).unwrap().remove(0);
    // Sem dano ou com tudo no limite, o guia da primeira abertura não teria o que mostrar.
    assert_eq!((base["skill"].as_str(), base["measure"].as_str()), (Some("Ice Strike"), Some("hit")));
    assert!(base["CombinedDPS"].as_f64().unwrap() > 1.0);
    assert!((0.0..75.0).contains(&base["FireResist"].as_f64().unwrap()), "{}", base["FireResist"]);
    assert!(!example.as_path().join("history").exists());
    fs::remove_dir_all(example.as_path()).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn the_player_picks_the_main_skill_without_touching_the_build() {
    let root = root("main");
    let build = root.as_path().join("builds/monk.xml");
    let gem = |name: &str| format!(r#"<Gem enabled="true" quality="0" count="1" level="15" nameSpec="{name}"/>"#);
    let group = format!(r#"</Skill><Skill enabled="true" mainActiveSkill="1" set1="true" set2="true">{}"#, gem("Fireball"));
    let xml = witch(&format!("{}{group}", gem("Sniper's Mark")));
    fs::write(&build, &xml).unwrap();
    let mut tools = Tools::new(root.clone());
    let mut base = || tools.calc(&[json!({ "name": "base" })]).unwrap().remove(0);

    let saved = base();
    assert_eq!((saved["measure"].as_str(), saved["CombinedDPS"].as_f64()), (Some("none"), Some(0.0)));

    let chosen = json!({ "build": "monk", "mainSkills": { "monk": { "group": 2, "gem": "Fireball" } } });
    fs::write(root.as_path().join("settings.json"), chosen.to_string()).unwrap();
    let picked = base();
    assert_eq!((picked["skill"].as_str(), picked["measure"].as_str()), (Some("Fireball"), Some("hit")));
    assert!(picked["CombinedDPS"].as_f64().unwrap() > 1.0);
    assert_eq!(fs::read_to_string(&build).unwrap(), xml);

    // O histórico usa a skill escolhida, e a escolha nova pede outra medição.
    let at = history::list(&root).unwrap()[0]["at"].as_u64().unwrap();
    let old = history::open(&mut tools, at).unwrap();
    assert_eq!((&old["main"], &old["now"]["CombinedDPS"]), (&json!("Fireball"), &picked["CombinedDPS"]));
    assert_eq!(history::list(&root).unwrap()[0]["comparable"], true);
    fs::write(root.as_path().join("settings.json"), json!({ "build": "monk" }).to_string()).unwrap();
    assert_eq!(history::list(&root).unwrap()[0]["comparable"], false);
    fs::remove_dir_all(root.as_path()).unwrap();
}

/// Ferramentas com o build fictício de uma classe como personagem em uso.
fn class_tools(name: &str, class: &str, edit: impl Fn(String) -> String) -> (Root, Tools) {
    let root = root(name);
    let file = Path::new(env!("CARGO_MANIFEST_DIR")).join(format!("tests/classes/{class}.xml"));
    fs::write(root.as_path().join(format!("builds/{class}.xml")), edit(fs::read_to_string(file).unwrap())).unwrap();
    fs::write(root.as_path().join("settings.json"), json!({ "build": class }).to_string()).unwrap();
    (root.clone(), Tools::new(root))
}

fn close(found: &Value, by_hand: f64, what: &str) {
    let found = found.as_f64().unwrap();
    assert!((found / by_hand - 1.0).abs() < 0.003, "{what}: motor {found}, na mão {by_hand}");
}

#[test]
#[ignore = "needs vendor/"]
fn three_skills_match_the_arithmetic_done_by_hand() {
    // Alvo: pináculo de nível 82, com 50% de resistência e 8063 de armadura. As contas estão no design da change fight-damage-model.
    const ARMOUR: f64 = 8063.0;
    let fight = |class: &str| {
        let (root, mut tools) = class_tools(&format!("hand-{class}"), class, |xml| xml);
        let fight = tools.call("fight_damage", &json!({ "seconds": 1 })).unwrap();
        fs::remove_dir_all(root.as_path()).unwrap();
        fight
    };

    // Golpe, Ice Strike: 57 a 112 da arma, 154% de dano, 36% aumentado, 80% vira frio, 20% a mais em elementos, 5% extra de raio.
    let hit = (57.0 + 112.0) / 2.0 * 1.54 * 1.36;
    let (physical, cold, lightning) = (hit * 0.2 * 0.25, hit * 0.8 * 1.2 * 0.5, hit * 0.05 * 1.2 * 0.5);
    let speed = 1.4 * 1.31 * 1.4;
    let ice_strike = (physical + cold + lightning) * (1.0 + 0.10 * 0.94 * 1.6) * 0.94 * speed;
    let monk = fight("monk");
    close(&monk["standard"], ice_strike, "Ice Strike");
    close(&monk["simulation"]["average"], ice_strike, "Ice Strike na simulação");

    // Dano por tempo, Incinerate: 175,23 por segundo, 26% aumentado, 30% a mais, mais o Ignite que as chances mantêm.
    let burn = 175.2333 * 1.26 * 1.3 * 0.5;
    let (normal, crit) = (0.94 * 2.7615, 0.06 * 2.8330);
    let chance = normal + crit;
    let ignite = (normal * 212.5 + crit * 425.0) / chance * 0.2 * 1.95 * 0.5 * (chance / 100.0 * 4.56 * 4.0);
    let sorceress = fight("sorceress");
    close(&sorceress["standard"], burn + ignite, "Incinerate");
    close(&sorceress["simulation"]["average"], burn + ignite, "Incinerate na simulação");

    // Por uso, Sunder: o motor dá o dano de um uso, e a simulação multiplica pelos usos por segundo.
    let hit = (111.0 + 195.0 * 1.3) / 2.0 * 4.89 * 1.25 * 2.06;
    let after_armour = |hit: f64| hit * (1.0 - ARMOUR / (ARMOUR + 10.0 * hit));
    let crit = 0.05 * 0.92;
    let sunder = (after_armour(hit) * (1.0 - crit) + after_armour(hit * 2.0) * crit) * 0.92;
    let warrior = fight("warrior");
    assert_eq!(warrior["measure"], "use");
    close(&warrior["standard"], sunder, "Sunder");
    close(&warrior["simulation"]["average"], sunder / (1.0 / 1.2 + 0.7), "Sunder na simulação");
}

#[test]
#[ignore = "needs vendor/"]
fn a_fight_measures_each_state_once_and_leaves_the_build_alone() {
    let flask = r#"<Item id="90">
Rarity: NORMAL
Ultimate Mana Flask
Item Level: 80
Implicits: 0
</Item>
<ItemSet id="1">
<Slot name="Flask 2" itemId="90"/>"#;
    let (root, mut tools) = class_tools("fight", "ranger", |xml| xml.replacen("<ItemSet id=\"1\">", flask, 1));
    let base = tools.calc(&[json!({ "name": "base" })]).unwrap();
    let mark = "skill:2:1";
    let fight = |tools: &mut Tools, more: Value| {
        let mut args = json!({ "seconds": 20, "explain": true });
        args.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        tools.call("fight_damage", &args).unwrap()["simulation"].clone()
    };
    let of = |fight: &Value, id: &str| fight["assumptions"].as_array().unwrap().iter().find(|a| a["id"] == id).cloned().unwrap();
    let average = |v: &Value| v["average"].as_f64().unwrap();

    // O motor sabe que a marca dura 8 s e volta em 6 s: renovada, ela nunca cai.
    let steady = fight(&mut tools, json!({}));
    let known = of(&steady, mark);
    assert_eq!((&known["label"], &known["known"]["duration"], &known["by_player"]), (&json!("Sniper's Mark"), &json!(8.0), &json!(false)));
    assert_eq!(steady["states_measured"].as_u64(), Some(6));
    let without = average(&known["alternatives"][0]);
    assert!(without < average(&steady), "{known}");

    // Quatro segundos a cada dez, com início, meio e fim: a média fica entre nunca e sempre.
    let four = fight(&mut tools, json!({ "timing": { mark: { "up": 4, "every": 10 } } }));
    let ends: Vec<f64> = four["segments"].as_array().unwrap().iter().map(|s| s["to"].as_f64().unwrap()).collect();
    assert!(ends.contains(&4.0) && ends.contains(&10.0), "{ends:?}");
    assert!(without < average(&four) && average(&four) < average(&steady));
    assert_eq!(four["phases"].as_array().unwrap().len(), 3);

    // O frasco de mana entra com as cargas dele, e sem ele a mana acaba antes.
    let flask = of(&steady, "slot:Flask 2");
    assert_eq!((&flask["kind"], &flask["known"]["uses"]), (&json!("mana_flask"), &json!(7)));
    let long = fight(&mut tools, json!({ "seconds": 200 }));
    let dry = fight(&mut tools, json!({ "seconds": 200, "timing": { "slot:Flask 2": { "up": 0 } } }));
    assert!(dry["mana_out"].as_f64().unwrap() < long["mana_out"].as_f64().unwrap());
    assert!(average(&dry) < average(&long));

    // Quem levou o dobro do tempo vê a diferença e o que a aproxima do jogo.
    let life = steady["damage"].as_f64().unwrap();
    let compared = fight(&mut tools, json!({ "life": life, "took": 40 }))["compared"].clone();
    assert!((compared["difference"].as_f64().unwrap() - 20.0).abs() < 0.01, "{compared}");
    assert!((compared["uptime_needed"].as_f64().unwrap() - 50.0).abs() < 5.0, "{compared}");
    assert!(compared["explained_by"].as_array().unwrap().iter().any(|e| e["id"] == mark), "{compared}");

    assert_eq!(tools.calc(&[json!({ "name": "base" })]).unwrap(), base);
    // A resposta guardada é a mesma, e não acorda o motor.
    let start = std::time::Instant::now();
    assert_eq!(fight(&mut tools, json!({})), steady);
    assert!(start.elapsed().as_millis() < 200, "{:?}", start.elapsed());
    fs::remove_dir_all(root.as_path()).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn a_change_goes_to_the_tree_in_use_and_not_to_the_first_one() {
    let two_trees = |xml: String| {
        let other = r#"<Tree activeSpec="2"><Spec title="Old" treeVersion="1_0" classId="10" ascendClassId="2" nodes="10364"/>"#;
        xml.replacen("<Tree activeSpec=\"1\">", other, 1)
    };
    let jobs = [json!({ "name": "base" }), json!({ "name": "empty", "passives": [] }), json!({ "name": "more", "nodes": [4] })];
    let ((one, mut alone), (two, mut second)) = (class_tools("tree-one", "monk", |xml| xml), class_tools("tree-two", "monk", two_trees));
    let expected = alone.calc(&jobs).unwrap();
    assert_eq!(second.calc(&jobs).unwrap(), expected);
    assert_ne!(expected[0]["CombinedDPS"], expected[1]["CombinedDPS"]);
    for root in [one, two] {
        fs::remove_dir_all(root.as_path()).unwrap();
    }
}

/// Duas árvores inventadas do monk, com pontos nos dois conjuntos de armas; ir de uma à outra exige tirar e repor pontos.
const FROM_TREE: &str = r#"nodes="10364,55342,42857,52980,7576,20024,17248,44343,44223,18970,55276,53960,13411,49220,4157,34136,58182,17366,33866,30555,11938,7344,36778,14725,24239,29361,5702,29479,48198,21336,24647,53149,26931,4203,50469"><WeaponSet1 nodes="55342,17248,55276,53960,13411,34136,33866,30555,14725,24239,5702,29479,48198,21336,24647,53149,26931,4203,50469"/><WeaponSet2 nodes="7576,18970,4157,17366,11938,7344,36778,29361"/></Spec>"#;
const TO_TREE: &str = r#"nodes="52980,44343,18970,10364,11938,39964,55276,42857,13411,17366,48198,65437,55342,29361,34136,24239,15975,29479,5702,55846,17248,62984,24825,50469,63064,40213,24647,26931,7576,21336,40068,30634,20024,32683,49220,44223,53960"><WeaponSet1 nodes="52980,44343,18970,11938,39964,55276,42857,13411,17366,48198,65437,55342,29361,34136,24239,15975,29479,5702,55846,17248,62984,24825,50469,63064,40213,24647,26931,7576,21336,40068,30634,20024,32683,49220,44223,53960"/><WeaponSet2 nodes=""/></Spec>"#;

#[test]
#[ignore = "needs vendor/"]
fn a_respec_keeps_the_tree_connected_at_every_stage() {
    let with_tree = |xml: &str, tree: &str| {
        let (head, rest) = xml.split_once("nodes=\"").unwrap();
        format!("{head}{tree}{}", rest.split_once("/>").unwrap().1)
    };
    let (root, mut tools) = class_tools("respec", "monk", |xml| with_tree(&xml, FROM_TREE));
    let monk = fs::read_to_string(root.as_path().join("builds/monk.xml")).unwrap();
    let keep = |text: String| library::save(&root, &Source { text, ..Source::default() }, None).unwrap().remove(0).id;
    let warrior = fs::read_to_string(Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/classes/warrior.xml")).unwrap();
    let (same, target, warrior) = (keep(monk.clone()), keep(with_tree(&monk.replace(FROM_TREE, "nodes=\"\"/>"), TO_TREE)), keep(warrior));

    let nothing = respec::plan(&mut tools, &same, None).unwrap();
    assert_eq!((&nothing["steps"], &nothing["points"]["gone"]), (&json!([]), &json!(0)));
    assert_eq!(respec::plan(&mut tools, &same, Some("Nowhere")).unwrap_err().code(), "unknown_stage");
    let refused = respec::plan(&mut tools, &warrior, None).unwrap();
    assert_eq!((&refused["class"], &refused["steps"]), (&json!("Warrior"), &json!([])));

    let plan = respec::plan(&mut tools, &target, None).unwrap();
    let steps = plan["steps"].as_array().unwrap();
    assert!(plan["points"]["twice"].as_u64().unwrap() > 0 && plan["points"]["unreachable"] == json!([]), "{plan}");
    // Quantos pontos de cada tipo a pessoa tem livres depois de cada movimento.
    let (mut free, mut now) = (BTreeMap::new(), pools_of(FROM_TREE));
    for step in steps {
        let pool = step["pool"].as_str().unwrap();
        for moved in step["remove"].as_array().unwrap() {
            assert_eq!(moved["pool"], pool);
            assert_eq!(now.remove(&moved["id"].as_u64().unwrap()).as_deref(), Some(pool));
            *free.entry(pool).or_insert(0) += 1;
        }
        *free.entry(pool).or_insert(0) += step["short"].as_i64().unwrap();
        for moved in step["add"].as_array().unwrap() {
            assert_eq!(moved["pool"], pool);
            now.insert(moved["id"].as_u64().unwrap(), pool.into());
            *free.entry(pool).or_insert(0) -= 1;
        }
        assert!(free[pool] >= 0, "{step}");
        let measured = tools.calc(&[json!({ "name": "step", "tree": step["tree"] })]).unwrap().remove(0);
        assert!(measured["error"].is_null() && measured["loose"].is_null() && measured["TotalEHP"].is_number(), "{measured}");
    }
    assert!(pools_of(TO_TREE).iter().all(|(id, pool)| now.get(id) == Some(pool)), "{plan}");

    // Um ponto longe do começo, sozinho, é o que o motor tiraria em silêncio.
    let cut = tools.calc(&[json!({ "name": "cut", "tree": { "nodes": [4] } })]).unwrap().remove(0);
    assert_eq!(cut["loose"], json!([4]));
    fs::remove_dir_all(root.as_path()).unwrap();
}

/// De que tipo é cada ponto de uma das árvores acima.
fn pools_of(tree: &str) -> BTreeMap<u64, String> {
    let lists: Vec<Vec<u64>> =
        tree.split("nodes=\"").skip(1).map(|t| t.split_once('"').unwrap().0.split(',').filter_map(|n| n.parse().ok()).collect()).collect();
    let pool = |id: &u64| lists[1..].iter().position(|set| set.contains(id)).map_or(0, |set| set + 1);
    lists[0].iter().map(|id| (*id, pool(id).to_string())).collect()
}

#[test]
#[ignore = "needs vendor/"]
fn a_hit_of_each_kind_matches_the_arithmetic_done_by_hand() {
    // Guerreiro de teste: 1970 de vida, 22 de escudo, 223 de armadura, 10% de fogo, 33% de frio, 5% de raio e 0% de caos.
    // As contas estão no design da change death-recap.
    let (root, mut tools) = class_tools("hit", "warrior", |xml| xml);
    let hit = |tools: &mut Tools, hit: Value, after: bool| tools.call("explain_hit", &json!({ "hit": hit, "after": after })).unwrap();
    let change = |found: &Value, id: &str| found["changes"].as_array().unwrap().iter().find(|c| c["id"] == id).cloned();

    // Físico: a armadura tira 223 / (223 + 10 × 2100), ou 1,05%.
    let physical = hit(&mut tools, json!({ "Physical": 2100 }), false);
    let row = &physical["types"][0];
    assert_eq!((&row["steps"]["armour"], &row["steps"]["resistance"], &row["taken"]), (&json!(22), &json!(0), &json!(2078)));
    assert_eq!(
        (&physical["lost"]["energyShield"], &physical["lost"]["life"], &physical["margin"]),
        (&json!(22), &json!(1970), &json!(-86))
    );

    for (kind, raw, resist) in [("Fire", 2300.0, 0.10), ("Cold", 3000.0, 0.33), ("Lightning", 2200.0, 0.05)] {
        let found = hit(&mut tools, json!({ kind: raw }), false);
        close(&found["types"][0]["steps"]["resistance"], raw * resist, kind);
        close(&found["types"][0]["taken"], raw * (1.0 - resist), kind);
        close(&found["margin"], 1992.0 - raw * (1.0 - resist), kind);
        // o valor que passou pelas defesas volta ao mesmo golpe
        let back = hit(&mut tools, json!({ kind: raw * (1.0 - resist) }), true);
        close(&back["types"][0]["raw"], raw, kind);
        assert_eq!(found["alive"], false);
    }

    // 2300 de fogo só cabe em 1992 com 13,4% de resistência: faltam 4 pontos inteiros.
    let fire = hit(&mut tools, json!({ "Fire": 2300 }), false);
    assert_eq!(change(&fire, "resistance").unwrap()["amount"], 4);
    assert!(change(&fire, "armour").is_none(), "a armadura não vale para fogo");

    // Caos gasta o escudo em dobro: 22 de escudo seguram 11.
    let chaos = hit(&mut tools, json!({ "Chaos": 1900 }), false);
    assert_eq!((&chaos["alive"], &chaos["lost"]["energyShield"], &chaos["lost"]["life"]), (&json!(true), &json!(22), &json!(1889)));

    // O limite é o mesmo golpe máximo que o Path of Building mostra contra um monstro comum.
    let common = tools.calc(&[json!({ "name": "base", "config": { "enemyIsBoss": "None" } })]).unwrap();
    let most = common[0]["ColdMaximumHitTaken"].as_f64().unwrap();
    assert_eq!(hit(&mut tools, json!({ "Cold": most - 2.0 }), false)["alive"], true);
    assert_eq!(hit(&mut tools, json!({ "Cold": most + 2.0 }), false)["alive"], false);

    // Dois tipos no mesmo golpe, sem mudança que baste sozinha: cada uma diz quanto ainda faltaria.
    let mixed = hit(&mut tools, json!({ "Fire": 9000, "Physical": 900 }), true);
    let missing: Vec<f64> = mixed["changes"].as_array().unwrap().iter().map(|c| c["missing"].as_f64().unwrap()).collect();
    assert_eq!(mixed["margin"], -7908);
    assert!(missing.len() > 2 && missing.iter().all(|m| (1.0..7908.0).contains(m)), "{missing:?}");

    let refused = [json!({}), json!({ "Fire": 0 }), json!({ "Fire": -5 }), json!({ "Void": 10 })];
    for bad in refused {
        assert!(tools.call("explain_hit", &json!({ "hit": bad, "after": false })).is_err(), "{bad}");
    }
    // a pergunta não deixa nada mudado no build
    assert_eq!(hit(&mut tools, json!({ "Fire": 2300 }), false), fire);
    fs::remove_dir_all(root.as_path()).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn a_death_keeps_the_weak_point_of_the_character_of_that_day() {
    let (root, mut tools) = class_tools("death", "warrior", |xml| xml);
    let death = |at: &str, area_level: u32| Death {
        at: at.into(),
        area: Some("Test Only".into()),
        area_level: Some(area_level),
        level: Some(90),
        builds: vec!["warrior".into()],
    };
    let record = deaths::measure(&mut tools, &death("2026/12/24 03:20:00", 80)).unwrap();
    let measured = record.measured.clone().unwrap();
    let found = &measured.found;
    // Os limites são os mesmos que o Path of Building mostra contra um monstro comum.
    let config = json!({ "enemyIsBoss": "None" });
    let common = tools.calc(&[json!({ "name": "base", "config": config })]).unwrap().remove(0);
    for (kind, most) in found["hits"].as_object().unwrap() {
        close(most, common[format!("{kind}MaximumHitTaken")].as_f64().unwrap(), kind);
    }
    let hits = found["hits"].as_object().unwrap();
    let weakest = found["weakest"].as_str().unwrap();
    assert!(hits.values().all(|most| most.as_f64() >= hits[weakest].as_f64()), "{found}");
    // 33% de frio com máximo de 75%: faltam 42.
    assert_eq!(found["resists"]["Cold"], json!({ "now": 33, "missing": 42 }));

    // A mudança dá o que promete, e um ponto a menos já dá menos.
    let changes = found["changes"].as_array().unwrap();
    let resistance = changes.iter().find(|c| c["id"] == "resistance").unwrap();
    let with = |tools: &mut Tools, amount: i64| {
        let mods = format!("+{amount}% to {weakest} Resistance");
        let after = tools.calc(&[json!({ "name": "more", "config": config, "mods": mods })]).unwrap().remove(0);
        after[format!("{weakest}MaximumHitTaken")].as_f64().unwrap()
    };
    let amount = resistance["amount"].as_i64().unwrap();
    close(&resistance["most"], with(&mut tools, amount), "resistance");
    assert!(with(&mut tools, amount - 1) < resistance["most"].as_f64().unwrap());
    assert!(changes.windows(2).all(|pair| pair[0]["most"].as_f64() >= pair[1]["most"].as_f64()), "{changes:?}");

    // O dano dos monstros sai dos dados do jogo, no nível da área de cada morte.
    assert!((measured.monster.unwrap() - 333.78).abs() < 0.001);
    let other = deaths::measure(&mut tools, &death("2026/12/24 04:00:00", 1)).unwrap().measured.unwrap();
    assert_eq!((&other.found, other.monster.unwrap() < 10.0), (&measured.found, true));

    // O personagem muda, a morte antiga não.
    let build = root.as_path().join("builds/warrior.xml");
    let better = fs::read_to_string(&build).unwrap().replacen("+100 to maximum Life", "+300 to maximum Life", 1);
    fs::write(&build, better).unwrap();
    assert_eq!(deaths::measure(&mut tools, &death("2026/12/24 03:20:00", 80)).unwrap(), record);
    let newer = deaths::measure(&mut tools, &death("2026/12/24 05:00:00", 80)).unwrap().measured.unwrap();
    assert!(newer.found["hits"][weakest].as_f64() > hits[weakest].as_f64());
    fs::remove_dir_all(root.as_path()).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn the_modifiers_of_the_player_stay_when_a_question_adds_others() {
    const OWN: &str = r#"<Config activeConfigSet="1"><ConfigSet id="1" title="Default"><CustomModifierBlock title="Mine" enabled="true">+10 to Strength
50% increased maximum Life</CustomModifierBlock><CustomModifierBlock title="Off" enabled="false">+500 to Strength</CustomModifierBlock></ConfigSet></Config></PathOfBuilding2>"#;
    let (plain_root, mut plain) = class_tools("mods-none", "warrior", |xml| xml);
    let (root, mut tools) = class_tools("mods", "warrior", |xml| xml.replace("</PathOfBuilding2>", OWN));
    let base = |tools: &mut Tools| tools.calc(&[json!({ "name": "base" })]).unwrap().remove(0);
    let number = |found: &Value, stat: &str| found[stat].as_f64().unwrap();
    let (without, own) = (base(&mut plain), base(&mut tools));
    assert!((10.0..100.0).contains(&(number(&own, "Str") - number(&without, "Str"))));

    let more = json!({ "name": "more", "mods": "+100 to maximum Life\n+20% to Fire Resistance" });
    let found = tools.calc(&[more.clone(), json!({ "name": "base" }), more.clone()]).unwrap();
    // Os 100 de vida da pergunta valem 50 a mais com os 50% que são da pessoa: os dois contam juntos.
    let alone = number(&plain.calc(&[more]).unwrap()[0], "Life") - number(&without, "Life");
    assert_eq!(number(&found[0], "Life") - number(&own, "Life"), alone + 50.0);
    assert_eq!(number(&found[0], "FireResist"), number(&own, "FireResist") + 20.0);
    assert_eq!((&found[1], &found[2]), (&own, &found[0]));

    let args = json!({ "hit": { "Fire": 3400 }, "after": false });
    let hit = tools.call("explain_hit", &args).unwrap();
    let changes = hit["changes"].as_array().unwrap();
    assert!(changes.iter().any(|c| c["id"] == "resistance") && changes.iter().any(|c| c["id"] == "life"), "{hit}");
    assert_eq!(tools.call("explain_hit", &args).unwrap(), hit);
    assert_eq!(base(&mut tools), own);
    for root in [plain_root, root] {
        fs::remove_dir_all(root.as_path()).unwrap();
    }
}

#[test]
#[ignore = "needs vendor/"]
fn an_empty_group_keeps_the_position_of_the_others() {
    let root = root("empty-group");
    let build = root.as_path().join("builds/monk.xml");
    let gem = |name: &str| format!(r#"<Gem enabled="true" quality="0" count="1" level="15" nameSpec="{name}"/>"#);
    let group = format!(r#"</Skill><Skill enabled="true" mainActiveSkill="1" set1="true" set2="true">{}"#, gem("Fireball"));
    let xml = witch(&format!("{}{group}", gem("Spark"))).replace("<Skill enabled", r#"<Skill enabled="true"/><Skill enabled"#);
    fs::write(&build, xml.replacen(r#"mainSocketGroup="1""#, r#"mainSocketGroup="2""#, 1)).unwrap();
    let mut tools = Tools::new(root.clone());
    // Vazio, Spark, vazio, Fireball: o app e o motor contam as mesmas posições.
    let character = tools.call("character", &json!({})).unwrap();
    assert_eq!((&character["main_skill"]["gems"][0]["name"], character["skills"].as_array().unwrap().len()), (&json!("Spark"), 4));
    let found = tools.calc(&[json!({ "name": "base" }), json!({ "name": "four", "group": 4 })]).unwrap();
    assert_eq!((&found[0]["skill"], &found[1]["skill"]), (&json!("Spark"), &json!("Fireball")));
    // A gema de nível maior entra no lugar da Spark, e não da Fireball.
    let higher = tools.call("simulate", &json!({ "gem_level": 20 })).unwrap();
    assert_eq!(higher["changes"]["CombinedDPS"]["before"], found[0]["CombinedDPS"]);
    assert!(higher["changes"]["CombinedDPS"]["after"].as_f64() > found[0]["CombinedDPS"].as_f64());
    fs::write(root.as_path().join("settings.json"), r#"{ "build": "monk", "mainSkills": { "monk": { "group": 4, "gem": "Fireball" } } }"#)
        .unwrap();
    assert_eq!(tools.calc(&[json!({ "name": "base" })]).unwrap()[0]["skill"], "Fireball");

    // Um arquivo pela metade é recusado, e não medido com o que sobrou do anterior.
    fs::write(&build, &xml[..xml.len() / 2]).unwrap();
    assert_eq!(tools.calc(&[json!({ "name": "base" })]).unwrap_err().code(), "build_unfinished");
    fs::write(&build, &xml).unwrap();
    assert!(tools.calc(&[json!({ "name": "base" })]).is_ok());
    fs::remove_dir_all(root.as_path()).unwrap();
}

#[test]
#[ignore = "needs vendor/"]
fn a_temporary_effect_counts_only_when_the_player_turns_it_on() {
    const CHARM: &str = "<Item id=\"30\">\nRarity: NORMAL\nRuby Charm\nItem Level: 80\nImplicits: 0\n</Item>\n<ItemSet id=\"1\"><Slot name=\"Charm 1\" itemId=\"30\"/>";
    let (root, mut tools) = class_tools("hit-charm", "warrior", |xml| {
        // sem um encaixe no cinto, o Path of Building ignora o charm
        xml.replacen("<ItemSet id=\"1\">", CHARM, 1).replacen("+100 to maximum Life", "Has 1 Charm Slot\n+100 to maximum Life", 1)
    });
    let args = |more: Value| {
        let mut args = json!({ "hit": { "Fire": 2300 }, "after": false });
        args.as_object_mut().unwrap().extend(more.as_object().unwrap().clone());
        args
    };
    let useful = tools.call("explain_hit", &args(json!({ "effects": true }))).unwrap();
    let ids: Vec<&str> = useful["effects"].as_array().unwrap().iter().filter_map(|e| e["id"].as_str()).collect();
    assert!(ids.contains(&"slot:Charm 1"), "{ids:?}");
    let without = tools.call("explain_hit", &args(json!({}))).unwrap();
    let with = tools.call("explain_hit", &args(json!({ "active": { "slot:Charm 1": true } }))).unwrap();
    assert_eq!((&without["alive"], &with["alive"]), (&json!(false), &json!(true)));
    assert!(with["types"][0]["resist"].as_f64() > without["types"][0]["resist"].as_f64());
    fs::remove_dir_all(root.as_path()).unwrap();
}

/// Um save com o nome, a conta, o e-mail, a pasta e o telefone de alguém em todo lugar que aceita texto.
fn personal_save([name, account, mail, folder, phone]: [&str; 5]) -> String {
    let all = format!("{name} {account} {mail} {folder} {phone}");
    format!(
        r#"<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
<Build level="60" targetVersion="0_1" className="Monk" ascendClassName="None" mainSocketGroup="1" viewMode="TREE" characterName="{name}" buildName="{all}"><PlayerStat stat="{name}" value="1"/></Build>
<Import lastAccountHash="{account}" lastCharacterHash="{name}" lastRealm="PoE2" lastLeague="{name} (PL{phone})" exportParty="false"/>
<Notes>{all} 2026-12-24</Notes>
<Party><ImportedText>{all}</ImportedText></Party>
<Skills activeSkillSet="1"><SkillSet id="1" title="{all}">
<Skill enabled="true" mainActiveSkill="1" label="{all}"><Gem nameSpec="Ice Strike" level="10" quality="0" enabled="true" count="1" note="{all}"/><Gem nameSpec="{name}" level="1" quality="0" enabled="true" count="1"/></Skill>
<Skill enabled="true" label="{mail}"><Gem nameSpec="{all}" level="1" quality="0" enabled="true" count="1"/></Skill>
</SkillSet></Skills>
<Tree activeSpec="1"><Spec title="{all}" treeVersion="1_0" classId="10" ascendClassId="0" nodes="4,16,{phone}"><URL>https://example.invalid/{account}</URL></Spec></Tree>
<Items activeItemSet="1">
<Item id="1">Rarity: RARE
{name}
Gold Ring
Crafted by: {all}
Unique ID: {account}
Item Level: 80
Quality: 0
LevelReq: 40
Implicits: 1
(6-15)% increased Rarity of Items found
+50 to maximum Life
{{custom}}{all}
Bought from {name}
+{phone} to maximum Life</Item>
<Item id="2">Rarity: MAGIC
{name}'s Gold Ring of {account}
Implicits: 0
+20 to Strength</Item>
<Item id="3">Rarity: UNIQUE
{name}
Mail Belt
Implicits: 0
+30 to Dexterity</Item>
<ItemSet id="1" title="{all}"><Slot name="Ring 1" itemId="1" itemPbURL="https://example.invalid/{account}" note="{all}"/><Slot name="Ring 2" itemId="2"/><Slot name="Belt" itemId="3"/><Slot name="{name}" itemId="1"/></ItemSet>
</Items>
<Config activeConfigSet="1"><ConfigSet id="1" title="{all}"><Input name="customMods" string="{all}"/><Input name="{name}" string="{mail}"/></ConfigSet></Config>
</PathOfBuilding2>"#
    )
}

#[test]
#[ignore = "needs vendor/"]
fn a_public_build_says_nothing_about_the_person() {
    let root = root("public");
    let people = [
        ["Zefirino Quaresma", "ZefiQua#7781", "zefirino@correio.invalid", "/home/zefirino/Documentos", "5511999990000"],
        ["Hermengarda", "Garda#0042", "garda@posta.invalid", r"C:\Users\Hermengarda", "351912345678"],
    ];
    let mut tools = Tools::new(root.clone());
    let made = people.map(|person| {
        let file = root.as_path().join("builds").join(format!("{} 60.xml", person[0]));
        fs::write(&file, personal_save(person)).unwrap();
        public_build::make(&mut tools, &file).unwrap()
    });
    let text = json!(made[0]).to_string();
    for word in ["zefi", "quaresma", "7781", "invalid", "@", "/", "\\\\", "home", "documentos", "55119", "crafted by", "bought", "2026"] {
        assert!(!text.to_lowercase().contains(word), "{word}: {text}");
    }
    // Duas pessoas com o mesmo personagem dão o mesmo arquivo: nada nele depende de quem é.
    assert_eq!(made[0], made[1]);
    assert_eq!(public_build::read(&text).unwrap(), made[0]);

    let build = &made[0];
    assert_eq!((build.class.as_str(), build.level, &build.nodes[..]), ("Monk", 60, &[4, 16][..]));
    assert_eq!((build.skills.len(), build.skills[0].main, build.skills[0].gems[0].name.as_str()), (1, true, "Ice Strike"));
    let ring = &build.items.iter().find(|e| e.slot == "Ring 1").unwrap().item;
    assert_eq!((ring.base.as_str(), &ring.name, ring.item_level), ("Gold Ring", &None, Some(80)));
    assert_eq!((ring.implicits.len(), &ring.mods[..]), (1, &["+50 to maximum Life".to_string()][..]));
    assert_eq!(build.items.len(), 3);
    // A vida vem do telefone, e por isso fica de fora.
    assert!(!build.stats.contains_key("Life") && build.stats["Mana"] > 0.0 && build.engine.pob.len() == 40);
    fs::remove_dir_all(&root).unwrap();
}
