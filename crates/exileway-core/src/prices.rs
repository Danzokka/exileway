//! What each currency costs, from the public exchange summary of poe.ninja.

use crate::root::{read_json, write_atomic};
use crate::{Result, Root};
use exileway_pob::Character;
use exileway_trade::DEFAULT_LEAGUE;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

const EXCHANGE: &str = "https://poe.ninja/poe2/api/economy/exchange/current/overview";
const KINDS: [&str; 4] = ["Currency", "Essences", "Ritual", "Runes"];
const FRESH_SECONDS: u64 = 3600;
const TIMEOUT: Duration = Duration::from_secs(5);

/// Prices of one league.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Prices {
    /// League of the prices.
    pub league: String,
    /// When they were read, in seconds since 1970.
    pub at: u64,
    /// Exalted orbs in one divine orb.
    pub exalted: f64,
    /// Price of each item in divine orbs, by its English name.
    pub divine: HashMap<String, f64>,
}

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |t| t.as_secs())
}

/// Prices saved less than an hour ago, or new ones. Without network the saved ones are used, whatever their age.
pub fn load(root: &Root, league: &str) -> Option<Prices> {
    let file = root.as_path().join("cache").join("prices.json");
    let saved: Option<Prices> = read_json(&file).ok().filter(|p: &Prices| p.league == league);
    if saved.as_ref().is_some_and(|p| now().saturating_sub(p.at) < FRESH_SECONDS) {
        return saved;
    }
    let Some(prices) = download(league) else { return saved };
    if let Ok(text) = serde_json::to_vec(&prices) {
        let _ = std::fs::create_dir_all(root.as_path().join("cache"));
        // Without the file the next question only downloads again.
        let _ = write_atomic(&file, &text);
    }
    Some(prices)
}

/// Reads the prices of the active character's league ahead of the first question.
pub fn warm(root: &Root) -> Result<()> {
    let league = Character::load(&root.active_build()?)?.league;
    load(root, league.as_deref().unwrap_or(DEFAULT_LEAGUE));
    Ok(())
}

fn download(league: &str) -> Option<Prices> {
    let agent = ureq::Agent::new_with_config(ureq::Agent::config_builder().timeout_global(Some(TIMEOUT)).user_agent("ExileWay").build());
    let read = |kind: &str| -> Option<Value> {
        let request = agent.get(EXCHANGE).query("league", league).query("type", kind);
        serde_json::from_reader(request.call().ok()?.into_body().into_reader()).ok()
    };
    let pages: Vec<Value> = thread::scope(|s| {
        let reading: Vec<_> = KINDS.iter().map(|kind| s.spawn(|| read(kind))).collect();
        reading.into_iter().filter_map(|t| t.join().ok().flatten()).collect()
    });
    // A price table with a part missing would look like items that nobody sells.
    (pages.len() == KINDS.len()).then(|| parse(league, &pages)).flatten()
}

fn parse(league: &str, pages: &[Value]) -> Option<Prices> {
    let exalted = pages.first()?["core"]["rates"]["exalted"].as_f64().filter(|rate| *rate > 0.0)?;
    let mut divine = HashMap::new();
    for page in pages.iter().filter(|page| page["core"]["primary"] == "divine") {
        let list = |key: &str| page[key].as_array().into_iter().flatten();
        let names: HashMap<&str, &str> = list("items").filter_map(|i| Some((i["id"].as_str()?, i["name"].as_str()?))).collect();
        divine.extend(list("lines").filter_map(|l| Some(((*names.get(l["id"].as_str()?)?).to_string(), l["primaryValue"].as_f64()?))));
    }
    Some(Prices { league: league.into(), at: now(), exalted, divine })
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn prices_are_found_by_name() {
        let page = json!({
            "core": { "primary": "divine", "rates": { "exalted": 300.0 } },
            "lines": [{ "id": "alch", "primaryValue": 0.004 }, { "id": "ghost", "primaryValue": 1 }],
            "items": [{ "id": "alch", "name": "Orb of Alchemy" }],
        });
        let prices = parse("Standard", &[page]).unwrap();
        assert_eq!((prices.exalted, prices.divine.len(), prices.divine["Orb of Alchemy"]), (300.0, 1, 0.004));
        assert!(parse("Standard", &[json!({ "error": "down" })]).is_none());
    }
}
