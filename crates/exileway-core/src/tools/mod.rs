//! Tools shared by the app, the assistant and the command line. They only read: none of them changes the build.

mod fight;
mod hit;
mod knowledge;
mod patch;
mod schemas;
pub mod video;

use crate::item_set::{combine, together, Candidate};
use crate::root::read_json;
use crate::{craft, planner, prices, Error, Result, Root, Settings};
use exileway_pob::{single, Character, Engine, Goal, Item, LookupKind, Rejection, Scenario};
use exileway_trade::{search_link, Attributes, Currency, Filter, ModFilter, Price, Stat, StatFilter, Weight, DEFAULT_LEAGUE};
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
/// Uma busca com todos os mods de uma peça perfeita não acha nada à venda.
const MOST_ASKED_MODS: usize = 4;
/// Cada conjunto recarrega o personagem, então a procura tem fim.
const SET_TRIES: usize = 30;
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
    min_price: Option<f64>,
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
struct SetArgs {
    items: Vec<PricedItem>,
    /// Sem orçamento, mede todas as peças juntas.
    budget: Option<f64>,
    goal: Option<Goal>,
}

#[derive(Debug, Deserialize)]
struct PricedItem {
    text: String,
    price: Option<f64>,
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

/// A melhor peça de um espaço e as versões mais simples dela.
#[derive(Debug, Deserialize)]
struct Ladder {
    slot: String,
    category: String,
    base: String,
    attributes: Attributes,
    /// Vazio quando não há peça no espaço.
    worn: Option<Value>,
    today: Measure,
    steps: Vec<LadderStep>,
}

#[derive(Debug, Clone, Copy, Deserialize)]
struct Measure {
    dps: f64,
    ehp: f64,
}

#[derive(Debug, Deserialize)]
struct LadderStep {
    text: String,
    mods: Vec<String>,
    tiers: Vec<u32>,
    filters: Vec<ModFilter>,
    missing: Value,
    #[serde(flatten)]
    measure: Measure,
}

/// Mods weighed by the engine for one slot.
#[derive(Debug, Deserialize)]
struct Weighed {
    slot: String,
    category: String,
    base: String,
    attributes: Attributes,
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
            price: (args.min_price.or(args.max_price).is_some()).then_some(Price { min: args.min_price, max: args.max_price, currency }),
            max_level: args.max_level,
            attributes: None,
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

/// Os dados da pessoa que podem ser desligados para o assistente.
pub(crate) const SHARED_KINDS: [&str; 4] = [knowledge::STASH, knowledge::BUILDS, knowledge::HISTORY, knowledge::WISHES];

/// As ferramentas que o assistente recebe: [`schemas`] sem as dos dados que a pessoa desligou.
pub fn available(root: &Root) -> Vec<Value> {
    let shared =
        |tool: &Value| knowledge::kind_of(tool["name"].as_str().unwrap_or_default()).is_none_or(|kind| Settings::shares(root, kind));
    schemas().into_iter().filter(shared).collect()
}

/// Título e etapas de um guia, ou uma etapa inteira.
fn describe_plan(plan: &planner::Plan, stage: &str) -> Result<Value> {
    let stages: Vec<&str> = plan.stages.iter().map(|s| s.name.as_str()).collect();
    let wanted = stage.trim();
    if wanted.is_empty() {
        return Ok(json!({ "title": plan.title, "author": plan.author, "link": plan.link, "stages": stages }));
    }
    let stage = plan.stages.iter().find(|s| s.name.eq_ignore_ascii_case(wanted));
    let stage = stage.ok_or_else(|| Error::UnknownStage(stages.join(", ")))?;
    Ok(json!({
        "stage": stage.name, "skills": stage.plan["skills"], "items": stage.plan["inventory_slots"],
        "passive_points": stage.passives().len(),
    }))
}

/// The tools and the engine they keep running.
#[derive(Debug)]
pub struct Tools {
    root: Root,
    /// O build medido no lugar do que está em uso.
    build: Option<String>,
    engine: Option<Engine>,
    stats: Vec<Stat>,
    fights: fight::Cache,
}

impl Tools {
    /// Prepares the tools; the engine starts on the first use.
    pub fn new(root: Root) -> Self {
        Tools { root, build: None, engine: None, stats: Vec::new(), fights: fight::Cache::default() }
    }

    /// Mede este build, sem trocar o que está em uso.
    #[must_use]
    pub fn on_build(self, name: Option<&str>) -> Self {
        Tools { build: name.map(str::to_string), ..self }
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

    /// Mede um arquivo guardado do build `name`, com a skill principal escolhida para ele.
    pub(crate) fn measure(&mut self, file: &Path, name: &str) -> Result<Value> {
        let main = self.root.character_as(file, name)?.main_group;
        self.ask_one(file, json!({ "jobs": [{ "name": "base" }], "main": main }))
    }

    /// Runs a tool by name, with the arguments described in [`schemas`].
    ///
    /// # Errors
    ///
    /// Fails when the tool or its arguments are unknown, or when it has nothing to answer.
    pub fn call(&mut self, name: &str, args: &Value) -> Result<Value> {
        if let Some(kind) = knowledge::kind_of(name).filter(|kind| !Settings::shares(&self.root, kind)) {
            return Err(Error::NotShared(kind));
        }
        match name {
            knowledge::STASH => return knowledge::stash(&self.root, args),
            knowledge::BUILDS => return knowledge::saved_builds(&self.root, args),
            knowledge::HISTORY => return knowledge::character_history(&self.root, args),
            patch::NOTES => return patch::notes(&self.root),
            patch::POINT => return patch::point(&self.root, args),
            _ => {}
        }
        if name == "followed_build" {
            return self.followed_build(args);
        }
        if name == "market_prices" {
            return market_prices(&self.root, args);
        }
        if name == "next_steps" {
            return self.next_steps();
        }
        let build = self.build.as_ref().map_or_else(|| self.root.active_build(), |name| self.root.find_build(name))?;
        match name {
            "character" => self.character(&build),
            // The card with the title belongs to whoever shows the answer; here it is one more measurement.
            "simulate" | "suggest_change" => self.simulate(&build, parse(args)?),
            "fight_damage" => self.fight_damage(&build, &parse(args)?),
            hit::NAME => self.explain_hit(&build, &parse(args)?),
            "find_upgrades" => self.find_upgrades(&build, parse(args)?),
            "best_piece" => self.best_piece(&build, parse(args)?),
            "trade_link" => self.trade_link(&build, parse::<SearchArgs>(args)?.into()),
            "measure_set" => self.measure_set(&build, parse(args)?),
            "rate_items" => self.rate_items(&build, &parse(args)?),
            "craft_route" => self.craft_route(&build, &parse(args)?),
            "lookup" => self.lookup(&build, &parse(args)?),
            _ => Err(Error::UnknownTool(name.into())),
        }
    }

    /// Mede um item em outro personagem, sem trocar o que está em uso; a resposta é a de `rate_items`.
    ///
    /// # Errors
    ///
    /// Falha quando o build não existe ou o motor para.
    pub fn rate_for(&mut self, name: &str, text: &str) -> Result<Value> {
        let build = self.root.find_build(name)?;
        self.rate_items(&build, &RateArgs { items: vec![text.into()], goal: None, slot: None, detail: false })
    }

    // The engine only goes back after answering, so one that died is replaced on the next call.
    fn ask(&mut self, build: &Path, mut request: Value) -> Result<Vec<Value>> {
        if request["main"].is_null() {
            request["main"] = json!(self.root.character(build)?.main_group);
        }
        let mut engine = match self.engine.take() {
            Some(engine) => engine,
            None => Engine::start(self.root.as_path())?,
        };
        let answer = engine.ask(build, request)?;
        self.engine = Some(engine);
        Ok(answer)
    }

    pub(crate) fn ask_one(&mut self, build: &Path, request: Value) -> Result<Value> {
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
        let character = self.root.character(build)?;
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
        let character = self.root.character(build)?;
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

    fn find_upgrades(&mut self, build: &Path, args: UpgradeArgs) -> Result<Value> {
        let character = Character::load(build)?;
        let league = character.league;
        let mut filter = Filter::from(args.search);
        filter.max_level = filter.max_level.or(Some(character.level));
        let request = json!({ "weigh": { "slot": args.slot, "goal": args.goal, "base": filter.base } });
        let answer = self.ask_one(build, request)?;
        let weighed = Weighed::deserialize(&answer).map_err(exileway_pob::Error::from)?;
        if weighed.mods.is_empty() {
            return Err(Error::NoUsefulMods(args.slot));
        }
        let best = weighed.mods.iter().take(LISTED_MODS);
        let best: Vec<Value> =
            best.map(|m| json!({ "id": m.weight.id, "text": m.text, "typical_value": m.value, "gain_percent": round1(m.gain) })).collect();
        let weights: Vec<Weight> = weighed.mods.into_iter().map(|m| m.weight).collect();
        let filter = Filter { category: Some(weighed.category.clone()), attributes: Some(weighed.attributes), ..filter };
        let query = filter.to_weighted_query(&weights, weighed.current, self.known_stats(build)?)?;
        Ok(json!({
            "slot": weighed.slot, "category": weighed.category, "base": weighed.base, "best_mods": best,
            "link": search_link(league.as_deref().unwrap_or(DEFAULT_LEAGUE), &query),
            "how_to": "Open the link and click Sum to order by what helps most. Copy the candidates with the copy button of the trade site \
                and paste them here, or in Compare items, to measure them in Path of Building.",
        }))
    }

    fn best_piece(&mut self, build: &Path, args: UpgradeArgs) -> Result<Value> {
        let character = Character::load(build)?;
        let league = character.league.as_deref().unwrap_or(DEFAULT_LEAGUE);
        let mut filter = Filter::from(args.search);
        filter.max_level = filter.max_level.or(Some(character.level));
        let goal = args.goal.unwrap_or(Goal::Damage);
        let answer = self.ask_one(build, json!({ "ladder": { "slot": args.slot, "goal": goal, "base": filter.base } }))?;
        let ladder = Ladder::deserialize(&answer).map_err(exileway_pob::Error::from)?;
        let Some(ceiling) = ladder.steps.first().map(|s| s.measure) else { return Err(Error::NoUsefulMods(args.slot)) };
        let percent = |now: f64, before: f64| if before > 0.0 { round1((now / before - 1.0) * 100.0) } else { 0.0 };
        // A base não entra na busca: os mods pesam mais, e outra base pode ser mais barata.
        let in_range = Filter { category: Some(ladder.category), base: None, attributes: Some(ladder.attributes), ..filter };
        let any_price = Filter { price: None, ..in_range.clone() };
        let step = |(i, step): (usize, LadderStep)| {
            let least = step.filters.len().min(MOST_ASKED_MODS);
            let search = if i == 0 { &any_price } else { &in_range };
            json!({
                "mods": step.mods, "tiers": step.tiers, "text": step.text, "missing_attributes": step.missing,
                "dps": step.measure.dps.round(), "dps_percent": percent(step.measure.dps, ladder.today.dps),
                "ehp_percent": percent(step.measure.ehp, ladder.today.ehp),
                "dps_lost_to_ceiling_percent": percent(step.measure.dps, ceiling.dps),
                "ehp_lost_to_ceiling_percent": percent(step.measure.ehp, ceiling.ehp),
                "link": search_link(league, &search.to_mods_query(&step.filters, least)),
                "link_asks_for": format!("{least} of {} mods", step.filters.len()),
            })
        };
        Ok(json!({
            "slot": ladder.slot, "goal": goal, "base": ladder.base, "worn": ladder.worn, "dps_today": ladder.today.dps.round(),
            "steps": ladder.steps.into_iter().enumerate().map(step).collect::<Vec<_>>(),
            "assumes": "rolls in the middle of each tier, 20% quality, no runes and no corruption",
            "prices": "unknown: nobody can read listings here. The link of the first step has no price limit, so the player sees there what the \
                ceiling costs; the others use the price range. An item copied from the results can be measured with rate_items.",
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

    fn measure_set(&mut self, build: &Path, args: SetArgs) -> Result<Value> {
        let goal = args.goal.unwrap_or_default();
        let texts: Vec<&str> = args.items.iter().map(|i| i.text.as_str()).collect();
        let rated = self.ask_one(build, json!({ "rate": { "items": texts, "goal": goal, "detail": true } }))?;
        let without_price: Vec<usize> = (0..args.items.len()).filter(|&i| args.budget.is_some() && args.items[i].price.is_none()).collect();
        let mut candidates = Vec::new();
        for (item, fits) in rated["items"].as_array().into_iter().flatten().enumerate() {
            if fits["error"].is_object() && args.budget.is_none() {
                return Err(Error::SetDoesNotFit);
            }
            if without_price.contains(&item) {
                continue;
            }
            for fit in std::iter::once(fits).chain(fits["others"].as_array().into_iter().flatten()) {
                let Some(slot) = fit["slot"].as_str() else { continue };
                let price = args.items[item].price.unwrap_or(0.0);
                candidates.push(Candidate { item, slot: slot.into(), price, gain: number(fit, "score") });
            }
        }
        let before = self.ask_one(build, json!({ "jobs": [{ "name": "base" }] }))?;
        let part = |after: &Value, key| (number(after, key) - number(&before, key)) / number(&before, key).max(1.0);
        let gain = |after: &Value| match goal {
            Goal::Damage => part(after, "CombinedDPS"),
            Goal::Defence => part(after, "TotalEHP"),
            Goal::Balanced => part(after, "CombinedDPS") + part(after, "TotalEHP"),
        };
        let mut measured = Vec::new();
        let mut measure = |set: &[usize]| -> Result<Option<f64>> {
            let items: Map<String, Value> =
                set.iter().map(|&i| (candidates[i].slot.clone(), json!(args.items[candidates[i].item].text))).collect();
            let after = self.ask_one(build, json!({ "jobs": [{ "name": "set", "items": items }] }))?;
            // Uma peça recusada junto das outras não é um conjunto que a pessoa consiga vestir.
            if Rejection::from_result(&after).is_some() {
                return Ok(None);
            }
            let gain = gain(&after);
            measured.push((set.to_vec(), after));
            Ok(Some(gain))
        };
        let set = match args.budget {
            Some(budget) => combine(&candidates, budget, SET_TRIES, measure)?,
            None => {
                let set = together(&candidates).ok_or(Error::SetDoesNotFit)?;
                measure(&set)?.ok_or(Error::SetDoesNotFit)?;
                set
            }
        };
        let after = measured.iter().find(|(tried, _)| *tried == set).map_or(&before, |(_, after)| after);
        let lacking = |stats: &Value, a: &str| (number(stats, &format!("Req{a}")) - number(stats, a)).max(0.0);
        let missing: Map<String, Value> = ["Str", "Dex", "Int"]
            .map(|a| (a.to_string(), json!(if lacking(after, a) > lacking(&before, a) { lacking(after, a) } else { 0.0 })))
            .into_iter()
            .collect();
        let pieces: Vec<Value> = set.iter().map(|&i| json!({ "index": candidates[i].item, "slot": candidates[i].slot })).collect();
        Ok(json!({
            "pieces": pieces, "price": set.iter().fold(0.0, |sum, &i| sum + candidates[i].price), "without_price": without_price,
            "changes": changes(&before, after), "missing": missing, "sets_measured": measured.len(),
        }))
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
        let mut steps = pick(&read_json(&path)?, &["actions", "notes", "combined", "swaps", "caveats"]);
        for action in steps["actions"].as_array_mut().into_iter().flatten().filter_map(Value::as_object_mut) {
            action.remove("apply");
        }
        Ok(steps)
    }

    fn followed_build(&self, args: &Value) -> Result<Value> {
        let chosen = Settings::load(&self.root).plan;
        let character = self.root.active_build().and_then(|b| Ok(Character::load(&b)?));
        let key = character.ok().and_then(|c| planner::ascendancy_key(&self.root, &c.ascendancy)).unwrap_or_default();
        let plan = planner::followed(planner::plans(&self.root), chosen.as_deref(), &key).ok_or(Error::NoPlan)?;
        describe_plan(&plan, args["stage"].as_str().unwrap_or_default())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn arguments_outside_the_closed_sets_are_refused() {
        assert!(parse::<UpgradeArgs>(&json!({ "slot": "Boots", "goal": "speed" })).is_err());
        assert!(parse::<LookupArgs>(&json!({ "text": "x", "kind": null })).unwrap().kind.is_none());
        let args: UpgradeArgs = parse(&json!({ "slot": "Boots", "min_price": 1, "max_price": 5, "currency": "divine" })).unwrap();
        assert_eq!(Filter::from(args.search).price, Some(Price { min: Some(1.0), max: Some(5.0), currency: Currency::Divine }));
    }

    #[test]
    fn changes_skip_what_stayed_the_same() {
        let changed = changes(&json!({ "Life": 100, "Mana": 5 }), &json!({ "Life": 110, "Mana": 5 }));
        assert_eq!(Value::Object(changed), json!({ "Life": { "before": 100.0, "after": 110.0, "percent": 10.0 } }));
    }
}
