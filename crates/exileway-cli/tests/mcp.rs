//! As ferramentas do que a pessoa guardou, pelo `exway mcp` de verdade.

use exileway_core::{history, Root};
use exileway_trade::DEFAULT_LEAGUE;
use serde_json::{json, Value};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{SystemTime, UNIX_EPOCH};
use std::{env, fs};

const KINDS: [&str; 3] = ["stash", "saved_builds", "character_history"];
const SAVE: &str = r#"<PathOfBuilding2><Build level="60" className="Monk" ascendClassName="None" mainSocketGroup="1"/>
<Skills><SkillSet id="1"><Skill><Gem nameSpec="Spark" level="9"/></Skill></SkillSet></Skills><Tree activeSpec="1"><Spec nodes="7"/></Tree>
<Items activeItemSet="1"><ItemSet id="1"/></Items></PathOfBuilding2>"#;

fn root(name: &str) -> PathBuf {
    let dir = env::temp_dir().join(format!("exileway-mcp-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    for folder in ["builds", "engine", "cache", "home"] {
        fs::create_dir_all(dir.join(folder)).unwrap();
    }
    fs::write(dir.join("builds/Test.xml"), SAVE).unwrap();
    fs::write(dir.join("engine/calc.lua"), "").unwrap();
    choose(&dir, &[]);
    dir
}

fn choose(root: &Path, hidden: &[&str]) {
    fs::write(root.join("settings.json"), json!({ "build": "Test", "hiddenFromAssistant": hidden }).to_string()).unwrap();
}

/// O que o servidor responde à lista e a cada chamada.
fn talk(root: &Path, calls: &[(&str, Value)]) -> (Vec<String>, Vec<(bool, Value)>) {
    let mut server = Command::new(env!("CARGO_BIN_EXE_exway"))
        .arg("mcp")
        .env("EXILEWAY_ROOT", root)
        // Sem isto os builds de quem roda o teste entrariam na lista.
        .env("HOME", root.join("home"))
        .env("USERPROFILE", root.join("home"))
        .env_remove("XDG_DATA_HOME")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .unwrap();
    let mut input = json!({ "jsonrpc": "2.0", "id": 0, "method": "tools/list" }).to_string() + "\n";
    for (name, arguments) in calls {
        input += &(json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": { "name": name, "arguments": arguments } })
            .to_string()
            + "\n");
    }
    server.stdin.take().unwrap().write_all(input.as_bytes()).unwrap();
    let output = String::from_utf8(server.wait_with_output().unwrap().stdout).unwrap();
    let mut replies = output.lines().map(|line| serde_json::from_str::<Value>(line).unwrap()["result"].take());
    let tools = replies.next().unwrap()["tools"].as_array().unwrap().iter().map(|t| t["name"].as_str().unwrap().to_string()).collect();
    let answers = replies.map(|r| {
        let text = r["content"][0]["text"].as_str().unwrap();
        (r["isError"] == true, serde_json::from_str(text).unwrap_or_else(|_| json!(text)))
    });
    (tools, answers.collect())
}

fn all(root: &Path) -> (Vec<String>, Vec<(bool, Value)>) {
    talk(root, &KINDS.map(|name| (name, json!({}))))
}

fn fill(root: &Path) {
    let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs();
    let stash =
        json!({ "at": 1_798_761_599_000_u64, "piles": { "Divine Orb": 3, "Chaos Orb": 50, "Odd Thing": 2 }, "tabs": [], "log": [] });
    fs::write(root.join("stash.json"), stash.to_string()).unwrap();
    let prices = json!({ "league": DEFAULT_LEAGUE, "at": now, "exalted": 300.0, "chaos": 25.0, "divine": { "Divine Orb": 1.0, "Chaos Orb": 0.04 }, "quotes": [] });
    fs::write(root.join("cache/prices.json"), prices.to_string()).unwrap();
    history::list(&Root::new(root)).unwrap();
    let guide = root.join("guides/0000000000000001");
    fs::create_dir_all(&guide).unwrap();
    let plan = json!({ "name": "Act 1 Test Guide", "author": "Someone", "ascendancy": "Monk1", "skills": [{ "id": "Spark" }], "passives": [{ "id": "a" }] });
    fs::write(guide.join("Act 1 Test Guide.build"), plan.to_string()).unwrap();
}

#[test]
fn with_nothing_kept_each_tool_says_how_to_start() {
    let root = root("empty");
    let (tools, answers) = all(&root);
    assert!(KINDS.iter().all(|kind| tools.iter().any(|t| t == kind)));
    for (failed, answer) in answers {
        assert!(!failed && answer["empty"] == true && answer["how_to"].as_str().unwrap().contains("ExileWay app"), "{answer}");
    }
    // Perguntar não cria nada na pasta da pessoa.
    assert!(!root.join("stash.json").exists() && !root.join("history").exists());
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn with_data_each_tool_says_the_date_and_never_a_made_up_price() {
    let root = root("data");
    fill(&root);
    let (_, answers) = talk(&root, &[("stash", json!({})), ("stash", json!({ "text": "chaos" })), ("saved_builds", json!({}))]);
    let stash = &answers[0].1;
    assert_eq!(
        (&stash["date"], &stash["worth_divine"], &stash["worth_exalted"]),
        (&json!("2026-12-31T23:59Z"), &json!(5.0), &json!(1500.0)),
        "{stash}"
    );
    assert_eq!((&stash["items"][0]["name"], &stash["kinds_without_price"]), (&json!("Divine Orb"), &json!(1)));
    assert_eq!(stash["items"][2], json!({ "name": "Odd Thing", "count": 2, "worth_divine": null }));
    assert_eq!((&answers[1].1["found"], &answers[1].1["worth_divine"]), (&json!(1), &json!(5.0)));
    let build = &answers[2].1["builds"][0];
    assert!(build["date"].as_str().unwrap().ends_with('Z'), "{build}");
    let past = &talk(&root, &[("character_history", json!({}))]).1[0].1;
    assert_eq!((&past["character"], &past["total"], &past["versions"][0]["level"]), (&json!("Test"), &json!(1), &json!(60)), "{past}");
    assert!(past["date"].as_str().unwrap().ends_with('Z') && past["versions"][0]["date"] == past["date"]);
    let (_, stage) = &talk(&root, &[("saved_builds", json!({ "id": build["id"], "stage": build["stages"][0] }))]).1[0];
    assert_eq!(
        (&stage["skills"][0]["id"], &stage["passive_points"], &stage["date"]),
        (&json!("Spark"), &json!(1), &build["date"]),
        "{stage}"
    );
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn what_is_off_cannot_be_reached() {
    let root = root("off");
    fill(&root);
    for kind in KINDS {
        choose(&root, &[kind]);
        let (tools, answers) = all(&root);
        for (name, (failed, answer)) in KINDS.iter().zip(answers) {
            let off = *name == kind;
            assert_eq!((failed, tools.iter().any(|t| t == name)), (off, !off), "{name} with {kind} off: {answer}");
        }
    }
    choose(&root, &["saved_builds"]);
    let (tools, answers) = talk(&root, &[("followed_build", json!({}))]);
    assert!(answers[0].0 && !tools.contains(&"followed_build".to_string()));
    // Uma configuração ilegível pode ter um dado desligado.
    fs::write(root.join("settings.json"), "{ half").unwrap();
    assert!(all(&root).1.iter().all(|(failed, _)| *failed));
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn a_damaged_stash_is_an_error_and_not_an_empty_stash() {
    let root = root("damaged");
    fs::write(root.join("stash.json"), "{ half").unwrap();
    assert!(talk(&root, &[("stash", json!({}))]).1[0].0);
    fs::remove_dir_all(root).unwrap();
}
