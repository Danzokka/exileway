//! Links de busca do site do trade do Path of Exile 2 e, em [`shop`], a leitura dos anúncios da própria pessoa.
//!
//! Nada aqui usa a rede: a GGG não documenta a API do trade para terceiros. O único pedido que o app faz a ela é o de
//! `exileway_core::shop`, desligado até a pessoa ligar. Os identificadores dos mods vêm dos dados do Path of Building.

pub mod shop;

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
    format!("https://www.pathofexile.com/trade2/search/poe2/{}/{packed}", percent_encode(league))
}

/// Texto de fora como uma parte só de um endereço.
pub fn percent_encode(text: &str) -> String {
    text.bytes()
        .map(|b| if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) { (b as char).to_string() } else { format!("%{b:02X}") })
        .collect()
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

/// Preços aceitos.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Price {
    /// Menor valor.
    pub min: Option<f64>,
    /// Maior valor.
    pub max: Option<f64>,
    /// Moeda dos valores.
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
    /// Faixa de preço.
    pub price: Option<Price>,
    /// Highest level requirement.
    pub max_level: Option<u32>,
    /// Atributos do personagem: a peça não pode exigir mais do que isso.
    pub attributes: Option<Attributes>,
}

/// Pontos de cada atributo.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct Attributes {
    /// Força.
    pub str: u32,
    /// Destreza.
    pub dex: u32,
    /// Inteligência.
    pub int: u32,
}

impl Filter {
    fn limits(&self) -> Map<String, Value> {
        let mut out = Map::new();
        if let Some(category) = &self.category {
            out.insert("type_filters".into(), json!({ "filters": { "category": { "option": category } } }));
        }
        if let Some(Price { min, max, currency }) = self.price {
            let mut price = json!({ "option": currency });
            for (key, amount) in [("min", min), ("max", max)] {
                if let Some(amount) = amount {
                    price[key] = json!(amount);
                }
            }
            out.insert("trade_filters".into(), json!({ "filters": { "price": price } }));
        }
        let mut needs = Map::new();
        if let Some(level) = self.max_level {
            needs.insert("lvl".into(), json!({ "max": level }));
        }
        if let Some(Attributes { str, dex, int }) = self.attributes {
            needs.extend([("str", str), ("dex", dex), ("int", int)].map(|(key, max)| (key.to_string(), json!({ "max": max }))));
        }
        if !needs.is_empty() {
            out.insert("req_filters".into(), json!({ "filters": needs }));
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
        for stat in self.required(known)? {
            used.push(stat.min.map_or_else(|| stat.text.clone(), |min| format!("{} (min {min})", stat.text)));
            filters.push(stat.filter);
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

    fn required(&self, known: &[Stat]) -> Result<Vec<Required>, UnknownStat> {
        let resolved = self.stats.iter().map(|StatFilter { text, min }| {
            let stat = resolve(known, text).ok_or_else(|| UnknownStat(text.clone()))?;
            let filter = min.map_or_else(|| json!({ "id": stat.id }), |min| json!({ "id": stat.id, "value": { "min": min } }));
            Ok(Required { text: stat.text.clone(), min: *min, filter })
        });
        resolved.collect()
    }

    /// Busca por peças com pelo menos `least` dos mods, dados pelo identificador do site e pelo menor valor.
    pub fn to_mods_query(&self, mods: &[ModFilter], least: usize) -> Value {
        let filter =
            |m: &ModFilter| m.min.map_or_else(|| json!({ "id": m.id }), |min| json!({ "id": m.id, "value": { "min": round2(min) } }));
        let mut limits = Value::Object(self.limits());
        limits["type_filters"]["filters"]["rarity"] = json!({ "option": "nonunique" });
        let filters: Vec<Value> = mods.iter().map(filter).collect();
        json!({ "filters": limits, "stats": [{ "type": "count", "value": { "min": least }, "filters": filters }] })
    }

    /// A search ordered by the sum of `weights`, asking for at least half of what the `current` item adds up to.
    /// Os mods de `stats` são obrigatórios e ocupam o lugar dos pesos menores.
    ///
    /// # Errors
    ///
    /// Falha quando um mod obrigatório não existe em `known`.
    pub fn to_weighted_query(&self, weights: &[Weight], current: f64, known: &[Stat]) -> Result<Value, UnknownStat> {
        let required: Vec<Value> = self.required(known)?.into_iter().map(|stat| stat.filter).collect();
        let filters: Vec<Value> = weights
            .iter()
            .take(MAX_WEIGHTS.saturating_sub(required.len()))
            .map(|w| json!({ "id": w.id, "value": { "weight": round2(w.weight) } }))
            .collect();
        let mut limits = Value::Object(self.limits());
        limits["type_filters"]["filters"]["rarity"] = json!({ "option": "nonunique" });
        let least = round2((current * 0.5).max(0.0));
        let mut stats = vec![json!({ "type": "weight", "value": { "min": least }, "filters": filters })];
        if !required.is_empty() {
            stats.push(json!({ "type": "and", "filters": required }));
        }
        Ok(json!({ "filters": limits, "stats": stats }))
    }
}

/// Um mod obrigatório, já com o filtro do site.
struct Required {
    text: String,
    min: Option<f64>,
    filter: Value,
}

/// Um mod do site e o menor valor aceito.
#[derive(Debug, Clone, PartialEq, Deserialize)]
pub struct ModFilter {
    /// Identificador do mod no site.
    pub id: String,
    /// Menor valor.
    pub min: Option<f64>,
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
    if let Some(stat) = known.iter().find(|s| s.id == text) {
        return Some(stat);
    }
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
    fn a_strange_league_name_stays_in_its_place_in_the_link() {
        let link = search_link("Ação/../x?a#b", &json!({}));
        let (place, _) = link.strip_prefix("https://www.pathofexile.com/trade2/search/poe2/").unwrap().split_once('/').unwrap();
        assert_eq!(place, "A%C3%A7%C3%A3o%2F..%2Fx%3Fa%23b");
    }

    #[test]
    fn link_carries_the_whole_query() {
        let filter = Filter {
            category: Some("armour.boots".into()),
            stats: wanted("cold resistance", Some(30.0)),
            price: Some(Price { min: Some(2.0), max: Some(5.0), currency: "chaos".parse().unwrap() }),
            ..Filter::default()
        };
        let (query, used) = filter.to_query(&known()).unwrap();
        let sent = unpack(&search_link("My League", &query));
        assert_eq!(sent["status"]["option"], "securable");
        assert_eq!(sent["stats"][0]["filters"][0], json!({ "id": "pseudo.d", "value": { "min": 30.0 } }));
        assert_eq!(sent["filters"]["trade_filters"]["filters"]["price"], json!({ "option": "chaos", "min": 2.0, "max": 5.0 }));
        let open = Filter { price: Some(Price { min: None, max: Some(5.0), currency: Currency::Chaos }), ..Filter::default() };
        assert_eq!(open.limits()["trade_filters"]["filters"]["price"], json!({ "option": "chaos", "max": 5.0 }));
        assert_eq!(used, ["+#% total to Cold Resistance (min 30)"]);
        let missing = Filter { stats: wanted("nothing like it", None), ..Filter::default() };
        assert_eq!(missing.to_query(&known()), Err(UnknownStat("nothing like it".into())));
    }

    #[test]
    fn required_mods_and_attributes_limit_the_weighted_search() {
        let weights: Vec<Weight> = (0..50).map(|i| Weight { id: format!("explicit.{i}"), weight: 1.0 }).collect();
        let filter = Filter {
            stats: vec![StatFilter { text: "explicit.a".into(), min: None }],
            attributes: Some(Attributes { str: 10, dex: 90, int: 0 }),
            max_level: Some(60),
            ..Filter::default()
        };
        let query = filter.to_weighted_query(&weights, 100.0, &known()).unwrap();
        assert_eq!(query["stats"][1], json!({ "type": "and", "filters": [{ "id": "explicit.a" }] }));
        assert_eq!(query["stats"][0]["filters"].as_array().unwrap().len(), MAX_WEIGHTS - 1);
        assert_eq!(
            query["filters"]["req_filters"]["filters"],
            json!({ "lvl": { "max": 60 }, "str": { "max": 10 }, "dex": { "max": 90 }, "int": { "max": 0 } })
        );
        assert!(filter.to_weighted_query(&weights, 100.0, &[]).is_err());
    }

    #[test]
    fn mods_can_be_asked_for_in_part() {
        let mods = [ModFilter { id: "explicit.a".into(), min: Some(12.345) }, ModFilter { id: "explicit.b".into(), min: None }];
        let query = Filter { category: Some("armour.boots".into()), ..Filter::default() }.to_mods_query(&mods, 1);
        assert_eq!((&query["stats"][0]["type"], &query["stats"][0]["value"]["min"]), (&json!("count"), &json!(1)));
        assert_eq!(query["stats"][0]["filters"], json!([{ "id": "explicit.a", "value": { "min": 12.35 } }, { "id": "explicit.b" }]));
        assert_eq!(query["filters"]["type_filters"]["filters"]["category"]["option"], "armour.boots");
    }

    #[test]
    fn weights_become_one_search() {
        let weights: Vec<Weight> = (0..50).map(|i| Weight { id: format!("explicit.{i}"), weight: 2.3456 }).collect();
        let filter = Filter { category: Some("armour.boots".into()), ..Filter::default() };
        let query = filter.to_weighted_query(&weights, 100.0, &[]).unwrap();
        assert_eq!(query["stats"][0]["filters"].as_array().unwrap().len(), MAX_WEIGHTS);
        assert_eq!(query["stats"][0]["filters"][0]["value"]["weight"], 2.35);
        assert_eq!(query["stats"][0]["value"]["min"], 50.0);
        assert_eq!(query["filters"]["type_filters"]["filters"]["category"]["option"], "armour.boots");
        assert!(search_link(DEFAULT_LEAGUE, &query).len() < 2000, "Windows cuts long addresses");
    }
}
