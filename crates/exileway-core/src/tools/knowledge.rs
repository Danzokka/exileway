//! O que a pessoa guardou no app, para quem responde perguntas. Só leitura, e cada tipo pode ser desligado.

use super::{describe_plan, parse};
use crate::{history, library, prices, stash, Error, Result, Root};
use exileway_pob::Character;
use exileway_trade::DEFAULT_LEAGUE;
use serde::Deserialize;
use serde_json::{json, Value};
use std::cmp::Reverse;

pub(super) const STASH: &str = "stash";
pub(super) const BUILDS: &str = "saved_builds";
pub(super) const HISTORY: &str = "character_history";
/// Sem ferramenta própria: os desejos só aparecem nos pontos de um patch.
pub(super) const WISHES: &str = "wishlist";
const STASH_ITEMS: usize = 30;
const BUILDS_LISTED: usize = 20;
const VERSIONS: usize = 20;
pub(super) const MOST: usize = 100;

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct ListArgs {
    text: String,
    limit: Option<usize>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct BuildArgs {
    id: String,
    stage: String,
}

/// O dado que a ferramenta mostra, como fica escrito nas configurações; nada quando ela não lê o que a pessoa guardou.
pub(super) fn kind_of(tool: &str) -> Option<&'static str> {
    match tool {
        STASH => Some(STASH),
        // A build seguida é uma das guardadas: deixá-la de fora abriria outro caminho para o mesmo dado.
        BUILDS | "followed_build" => Some(BUILDS),
        HISTORY => Some(HISTORY),
        _ => None,
    }
}

/// Data em UTC no formato ISO 8601, porque o modelo erra a conta com milissegundos.
pub(super) fn iso(ms: u64) -> String {
    let (days, minutes) = (ms / 86_400_000, ms / 60_000 % 1440);
    // Dias para data civil, com o ano começando em março para o dia bissexto ficar no fim.
    let z = days + 719_468;
    let (era, day_of_era) = (z / 146_097, z % 146_097);
    let year = (day_of_era - day_of_era / 1460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year + year / 4 - year / 100);
    let shifted = (5 * day_of_year + 2) / 153;
    let (day, month) = (day_of_year - (153 * shifted + 2) / 5 + 1, if shifted < 10 { shifted + 3 } else { shifted - 9 });
    let year = year + era * 400 + u64::from(month <= 2);
    format!("{year}-{month:02}-{day:02}T{:02}:{:02}Z", minutes / 60, minutes % 60)
}

fn round(n: f64) -> f64 {
    (n * 10_000.0).round() / 10_000.0
}

pub(super) fn nothing(how_to: &str) -> Value {
    json!({ "empty": true, "how_to": how_to })
}

pub(super) fn stash(root: &Root, args: &Value) -> Result<Value> {
    let args: ListArgs = parse(args)?;
    let kept = stash::open(root, None)?;
    if kept.piles.is_empty() {
        return Ok(nothing(
            "Nothing was counted yet. In the ExileWay app, open Stash and choose Ler uma aba to read a whole tab from a picture, add an item \
            by hand with Somar um item, or point at a pile in the game and press the item shortcut (Alt+X unless changed in Configurações).",
        ));
    }
    let league = root.active_build().and_then(|build| Ok(Character::load(&build)?.league)).ok();
    let prices = league.and_then(|league| prices::load(root, league.as_deref().unwrap_or(DEFAULT_LEAGUE)));
    let worth = |name: &str, count: u64| Some(prices.as_ref()?.divine.get(name)? * count as f64);
    let mut piles: Vec<(&String, u64, Option<f64>)> = kept.piles.iter().map(|(name, &n)| (name, n, worth(name, n))).collect();
    let total: f64 = piles.iter().filter_map(|p| p.2).sum();
    let (kinds, unpriced) = (piles.len(), piles.iter().filter(|p| p.2.is_none()).count());
    piles.sort_by(|a, b| b.2.unwrap_or(-1.0).total_cmp(&a.2.unwrap_or(-1.0)));
    let wanted = args.text.trim().to_lowercase();
    piles.retain(|p| p.0.to_lowercase().contains(&wanted));
    let found = piles.len();
    let shown = piles.into_iter().take(args.limit.unwrap_or(STASH_ITEMS).min(MOST));
    let items: Vec<Value> = shown.map(|(name, n, worth)| json!({ "name": name, "count": n, "worth_divine": worth.map(round) })).collect();
    Ok(json!({
        "date": kept.at.map(iso), "league_of_prices": prices.as_ref().map(|p| &p.league), "date_of_prices": prices.as_ref().map(|p| iso(p.at * 1000)),
        "worth_divine": prices.as_ref().map(|_| round(total)), "worth_exalted": prices.as_ref().map(|p| round(total * p.exalted)),
        "kinds": kinds, "kinds_without_price": unpriced, "found": found, "items": items,
    }))
}

pub(super) fn saved_builds(root: &Root, args: &Value) -> Result<Value> {
    let args: BuildArgs = parse(args)?;
    let builds = library::list(root);
    if !args.id.trim().is_empty() {
        let build = builds.iter().find(|b| b.plan.id == args.id.trim()).ok_or_else(|| Error::BuildNotFound(args.id.clone()))?;
        let mut found = describe_plan(&build.plan, &args.stage)?;
        found["date"] = json!(iso(build.plan.modified));
        return Ok(found);
    }
    if builds.is_empty() {
        return Ok(nothing(
            "No saved builds yet. In the ExileWay app, open Builds guardados and add one from .build files of the game planner, or from a Path of \
            Building code or link.",
        ));
    }
    let row = |b: &library::Reference| {
        json!({
            "id": b.plan.id, "title": b.plan.title, "author": b.plan.author, "ascendancy": b.plan.ascendancy, "date": iso(b.plan.modified),
            "stages": b.stages.iter().map(|s| &s.name).collect::<Vec<_>>(),
        })
    };
    Ok(json!({ "total": builds.len(), "builds": builds.iter().take(BUILDS_LISTED).map(row).collect::<Vec<_>>() }))
}

pub(super) fn character_history(root: &Root, args: &Value) -> Result<Value> {
    let args: ListArgs = parse(args)?;
    let mut versions = history::kept(root)?;
    versions.sort_by_key(|v| Reverse(v["at"].as_u64()));
    let Some(newest) = versions.first().and_then(|v| v["at"].as_u64()) else {
        return Ok(nothing(
            "No version was kept yet. Every save in Path of Building that changes the character becomes one, as soon as the ExileWay app is \
            open and measures it.",
        ));
    };
    let row =
        |v: &Value| json!({ "date": v["at"].as_u64().map(iso), "level": v["level"], "stats": v["stats"], "comparable": v["comparable"] });
    let shown = versions.iter().take(args.limit.unwrap_or(VERSIONS).min(MOST));
    let build = root.active_build()?;
    Ok(json!({
        "character": build.file_stem().map(|name| name.to_string_lossy()), "date": iso(newest), "total": versions.len(),
        "versions": shown.map(row).collect::<Vec<_>>(),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dates_cover_leap_days_and_the_turn_of_the_year() {
        let at = |seconds: u64| iso(seconds * 1000);
        assert_eq!(
            [at(0), at(951_825_540), at(1_709_208_000), at(1_798_761_599)],
            ["1970-01-01T00:00Z", "2000-02-29T11:59Z", "2024-02-29T12:00Z", "2026-12-31T23:59Z"]
        );
    }
}
