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
pub(crate) const ICONS: &str = "https://assets.poe.ninja/";
/// Parts of the currency exchange.
pub const KINDS: [&str; 14] = [
    "Currency",
    "UncutGems",
    "LineageSupportGems",
    "Essences",
    "Runes",
    "SoulCores",
    "Idols",
    "Ritual",
    "Fragments",
    "Breach",
    "Abyss",
    "Delirium",
    "Expedition",
    "Verisium",
];
const FRESH_SECONDS: u64 = 3600;
const TIMEOUT: Duration = Duration::from_secs(5);

/// One item of the exchange.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Quote {
    /// English name.
    pub name: String,
    /// Which of [`KINDS`] it belongs to.
    pub kind: String,
    /// Price in divine orbs.
    pub divine: f64,
    /// Divine orbs traded in the last day.
    pub volume: f64,
    /// Change since seven days ago, in percent, one value per day.
    pub trend: Vec<f64>,
    /// Address of its icon.
    pub icon: Option<String>,
}

/// Prices of one league.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Prices {
    /// League of the prices.
    pub league: String,
    /// When they were read, in seconds since 1970.
    pub at: u64,
    /// Exalted orbs in one divine orb.
    pub exalted: f64,
    /// Chaos orbs in one divine orb.
    pub chaos: f64,
    /// Price of each item in divine orbs, by its English name.
    pub divine: HashMap<String, f64>,
    /// Every item, with what the market screen shows.
    pub quotes: Vec<Quote>,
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
    let read = |kind: &'static str| -> Option<(&'static str, Value)> {
        let request = agent.get(EXCHANGE).query("league", league).query("type", kind);
        Some((kind, serde_json::from_reader(request.call().ok()?.into_body().into_reader()).ok()?))
    };
    let pages: Vec<(&str, Value)> = thread::scope(|s| {
        let reading: Vec<_> = KINDS.iter().map(|kind| s.spawn(|| read(kind))).collect();
        reading.into_iter().filter_map(|t| t.join().ok().flatten()).collect()
    });
    // A price table with a part missing would look like items that nobody sells.
    (pages.len() == KINDS.len()).then(|| parse(league, &pages)).flatten()
}

fn parse(league: &str, pages: &[(&str, Value)]) -> Option<Prices> {
    let rate = |name: &str| pages.first()?.1["core"]["rates"][name].as_f64().filter(|rate| *rate > 0.0);
    let (exalted, chaos) = (rate("exalted")?, rate("chaos")?);
    let mut quotes = Vec::new();
    for (kind, page) in pages.iter().filter(|(_, page)| page["core"]["primary"] == "divine") {
        let list = |key: &str| page[key].as_array().into_iter().flatten();
        let items: HashMap<&str, &Value> = list("items").filter_map(|i| Some((i["id"].as_str()?, i))).collect();
        quotes.extend(list("lines").filter_map(|line| {
            let item = items.get(line["id"].as_str()?)?;
            Some(Quote {
                name: item["name"].as_str()?.into(),
                kind: (*kind).into(),
                divine: line["primaryValue"].as_f64()?,
                volume: line["volumePrimaryValue"].as_f64().unwrap_or(0.0),
                trend: line["sparkline"]["data"].as_array().into_iter().flatten().filter_map(Value::as_f64).collect(),
                icon: item["image"].as_str().filter(|url| url.starts_with(ICONS)).map(Into::into),
            })
        }));
    }
    let divine = quotes.iter().map(|q| (q.name.clone(), q.divine)).collect();
    Some(Prices { league: league.into(), at: now(), exalted, chaos, divine, quotes })
}

/// A pile of one tradable item, as the game describes it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Stack {
    /// English name.
    pub name: String,
    /// How many are in the pile.
    pub count: u64,
    /// False for items that never pile up, which the game shows one by one.
    pub piled: bool,
}

impl Stack {
    /// Reads the copied text; nothing when it is equipment.
    pub fn read(text: &str) -> Option<Self> {
        let mut lines = text.lines().map(str::trim);
        let rarity = lines.find_map(|line| line.strip_prefix("Rarity: "))?;
        let name = lines.next().filter(|name| !name.is_empty())?;
        let field = |label: &str| text.lines().find_map(|line| line.trim().strip_prefix(label)).map(str::trim);
        let size = field("Stack Size:").and_then(|size| {
            let digits: String = size.split('/').next()?.chars().filter(char::is_ascii_digit).collect();
            digits.parse().ok()
        });
        if size.is_none() && !matches!(rarity, "Currency" | "Gem") {
            return None;
        }
        // The exchange sells each level of an uncut gem apart.
        let level = field("Level:").and_then(|level| level.split(' ').next()).filter(|_| name.starts_with("Uncut ") && !name.contains('('));
        let name = level.map_or_else(|| name.to_string(), |level| format!("{name} (Level {level})"));
        Some(Stack { name, count: size.unwrap_or(1), piled: size.is_some() })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn prices_are_found_by_name() {
        let page = json!({
            "core": { "primary": "divine", "rates": { "exalted": 300.0, "chaos": 25.0 } },
            "lines": [{ "id": "alch", "primaryValue": 0.004, "sparkline": { "data": [1.0, -2.0] } }, { "id": "ghost", "primaryValue": 1 }],
            "items": [{ "id": "alch", "name": "Orb of Alchemy", "image": "https://elsewhere.net/a.webp" }],
        });
        let prices = parse("Standard", &[("Currency", page)]).unwrap();
        assert_eq!((prices.exalted, prices.chaos, prices.divine.len(), prices.divine["Orb of Alchemy"]), (300.0, 25.0, 1, 0.004));
        assert_eq!((prices.quotes[0].trend.as_slice(), &prices.quotes[0].icon), ([1.0, -2.0].as_slice(), &None));
        assert!(parse("Standard", &[("Currency", json!({ "error": "down" }))]).is_none());
    }

    #[test]
    fn piles_are_counted_and_equipment_is_not() {
        let read = |text| Stack::read(text).map(|s| (s.name, s.count, s.piled));
        let orb = "Item Class: Stackable Currency\r\nRarity: Currency\r\nExalted Orb\r\n--------\r\nStack Size: 1,312/20\r\n";
        assert_eq!(read(orb), Some(("Exalted Orb".into(), 1312, true)));
        let gem = "Item Class: Uncut Skill Gems\nRarity: Currency\nUncut Skill Gem\n--------\nLevel: 18\n";
        assert_eq!(read(gem), Some(("Uncut Skill Gem (Level 18)".into(), 1, false)));
        assert_eq!(read("Item Class: Gloves\nRarity: Rare\nVortex Vise\nEngraved Bracers\n"), None);
    }
}
