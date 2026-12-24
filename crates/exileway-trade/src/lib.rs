//! Search links for the trade site of Path of Exile 2.
//!
//! Nothing here touches the network: GGG does not document the trade API for third parties, and using it may cost
//! the player's account. The ids of the mods come from the data that Path of Building ships.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use flate2::write::GzEncoder;
use flate2::Compression;
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::fmt;
use std::io::Write;
use std::str::FromStr;

/// League searched when the build does not say its own.
pub const DEFAULT_LEAGUE: &str = "Conquerors of Wraeclast";
/// The site refuses searches that are too complex; Path of Building stays in this range.
const MAX_WEIGHTS: usize = 30;

/// Link that opens the site with the search already filled in.
pub fn search_link(league: &str, query: &Value) -> String {
    let mut full = json!({ "status": { "option": "securable" } });
    if let (Some(target), Some(source)) = (full.as_object_mut(), query.as_object()) {
        target.extend(source.clone());
    }
    let mut gzip = GzEncoder::new(Vec::new(), Compression::best());
    gzip.write_all(full.to_string().as_bytes()).expect("writing to memory");
    let packed = URL_SAFE_NO_PAD.encode(gzip.finish().expect("writing to memory"));
    format!("https://www.pathofexile.com/trade2/search/poe2/{}/{packed}", league.replace(' ', "%20"))
}

/// The trade site has no filter for the requested mod.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("the trade site has no filter for \"{0}\"")]
pub struct UnknownStat(pub String);

/// A text that is not a supported currency.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("unknown currency: {0}")]
pub struct UnknownCurrency(pub String);

/// Currency of a price limit.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Currency {
    /// Exalted Orb.
    #[default]
    Exalted,
    /// Chaos Orb.
    Chaos,
    /// Divine Orb.
    Divine,
    /// Orb of Annulment.
    Annul,
    /// Regal Orb.
    Regal,
}

impl Currency {
    /// Every supported currency.
    pub const ALL: [Currency; 5] = [Currency::Exalted, Currency::Chaos, Currency::Divine, Currency::Annul, Currency::Regal];

    /// Name used by the trade site.
    pub fn as_str(self) -> &'static str {
        match self {
            Currency::Exalted => "exalted",
            Currency::Chaos => "chaos",
            Currency::Divine => "divine",
            Currency::Annul => "annul",
            Currency::Regal => "regal",
        }
    }
}

impl fmt::Display for Currency {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for Currency {
    type Err = UnknownCurrency;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        Currency::ALL.into_iter().find(|c| c.as_str() == text).ok_or_else(|| UnknownCurrency(text.into()))
    }
}

/// A mod filter known by the trade site.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Stat {
    /// Identifier on the site, such as `explicit.stat_123`.
    pub id: String,
    /// Text shown on the site, with `#` in place of the values.
    pub text: String,
}

/// A wanted mod, in free text as it appears on the item.
#[derive(Debug, Clone, PartialEq)]
pub struct StatFilter {
    /// Words of the mod.
    pub text: String,
    /// Lowest accepted value.
    pub min: Option<f64>,
}

/// Highest price to accept.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Price {
    /// Amount.
    pub max: f64,
    /// Currency of the amount.
    pub currency: Currency,
}

/// What to search for.
#[derive(Debug, Default, Clone, PartialEq)]
pub struct Filter {
    /// Category of the site, such as `armour.boots`.
    pub category: Option<String>,
    /// Name of a unique item.
    pub name: Option<String>,
    /// Base type.
    pub base: Option<String>,
    /// Mods that must all be present.
    pub stats: Vec<StatFilter>,
    /// Price limit.
    pub max_price: Option<Price>,
    /// Highest level requirement.
    pub max_level: Option<u32>,
}

impl Filter {
    fn limits(&self) -> Map<String, Value> {
        let mut out = Map::new();
        if let Some(category) = &self.category {
            out.insert("type_filters".into(), json!({ "filters": { "category": { "option": category } } }));
        }
        if let Some(price) = self.max_price {
            out.insert("trade_filters".into(), json!({ "filters": { "price": { "option": price.currency, "max": price.max } } }));
        }
        if let Some(level) = self.max_level {
            out.insert("req_filters".into(), json!({ "filters": { "lvl": { "max": level } } }));
        }
        out
    }

    /// The query, and the text of the site filter that each wanted mod became.
    ///
    /// # Errors
    ///
    /// Fails when no entry of `known` matches a wanted mod.
    pub fn to_query(&self, known: &[Stat]) -> Result<(Value, Vec<String>), UnknownStat> {
        let (mut query, mut filters, mut used) = (Map::new(), Vec::new(), Vec::new());
        for (key, value) in [("name", &self.name), ("type", &self.base)] {
            if let Some(value) = value {
                query.insert(key.into(), json!(value));
            }
        }
        for StatFilter { text, min } in &self.stats {
            let stat = resolve(known, text).ok_or_else(|| UnknownStat(text.clone()))?;
            filters.push(min.map_or_else(|| json!({ "id": stat.id }), |min| json!({ "id": stat.id, "value": { "min": min } })));
            used.push(min.map_or_else(|| stat.text.clone(), |min| format!("{} (min {min})", stat.text)));
        }
        if !filters.is_empty() {
            query.insert("stats".into(), json!([{ "type": "and", "filters": filters }]));
        }
        let limits = self.limits();
        if !limits.is_empty() {
            query.insert("filters".into(), Value::Object(limits));
        }
        Ok((Value::Object(query), used))
    }

    /// A search ordered by the sum of `weights`, asking for at least half of what the `current` item adds up to.
    pub fn to_weighted_query(&self, weights: &[Weight], current: f64) -> Value {
        let filters: Vec<Value> =
            weights.iter().take(MAX_WEIGHTS).map(|w| json!({ "id": w.id, "value": { "weight": round2(w.weight) } })).collect();
        let mut limits = Value::Object(self.limits());
        limits["type_filters"]["filters"]["rarity"] = json!({ "option": "nonunique" });
        let least = round2((current * 0.5).max(0.0));
        json!({ "filters": limits, "stats": [{ "type": "weight", "value": { "min": least }, "filters": filters }] })
    }
}

/// How much one unit of a mod is worth for a character.
#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct Weight {
    /// Identifier of the mod on the site.
    pub id: String,
    /// Worth of each unit.
    pub weight: f64,
}

fn round2(n: f64) -> f64 {
    (n * 100.0).round() / 100.0
}

fn words(text: &str) -> Vec<String> {
    let skip = |w: &str| w.len() < 2 || matches!(w, "to" | "of" | "total" | "the");
    text.to_lowercase().split(|c: char| !c.is_alphabetic()).filter(|w| !skip(w)).map(str::to_string).collect()
}

/// The filter with every asked word and the fewest extra ones; ties go to the pseudo stat, which adds up all sources.
fn resolve<'a>(known: &'a [Stat], text: &str) -> Option<&'a Stat> {
    let asked = words(text);
    let rank = |id: &str| ["pseudo.", "explicit.", "implicit."].iter().position(|p| id.starts_with(p)).unwrap_or(3);
    known
        .iter()
        .filter_map(|stat| {
            let has = words(&stat.text);
            let fits = !asked.is_empty() && asked.iter().all(|w| has.contains(w));
            fits.then(|| ((has.len().saturating_sub(asked.len()), rank(&stat.id)), stat))
        })
        .min_by_key(|(score, _)| *score)
        .map(|(_, stat)| stat)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    fn known() -> Vec<Stat> {
        [
            ("explicit.a", "#% increased Movement Speed"),
            ("pseudo.b", "#% increased Movement Speed"),
            ("explicit.c", "Monsters have #% increased Attack, Cast and Movement Speed"),
            ("pseudo.d", "+#% total to Cold Resistance"),
        ]
        .map(|(id, text)| Stat { id: id.into(), text: text.into() })
        .to_vec()
    }

    fn unpack(link: &str) -> Value {
        let packed = URL_SAFE_NO_PAD.decode(link.rsplit('/').next().unwrap()).unwrap();
        let mut text = String::new();
        flate2::read::GzDecoder::new(&packed[..]).read_to_string(&mut text).unwrap();
        serde_json::from_str(&text).unwrap()
    }

    fn wanted(text: &str, min: Option<f64>) -> Vec<StatFilter> {
        vec![StatFilter { text: text.into(), min }]
    }

    #[test]
    fn free_text_finds_the_plainest_stat() {
        let known = known();
        assert_eq!(resolve(&known, "movement speed").unwrap().id, "pseudo.b");
        assert_eq!(resolve(&known, "+30% to Cold Resistance").unwrap().id, "pseudo.d");
        assert!(resolve(&known, "chance to block").is_none());
    }

    #[test]
    fn link_carries_the_whole_query() {
        let filter = Filter {
            category: Some("armour.boots".into()),
            stats: wanted("cold resistance", Some(30.0)),
            max_price: Some(Price { max: 5.0, currency: "chaos".parse().unwrap() }),
            ..Filter::default()
        };
        let (query, used) = filter.to_query(&known()).unwrap();
        let sent = unpack(&search_link("My League", &query));
        assert_eq!(sent["status"]["option"], "securable");
        assert_eq!(sent["stats"][0]["filters"][0], json!({ "id": "pseudo.d", "value": { "min": 30.0 } }));
        assert_eq!(sent["filters"]["trade_filters"]["filters"]["price"], json!({ "option": "chaos", "max": 5.0 }));
        assert_eq!(used, ["+#% total to Cold Resistance (min 30)"]);
        let missing = Filter { stats: wanted("nothing like it", None), ..Filter::default() };
        assert_eq!(missing.to_query(&known()), Err(UnknownStat("nothing like it".into())));
    }

    #[test]
    fn weights_become_one_search() {
        let weights: Vec<Weight> = (0..50).map(|i| Weight { id: format!("explicit.{i}"), weight: 2.3456 }).collect();
        let filter = Filter { category: Some("armour.boots".into()), ..Filter::default() };
        let query = filter.to_weighted_query(&weights, 100.0);
        assert_eq!(query["stats"][0]["filters"].as_array().unwrap().len(), MAX_WEIGHTS);
        assert_eq!(query["stats"][0]["filters"][0]["value"]["weight"], 2.35);
        assert_eq!(query["stats"][0]["value"]["min"], 50.0);
        assert_eq!(query["filters"]["type_filters"]["filters"]["category"]["option"], "armour.boots");
        assert!(search_link(DEFAULT_LEAGUE, &query).len() < 2000, "Windows cuts long addresses");
    }
}
