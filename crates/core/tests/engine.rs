//! Precisa de vendor/: scripts/vendor.sh. Rode com --ignored.

use poe2lab_core::tools::Tools;
use serde_json::json;
use std::path::{Path, PathBuf};
use std::{env, fs};

fn root() -> PathBuf {
    let repo = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..").canonicalize().unwrap();
    let root = env::temp_dir().join(format!("poe2lab-engine-{}", std::process::id()));
    fs::create_dir_all(root.join("builds")).unwrap();
    fs::copy(repo.join("crates/core/tests/monk.xml"), root.join("builds/monk.xml")).unwrap();
    fs::write(root.join("settings.json"), r#"{ "build": "monk" }"#).unwrap();
    for dir in ["vendor", "engine"] {
        std::os::unix::fs::symlink(repo.join(dir), root.join(dir)).unwrap();
    }
    root
}

#[test]
#[ignore = "precisa de vendor/"]
fn tools_answer_from_the_engine() {
    let root = root();
    let mut tools = Tools::new(&root);

    let ch = tools.call("character", &json!({})).unwrap();
    assert_eq!(ch["class"], "Monk");
    let life = ch["stats"]["Life"].as_f64().unwrap();

    let more = tools.call("simulate", &json!({ "mods": ["+100 to maximum Life"] })).unwrap();
    assert!(more["changes"]["Life"]["after"].as_f64().unwrap() >= life + 100.0);

    let boots = |life: u32| format!("Rarity: RARE\nTeste\nWrapped Sandals\nImplicits: 0\n+{life} to maximum Life");
    let rated = tools.call("rate_items", &json!({ "items": [boots(10), boots(90), "lixo"] })).unwrap();
    assert_eq!(rated["items"][0]["index"], 1);
    assert_eq!(rated["items"][0]["slot"], "Boots");
    assert!(rated["items"][2]["error"].is_string());

    let found = tools.call("find_upgrades", &json!({ "slot": "Boots", "goal": "defence", "base": "Wrapped Sandals" })).unwrap();
    assert!(found["link"].as_str().unwrap().starts_with("https://www.pathofexile.com/trade2/search/poe2/"));
    assert!(found["best_mods"].as_array().unwrap().iter().any(|m| m["text"].as_str().unwrap().contains("maximum Life")));

    let link = tools.call("trade_link", &json!({ "category": "armour.boots", "stats": [{ "text": "movement speed", "min": 25 }] })).unwrap();
    assert!(link["filters"][0].as_str().unwrap().contains("Movement Speed"));

    let unique = tools.call("lookup", &json!({ "text": "coward's legacy", "kind": "unique" })).unwrap();
    assert_eq!(unique["found"][0]["name"], "Coward's Legacy");
    fs::remove_dir_all(&root).unwrap();
}
