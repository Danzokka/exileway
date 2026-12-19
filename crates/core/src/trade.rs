//! Links de busca do site de trade. O app nunca chama a API do trade: a GGG não a documenta para terceiros,
//! e o uso pode custar a conta de quem usa. Os IDs dos mods vêm dos dados que o PoB distribui.

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine as _;
use flate2::write::GzEncoder;
use flate2::Compression;
use serde_json::{json, Map, Value};
use std::io::Write;

pub const LEAGUE: &str = "Conquerors of Wraeclast";
/// O site recusa buscas com complexidade alta demais; o PoB fica nessa faixa.
const MAX_WEIGHTS: usize = 30;

/// Link que abre a busca já filtrada (o site lê a query gzipada em base64 na URL).
pub fn link(league: &str, query: &Value) -> String {
    let mut q = json!({ "status": { "option": "securable" } });
    if let (Some(dst), Some(src)) = (q.as_object_mut(), query.as_object()) {
        dst.extend(src.clone());
    }
    let mut gz = GzEncoder::new(Vec::new(), Compression::best());
    gz.write_all(q.to_string().as_bytes()).expect("gzip em memória");
    let packed = URL_SAFE_NO_PAD.encode(gz.finish().expect("gzip em memória"));
    format!("https://www.pathofexile.com/trade2/search/poe2/{}/{packed}", league.replace(' ', "%20"))
}

/// O que se procura; `stats` em texto livre, como aparece no item.
#[derive(Debug, Default, Clone)]
pub struct Filter {
    pub category: Option<String>,
    pub name: Option<String>,
    pub base: Option<String>,
    pub stats: Vec<(String, Option<f64>)>,
    pub max_price: Option<(f64, String)>,
    pub max_level: Option<u32>,
}

impl Filter {
    fn limits(&self) -> Map<String, Value> {
        let mut out = Map::new();
        if let Some(category) = &self.category {
            out.insert("type_filters".into(), json!({ "filters": { "category": { "option": category } } }));
        }
        if let Some((max, currency)) = &self.max_price {
            out.insert("trade_filters".into(), json!({ "filters": { "price": { "option": currency, "max": max } } }));
        }
        if let Some(level) = self.max_level {
            out.insert("req_filters".into(), json!({ "filters": { "lvl": { "max": level } } }));
        }
        out
    }

    /// A query e o mod do trade que cada filtro virou. `known`: pares id e texto da lista do PoB.
    pub fn query(&self, known: &[(String, String)]) -> Result<(Value, Vec<String>), String> {
        let (mut q, mut filters, mut used) = (Map::new(), Vec::new(), Vec::new());
        for (key, value) in [("name", &self.name), ("type", &self.base)] {
            if let Some(value) = value {
                q.insert(key.into(), json!(value));
            }
        }
        for (text, min) in &self.stats {
            let (id, label) = resolve(known, text).ok_or_else(|| format!("o trade não tem um filtro para \"{text}\""))?;
            filters.push(min.map_or_else(|| json!({ "id": id }), |min| json!({ "id": id, "value": { "min": min } })));
            used.push(min.map_or_else(|| label.clone(), |m| format!("{label} (mínimo {m})")));
        }
        if !filters.is_empty() {
            q.insert("stats".into(), json!([{ "type": "and", "filters": filters }]));
        }
        let limits = self.limits();
        if !limits.is_empty() {
            q.insert("filters".into(), Value::Object(limits));
        }
        Ok((Value::Object(q), used))
    }
}

/// Busca por soma de pesos: cada mod vale o que rende para o personagem, medido pelo `weigh` do calc.lua.
pub fn weighted(weighed: &Value, filter: &Filter) -> Value {
    let filters: Vec<Value> = weighed["mods"]
        .as_array()
        .into_iter()
        .flatten()
        .take(MAX_WEIGHTS)
        .map(|m| json!({ "id": m["id"], "value": { "weight": round2(m["weight"].as_f64().unwrap_or(0.0)) } }))
        .collect();
    let mut limits = Filter { category: weighed["category"].as_str().map(str::to_string), ..filter.clone() }.limits();
    limits["type_filters"]["filters"]["rarity"] = json!({ "option": "nonunique" });
    let least = round2((weighed["current"].as_f64().unwrap_or(0.0) * 0.5).max(0.0));
    json!({ "filters": limits, "stats": [{ "type": "weight", "value": { "min": least }, "filters": filters }] })
}

fn round2(n: f64) -> f64 {
    (n * 100.0).round() / 100.0
}

fn words(text: &str) -> Vec<String> {
    let skip = |w: &str| w.len() < 2 || matches!(w, "to" | "of" | "total" | "the");
    text.to_lowercase().split(|c: char| !c.is_alphabetic()).filter(|w| !skip(w)).map(str::to_string).collect()
}

/// O filtro com todas as palavras pedidas e o mínimo de palavras a mais; em empate, o pseudo, que soma as fontes.
fn resolve<'a>(known: &'a [(String, String)], text: &str) -> Option<&'a (String, String)> {
    let asked = words(text);
    let rank = |id: &str| ["pseudo.", "explicit.", "implicit."].iter().position(|p| id.starts_with(p)).unwrap_or(3);
    known
        .iter()
        .filter_map(|entry| {
            let has = words(&entry.1);
            let fits = !asked.is_empty() && asked.iter().all(|w| has.contains(w));
            fits.then(|| ((has.len().saturating_sub(asked.len()), rank(&entry.0)), entry))
        })
        .min_by_key(|(score, _)| *score)
        .map(|(_, entry)| entry)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Read;

    fn known() -> Vec<(String, String)> {
        [
            ("explicit.a", "#% increased Movement Speed"),
            ("pseudo.b", "#% increased Movement Speed"),
            ("explicit.c", "Monsters have #% increased Attack, Cast and Movement Speed"),
            ("pseudo.d", "+#% total to Cold Resistance"),
        ]
        .map(|(a, b)| (a.to_string(), b.to_string()))
        .to_vec()
    }

    fn unpack(link: &str) -> Value {
        let packed = URL_SAFE_NO_PAD.decode(link.rsplit('/').next().unwrap()).unwrap();
        let mut text = String::new();
        flate2::read::GzDecoder::new(&packed[..]).read_to_string(&mut text).unwrap();
        serde_json::from_str(&text).unwrap()
    }

    #[test]
    fn free_text_finds_the_plainest_stat() {
        let known = known();
        assert_eq!(resolve(&known, "movement speed").unwrap().0, "pseudo.b");
        assert_eq!(resolve(&known, "+30% to Cold Resistance").unwrap().0, "pseudo.d");
        assert!(resolve(&known, "chance to block").is_none());
    }

    #[test]
    fn link_carries_the_whole_query() {
        let filter = Filter { category: Some("armour.boots".into()), stats: vec![("cold resistance".into(), Some(30.0))], max_price: Some((5.0, "chaos".into())), ..Filter::default() };
        let (query, used) = filter.query(&known()).unwrap();
        let sent = unpack(&link("Minha Liga", &query));
        assert_eq!(sent["status"]["option"], "securable");
        assert_eq!(sent["stats"][0]["filters"][0], json!({ "id": "pseudo.d", "value": { "min": 30.0 } }));
        assert_eq!(sent["filters"]["trade_filters"]["filters"]["price"]["max"], 5.0);
        assert_eq!(used, ["+#% total to Cold Resistance (mínimo 30)"]);
        assert!(Filter { stats: vec![("nada disso".into(), None)], ..Filter::default() }.query(&known()).is_err());
    }

    #[test]
    fn weights_become_one_search() {
        let mods: Vec<Value> = (0..50).map(|i| json!({ "id": format!("explicit.{i}"), "weight": 2.3456 })).collect();
        let q = weighted(&json!({ "category": "armour.boots", "mods": mods, "current": 100.0 }), &Filter::default());
        assert_eq!(q["stats"][0]["filters"].as_array().unwrap().len(), MAX_WEIGHTS);
        assert_eq!(q["stats"][0]["filters"][0]["value"]["weight"], 2.35);
        assert_eq!(q["stats"][0]["value"]["min"], 50.0);
        assert_eq!(q["filters"]["type_filters"]["filters"]["category"]["option"], "armour.boots");
        assert!(link(LEAGUE, &q).len() < 2000, "o Windows corta endereços longos");
    }
}
