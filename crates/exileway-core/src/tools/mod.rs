//! Tools shared by the app, the assistant and the command line. They only read: none of them changes the build.

mod schemas;

use crate::root::read_json;
use crate::{craft, planner, prices, Error, Result, Root, Settings};
use exileway_pob::{single, Character, Engine, Goal, Item, LookupKind, Rejection, Scenario};
use exileway_trade::{search_link, Currency, Filter, Price, Stat, StatFilter, Weight, DEFAULT_LEAGUE};
use serde::de::DeserializeOwned;
use serde::Deserialize;
use serde_json::{json, Map, Value};
use std::path::Path;

pub use schemas::schemas;

const COMPARED: [&str; 16] = [
    "CombinedDPS",
    "AverageDamage",
    "Speed",
    "CritChance",
    "Life",
    "EnergyShield",
    "Mana",
    "TotalEHP",
    "FireResist",
    "ColdResist",
    "LightningResist",
    "ChaosResist",
    "SpiritUnreserved",
    "Str",
    "Dex",
    "Int",
];
const LISTED_MODS: usize = 12;
const LOOKUP_LIMIT: u64 = 8;
const LOOKUP_MAX: u64 = 30;
const MARKET_LIMIT: usize = 20;

#[derive(Debug, Deserialize)]
struct ItemInSlot {
    slot: String,
    text: String,
}

#[derive(Debug, Deserialize)]
struct Swap {
    from: String,
    to: String,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct SimulateArgs {
    mods: Vec<String>,
    items: Vec<ItemInSlot>,
    gem_level: Option<u32>,
    level: Option<u32>,
    swap_support: Option<Swap>,
    low_life: bool,
}

/// Enemy of a fight, with the resistances and armour that Path of Building gives it.
#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "snake_case")]
enum Enemy {
    Map,
    MapBoss,
    #[default]
    Pinnacle,
    Uber,
}

impl Enemy {
    const ALL: [&str; 4] = ["map", "map_boss", "pinnacle", "uber"];

    /// Name of the option in Path of Building.
    fn option(self) -> &'static str {
        match self {
            Enemy::Map => "None",
            Enemy::MapBoss => "Boss",
            Enemy::Pinnacle => "Pinnacle",
            Enemy::Uber => "Uber",
        }
    }
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct FightArgs {
    enemy: Enemy,
    /// Distance to the enemy, with 10 units per metre.
    distance: Option<u32>,
    /// Conditions that the player keeps up, by id: true or an amount. Without it, the ones set in Path of Building.
    active: Option<Map<String, Value>>,
    /// Also measures what the conditions are worth: true for all, which takes seconds, or a list of ids.
    measure: Value,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct MarketArgs {
    text: String,
    kind: Option<String>,
    limit: Option<usize>,
}

#[derive(Debug, Deserialize)]
struct UpgradeArgs {
    slot: String,
    #[serde(default)]
    goal: Option<Goal>,
    #[serde(flatten)]
    search: SearchArgs,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
struct SearchArgs {
    category: Option<String>,
    name: Option<String>,
    base: Option<String>,
    stats: Vec<StatArgs>,
    max_price: Option<f64>,
    currency: Option<Currency>,
    max_level: Option<u32>,
}

#[derive(Debug, Deserialize)]
struct StatArgs {
    text: String,
    min: Option<f64>,
}

#[derive(Debug, Deserialize)]
struct RateArgs {
    items: Vec<String>,
    goal: Option<Goal>,
    slot: Option<String>,
    /// Adds the runes and the origin and tier of each mod; only the screens ask for it.
    #[serde(default)]
    detail: bool,
}

#[derive(Debug, Deserialize)]
struct CraftArgs {
    text: String,
}

#[derive(Debug, Deserialize)]
struct LookupArgs {
    text: String,
    kind: Option<LookupKind>,
    limit: Option<u64>,
}

/// Mods weighed by the engine for one slot.
#[derive(Debug, Deserialize)]
struct Weighed {
    category: String,
    base: String,
    current: f64,
    mods: Vec<WeighedMod>,
}

#[derive(Debug, Deserialize)]
struct WeighedMod {
    text: String,
    value: f64,
    gain: f64,
    #[serde(flatten)]
    weight: Weight,
}

impl From<SearchArgs> for Filter {
    fn from(args: SearchArgs) -> Self {
        let currency = args.currency.unwrap_or_default();
        Filter {
            category: filled(args.category),
            name: filled(args.name),
            base: filled(args.base),
            stats: args.stats.into_iter().map(|s| StatFilter { text: s.text, min: s.min }).collect(),
            max_price: args.max_price.map(|max| Price { max, currency }),
            max_level: args.max_level,
        }
    }
}

fn filled(text: Option<String>) -> Option<String> {
    text.map(|t| t.trim().to_string()).filter(|t| !t.is_empty())
}

fn parse<T: DeserializeOwned>(args: &Value) -> Result<T> {
    T::deserialize(args).map_err(|e| Error::InvalidArgument { name: "arguments", reason: e.to_string() })
}

fn pick(v: &Value, keys: &[&str]) -> Value {
    Value::Object(keys.iter().filter(|k| !v[**k].is_null()).map(|k| (k.to_string(), v[*k].clone())).collect())
}

fn round1(n: f64) -> f64 {
    (n * 10.0).round() / 10.0
}

/// Stats that changed, with both values and the difference in percent.
fn changes(before: &Value, after: &Value) -> Map<String, Value> {
    let change = |key: &&str| {
        let (a, b) = (before[*key].as_f64()?, after[*key].as_f64()?);
        let percent = (a != 0.0).then(|| round1((b / a - 1.0) * 100.0));
        ((a - b).abs() > 1e-6).then(|| (key.to_string(), json!({ "before": a, "after": b, "percent": percent })))
    };
    COMPARED.iter().filter_map(change).collect()
}

fn number(v: &Value, key: &str) -> f64 {
    v[key].as_f64().unwrap_or(0.0)
}

/// Damage per second over a whole life bar, when the last `threshold` of it takes the damage of the end of the fight.
fn average_dps(opening: f64, finish: f64, threshold: f64) -> f64 {
    if opening <= 0.0 || finish <= 0.0 {
        return 0.0;
    }
    1.0 / ((1.0 - threshold) / opening + threshold / finish)
}

/// Prices of the exchange in the league of the active character. It never waits for the engine.
///
/// # Errors
///
/// Fails when the arguments are wrong, there is no build, or there are no prices.
pub fn market_prices(root: &Root, args: &Value) -> Result<Value> {
    let args: MarketArgs = parse(args)?;
    let league = Character::load(&root.active_build()?)?.league;
    let league = league.as_deref().unwrap_or(DEFAULT_LEAGUE);
    let mut prices = prices::load(root, league).ok_or_else(|| Error::NoPrices(league.into()))?;
    let wanted = args.text.trim().to_lowercase();
    prices.quotes.retain(|q| q.name.to_lowercase().contains(&wanted) && args.kind.as_ref().is_none_or(|kind| *kind == q.kind));
    prices.quotes.sort_by(|a, b| b.divine.total_cmp(&a.divine));
    let total = prices.quotes.len();
    prices.quotes.truncate(args.limit.unwrap_or(MARKET_LIMIT));
    Ok(json!({
        "league": prices.league, "at": prices.at, "exalted": prices.exalted, "chaos": prices.chaos, "total": total,
        "items": prices.quotes,
    }))
}

/// The tools and the engine they keep running.
#[derive(Debug)]
pub struct Tools {
    root: Root,
    engine: Option<Engine>,
    stats: Vec<Stat>,
}

impl Tools {
    /// Prepares the tools; the engine starts on the first use.
    pub fn new(root: Root) -> Self {
        Tools { root, engine: None, stats: Vec::new() }
    }

    /// Folder the tools work on.
    pub fn root(&self) -> &Root {
        &self.root
    }

    /// Runs engine jobs on the active build, one result per job.
    ///
    /// # Errors
    ///
    /// Fails when there is no build or the engine stops; the next call starts a new engine.
    pub fn calc(&mut self, jobs: &[Value]) -> Result<Vec<Value>> {
        let build = self.root.active_build()?;
        self.ask(&build, json!({ "jobs": jobs }))
    }

    /// Runs a tool by name, with the arguments described in [`schemas`].
    ///
    /// # Errors
    ///
    /// Fails when the tool or its arguments are unknown, or when it has nothing to answer.
    pub fn call(&mut self, name: &str, args: &Value) -> Result<Value> {
        if name == "followed_build" {
            return self.followed_build(args);
        }
        if name == "market_prices" {
            return market_prices(&self.root, args);
        }
        if name == "next_steps" {
            return self.next_steps();
        }
        let build = self.root.active_build()?;
        match name {
            "character" => self.character(&build),
            // The card with the title belongs to whoever shows the answer; here it is one more measurement.
            "simulate" | "suggest_change" => self.simulate(&build, parse(args)?),
            "fight_damage" => self.fight_damage(&build, &parse(args)?),
            "find_upgrades" => self.find_upgrades(&build, parse(args)?),
            "trade_link" => self.trade_link(&build, parse::<SearchArgs>(args)?.into()),
            "rate_items" => self.rate_items(&build, &parse(args)?),
            "craft_route" => self.craft_route(&build, &parse(args)?),
            "lookup" => self.lookup(&build, &parse(args)?),
            _ => Err(Error::UnknownTool(name.into())),
        }
    }

    // The engine only goes back after answering, so one that died is replaced on the next call.
    fn ask(&mut self, build: &Path, request: Value) -> Result<Vec<Value>> {
        let mut engine = match self.engine.take() {
            Some(engine) => engine,
            None => Engine::start(self.root.as_path())?,
        };
        let answer = engine.ask(build, request)?;
        self.engine = Some(engine);
        Ok(answer)
    }

    fn ask_one(&mut self, build: &Path, request: Value) -> Result<Value> {
        Ok(single(self.ask(build, request)?)?)
    }

    fn known_stats(&mut self, build: &Path) -> Result<&[Stat]> {
        if self.stats.is_empty() {
            let answer = self.ask_one(build, json!({ "trade_stats": true }))?;
            let pairs = answer["stats"].as_array().into_iter().flatten();
            self.stats = pairs.filter_map(|p| Some(Stat { id: p[0].as_str()?.into(), text: p[1].as_str()?.into() })).collect();
        }
        Ok(&self.stats)
    }

    fn character(&mut self, build: &Path) -> Result<Value> {
        let character = Character::load(build).map_err(Error::from)?;
        let mut stats = self.ask_one(build, json!({ "jobs": [{ "name": "base" }] }))?;
        if let Some(stats) = stats.as_object_mut() {
            stats.retain(|key, _| !matches!(key.as_str(), "name" | "supports" | "skill"));
        }
        let gear: Map<String, Value> = character
            .gear
            .iter()
            .map(|(slot, text)| (slot.clone(), pick(&json!(Item::parse(text)), &["rarity", "name", "base", "implicits", "mods"])))
            .collect();
        Ok(json!({
            "class": character.class, "ascendancy": character.ascendancy, "level": character.level, "league": character.league,
            "main_skill": character.groups.get(character.main_group.saturating_sub(1)), "stats": stats, "gear": gear,
            "skills": character.groups,
        }))
    }

    fn simulate(&mut self, build: &Path, args: SimulateArgs) -> Result<Value> {
        let character = Character::load(build)?;
        let scenario = Scenario {
            mods: args.mods,
            items: args.items.into_iter().map(|i| (i.slot, i.text)).collect(),
            gem_level: args.gem_level,
            level: args.level,
            swap: args.swap_support.map(|s| (s.from, s.to)),
        };
        if let Some((from, _)) = &scenario.swap {
            if !character.main_gems()?.iter().any(|g| g.name == *from) {
                return Err(Error::SupportNotSocketed(from.clone()));
            }
        }
        let mut job = scenario.to_job("scenario", &character)?;
        if args.low_life {
            job["config"] = json!({ "conditionLowLife": true });
        }
        let results = self.ask(build, json!({ "jobs": [{ "name": "base" }, job] }))?;
        let [before, after] = &results[..] else { return Err(Error::MissingResult("scenario".into())) };
        if let Some(rejection) = Rejection::from_result(after) {
            return Err(exileway_pob::Error::Rejected(rejection).into());
        }
        Ok(json!({
            "changes": changes(before, after), "attributes": pick(after, &["Str", "Dex", "Int"]),
            "required": pick(after, &["ReqStr", "ReqDex", "ReqInt"]), "supports": after["supports"],
        }))
    }

    fn fight_damage(&mut self, build: &Path, args: &FightArgs) -> Result<Value> {
        let request = json!({
            "enemy": args.enemy.option(), "distance": args.distance, "active": args.active, "measure": args.measure,
        });
        let mut fight = self.ask_one(build, json!({ "fight": request }))?;
        let average = average_dps(number(&fight, "opening"), number(&fight, "finish"), number(&fight, "threshold"));
        fight["average"] = json!(average);
        if let Some(fight) = fight.as_object_mut() {
            fight.remove("name");
        }
        Ok(fight)
    }

    fn find_upgrades(&mut self, build: &Path, args: UpgradeArgs) -> Result<Value> {
        let league = Character::load(build)?.league;
        let filter = Filter::from(args.search);
        let request = json!({ "weigh": { "slot": args.slot, "goal": args.goal, "base": filter.base } });
        let answer = self.ask_one(build, request)?;
        let weighed = Weighed::deserialize(&answer).map_err(exileway_pob::Error::from)?;
        if weighed.mods.is_empty() {
            return Err(Error::NoUsefulMods(args.slot));
        }
        let best = weighed.mods.iter().take(LISTED_MODS);
        let best: Vec<Value> = best.map(|m| json!({ "text": m.text, "typical_value": m.value, "gain_percent": round1(m.gain) })).collect();
        let weights: Vec<Weight> = weighed.mods.into_iter().map(|m| m.weight).collect();
        let query = Filter { category: Some(weighed.category.clone()), ..filter }.to_weighted_query(&weights, weighed.current);
        Ok(json!({
            "category": weighed.category, "base": weighed.base, "best_mods": best,
            "link": search_link(league.as_deref().unwrap_or(DEFAULT_LEAGUE), &query),
            "how_to": "Open the link and click Sum to order by what helps most. Copy the candidates with the copy button of the trade site \
                and paste them here, or in Compare items, to measure them in Path of Building.",
        }))
    }

    fn trade_link(&mut self, build: &Path, filter: Filter) -> Result<Value> {
        let league = Character::load(build)?.league;
        let (query, used) = filter.to_query(self.known_stats(build)?)?;
        if query.as_object().is_none_or(Map::is_empty) {
            return Err(Error::InvalidArgument { name: "filters", reason: "give at least one filter".into() });
        }
        Ok(json!({ "link": search_link(league.as_deref().unwrap_or(DEFAULT_LEAGUE), &query), "filters": used }))
    }

    fn rate_items(&mut self, build: &Path, args: &RateArgs) -> Result<Value> {
        let rated =
            self.ask_one(build, json!({ "rate": { "items": args.items, "goal": args.goal, "slot": args.slot, "detail": args.detail } }))?;
        let mut items: Vec<Value> = rated["items"].as_array().cloned().unwrap_or_default();
        for (index, item) in items.iter_mut().enumerate() {
            item["index"] = json!(index);
        }
        let score = |v: &Value| v["score"].as_f64().unwrap_or(f64::NEG_INFINITY);
        items.sort_by(|a, b| score(b).total_cmp(&score(a)));
        Ok(json!({ "dps": rated["dps"], "items": items }))
    }

    fn craft_route(&mut self, build: &Path, args: &CraftArgs) -> Result<Value> {
        let league = Character::load(build)?.league;
        let league = league.as_deref().unwrap_or(DEFAULT_LEAGUE);
        let answer = self.ask_one(build, json!({ "craft": { "text": args.text } }))?;
        Ok(craft::advise(&answer, prices::load(&self.root, league).as_ref()))
    }

    fn lookup(&mut self, build: &Path, args: &LookupArgs) -> Result<Value> {
        if args.text.trim().is_empty() {
            return Err(Error::InvalidArgument { name: "text", reason: "say what to look for".into() });
        }
        let limit = args.limit.unwrap_or(LOOKUP_LIMIT).min(LOOKUP_MAX);
        let answer = self.ask_one(build, json!({ "search": { "text": args.text.trim(), "kind": args.kind, "limit": limit } }))?;
        Ok(pick(&answer, &["total", "found"]))
    }

    fn next_steps(&self) -> Result<Value> {
        let path = self.root.ui().join("data.json");
        if !path.exists() {
            return Err(Error::NotCollected);
        }
        let mut steps = pick(&read_json(&path)?, &["actions", "combined", "swaps", "caveats"]);
        for action in steps["actions"].as_array_mut().into_iter().flatten().filter_map(Value::as_object_mut) {
            action.remove("apply");
        }
        Ok(steps)
    }

    fn followed_build(&self, args: &Value) -> Result<Value> {
        let chosen = Settings::load(&self.root).plan;
        let character = self.root.active_build().and_then(|b| Ok(Character::load(&b)?));
        let key = character.ok().and_then(|c| planner::ascendancy_key(&self.root, &c.ascendancy)).unwrap_or_default();
        let plan = planner::followed(planner::plans(), chosen.as_deref(), &key).ok_or(Error::NoPlan)?;
        let stages: Vec<&str> = plan.stages.iter().map(|s| s.name.as_str()).collect();
        let Some(wanted) = args["stage"].as_str().map(str::trim).filter(|s| !s.is_empty()) else {
            return Ok(json!({ "title": plan.title, "author": plan.author, "link": plan.link, "stages": stages }));
        };
        let stage = plan.stages.iter().find(|s| s.name.eq_ignore_ascii_case(wanted));
        let stage = stage.ok_or_else(|| Error::UnknownStage(stages.join(", ")))?;
        Ok(json!({
            "stage": stage.name, "skills": stage.plan["skills"], "items": stage.plan["inventory_slots"],
            "passive_points": stage.passives().len(),
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn arguments_outside_the_closed_sets_are_refused() {
        assert!(parse::<UpgradeArgs>(&json!({ "slot": "Boots", "goal": "speed" })).is_err());
        assert!(parse::<LookupArgs>(&json!({ "text": "x", "kind": null })).unwrap().kind.is_none());
        let args: UpgradeArgs = parse(&json!({ "slot": "Boots", "max_price": 5, "currency": "divine" })).unwrap();
        assert_eq!(Filter::from(args.search).max_price, Some(Price { max: 5.0, currency: Currency::Divine }));
    }

    #[test]
    fn average_weighs_the_time_of_each_part() {
        assert_eq!(average_dps(100.0, 100.0, 0.35), 100.0);
        // 50 of life at 100 per second and 50 at 200: 0.75 s for 100 of life
        assert!((average_dps(100.0, 200.0, 0.5) - 133.333).abs() < 0.01);
        assert_eq!(average_dps(0.0, 10.0, 0.35), 0.0);
    }

    #[test]
    fn changes_skip_what_stayed_the_same() {
        let changed = changes(&json!({ "Life": 100, "Mana": 5 }), &json!({ "Life": 110, "Mana": 5 }));
        assert_eq!(Value::Object(changed), json!({ "Life": { "before": 100.0, "after": 110.0, "percent": 10.0 } }));
    }
}
