//! Next steps for an item, from what the engine measured and the rules of each currency. The game does not publish the
//! chance of each mod, so no step promises one.

pub mod pin;
pub mod sequence;

use crate::prices::Prices;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

/// Item level from which the greater currency, which skips the lowest tiers, is worth using.
const GREATER_LEVEL: u64 = 60;
/// Dearest certain step that is suggested, in divine orbs.
const FAIR_PRICE: f64 = 1.0;
/// Dearest omen that is suggested only to pick a side, in divine orbs.
const OMEN_PRICE: f64 = 0.15;
/// Below this gain, in percent, a change does not matter.
const MATTERS: f64 = 0.5;
/// A mod that holds less than this, in percent, can be given away.
const EXPENDABLE: f64 = 1.0;
const AIMS: usize = 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
enum Side {
    Prefix,
    Suffix,
}

impl Side {
    fn other(self) -> Self {
        match self {
            Side::Prefix => Side::Suffix,
            Side::Suffix => Side::Prefix,
        }
    }

    /// Word that the omens use for this side.
    fn omen(self, kind: &str) -> String {
        format!("Omen of {} {kind}", if self == Side::Prefix { "Sinistral" } else { "Dextral" })
    }
}

#[derive(Debug, Clone, Copy, Default, Serialize, Deserialize)]
struct Gain {
    dps: f64,
    ehp: f64,
}

impl Gain {
    fn total(self) -> f64 {
        self.dps + self.ehp
    }
}

#[derive(Debug, Clone, Deserialize)]
struct Mod {
    #[serde(default)]
    line: String,
    #[serde(default)]
    origin: Option<String>,
    affix: Option<Side>,
    keeps: Option<Gain>,
}

impl Mod {
    /// Quanto o item perde sem ele; o que o motor não mediu conta como bom.
    fn holds(&self) -> f64 {
        self.keeps.map_or(f64::INFINITY, Gain::total)
    }

    /// Nenhuma moeda tira um mod fraturado.
    fn is_fixed(&self) -> bool {
        self.origin.as_deref() == Some("fractured")
    }
}

/// A mod, an essence or a rune that the item can receive.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Addition {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    name: Option<String>,
    line: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    affix: Option<Side>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    tier: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    of: Option<u64>,
    gain: Gain,
    #[serde(default, skip_serializing)]
    swaps: bool,
}

#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "PascalCase")]
struct Count {
    prefix: u64,
    suffix: u64,
}

impl Count {
    fn of(self, side: Side) -> u64 {
        match side {
            Side::Prefix => self.prefix,
            Side::Suffix => self.suffix,
        }
    }
}

#[derive(Debug, Clone, Deserialize)]
struct Measured {
    rarity: String,
    #[serde(default)]
    level: Option<u64>,
    corrupted: bool,
    now: Gain,
    mods: Vec<Mod>,
    /// Missing when a line fits both sides and the copy does not say which one it is.
    count: Option<Count>,
    limit: u64,
    #[serde(default)]
    free_sockets: u64,
    // A resposta de `advise` volta para cá sem estas listas quando a rota é acompanhada.
    #[serde(default)]
    additions: Vec<Addition>,
    #[serde(default)]
    essences: Vec<Addition>,
    #[serde(default)]
    runes: Vec<Addition>,
}

impl Measured {
    /// Quantos mods o item tem; um mod de duas linhas conta uma vez quando se sabe o lado de cada um.
    fn filled(&self) -> u64 {
        self.count.map_or(self.mods.len() as u64, |count| count.prefix + count.suffix)
    }

    /// Vagas de um lado, ou do item todo quando não se sabe o lado de cada mod.
    fn room(&self, side: Option<Side>) -> u64 {
        match (self.count, side) {
            (Some(count), Some(side)) => self.limit.saturating_sub(count.of(side)),
            _ => (self.limit * 2).saturating_sub(self.filled()),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Action {
    Rune,
    Transmute,
    Augment,
    Regal,
    Essence,
    Exalt,
    Swap,
    Chaos,
}

/// Um mod bom que o passo pode tirar.
#[derive(Debug, Clone, Serialize, Deserialize)]
struct Loss {
    line: String,
    keeps: Option<Gain>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Step {
    action: Action,
    currency: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    omen: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    side: Option<Side>,
    /// How many times it fits.
    times: u64,
    /// What to hope for, or what comes for sure when `certain`.
    aims: Vec<Addition>,
    certain: bool,
    /// Price of one use, in divine orbs.
    #[serde(skip_serializing_if = "Option::is_none")]
    price: Option<f64>,
    /// Os mods bons em risco, do que mais faz falta ao que menos faz.
    #[serde(default)]
    loses: Vec<Loss>,
}

/// O que a rota põe na frente.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Kind {
    Best,
    Cost,
    Risk,
}

/// Onde a rota termina.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Stop {
    /// Depois do último passo.
    Last,
    /// Quando as vagas acabam.
    Full,
    /// Quando entra um mod que ajuda.
    Hit,
}

/// Preço da rota, em divine orbs.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
struct Cost {
    /// O que se paga uma vez só, com quantas tentativas for.
    once: f64,
    /// Cada tentativa.
    attempt: f64,
    /// Falso quando falta o preço de alguma moeda.
    complete: bool,
}

impl Cost {
    fn of(steps: &[Step]) -> Self {
        let sum = |once: bool| {
            let steps = steps.iter().filter(|s| (s.action == Action::Rune) == once);
            steps.filter_map(|s| Some(s.price? * s.times as f64)).sum()
        };
        Cost { once: sum(true), attempt: sum(false), complete: steps.iter().all(|s| s.price.is_some()) }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct Route {
    kind: Kind,
    steps: Vec<Step>,
    cost: Cost,
    stop: Stop,
    /// Se algum passo depende de sorte e pode pedir mais de uma tentativa.
    lucky: bool,
}

impl Route {
    fn new(kind: Kind, steps: Vec<Step>) -> Self {
        let has = |action| steps.iter().any(|s| s.action == action);
        let stop = match () {
            () if has(Action::Chaos) => Stop::Hit,
            () if has(Action::Exalt) => Stop::Full,
            () => Stop::Last,
        };
        Route { kind, cost: Cost::of(&steps), stop, lucky: steps.iter().any(|s| !s.certain), steps }
    }

    fn currencies(&self) -> Vec<(&str, Option<&str>)> {
        self.steps.iter().map(|s| (s.currency.as_str(), s.omen.as_deref())).collect()
    }
}

struct Bench<'a> {
    item: &'a Measured,
    prices: Option<&'a Prices>,
    kind: Kind,
}

impl Bench<'_> {
    fn price(&self, name: &str) -> Option<f64> {
        self.prices?.divine.get(name).copied()
    }

    /// O teto de cada escolha: a rota barata não paga por menos sorte, e a de menos risco paga o que for.
    fn most(&self, usual: f64) -> f64 {
        match self.kind {
            Kind::Best => usual,
            Kind::Cost => 0.0,
            Kind::Risk => f64::INFINITY,
        }
    }

    /// Whether it costs up to `most`; without a price table there is nothing to refuse.
    fn is_fair(&self, name: &str, most: f64) -> bool {
        self.prices.is_none() || self.price(name).is_some_and(|price| price <= most)
    }

    fn step(&self, action: Action, currency: String, aims: Vec<Addition>) -> Step {
        let certain = matches!(action, Action::Rune | Action::Essence | Action::Swap);
        Step { price: self.price(&currency), action, currency, omen: None, side: None, times: 1, aims, certain, loses: Vec::new() }
    }

    fn with_omen(&self, mut step: Step, omen: String) -> Step {
        step.price = step.price.zip(self.price(&omen)).map(|(a, b)| a + b);
        step.omen = Some(omen);
        step
    }

    fn graded(&self, name: &str) -> String {
        let greater = format!("Greater {name}");
        if self.item.level.unwrap_or(0) >= GREATER_LEVEL && self.is_fair(&greater, self.most(FAIR_PRICE)) {
            greater
        } else {
            name.into()
        }
    }

    fn aims(&self, side: Option<Side>) -> Vec<Addition> {
        self.item.additions.iter().filter(|a| side.is_none() || a.affix == side).take(AIMS).cloned().collect()
    }

    fn best(&self, side: Side) -> f64 {
        self.item.additions.iter().find(|a| a.affix == Some(side)).map_or(0.0, |a| a.gain.total())
    }

    fn free(&self, side: Side) -> u64 {
        self.item.count.map_or(0, |count| self.item.limit.saturating_sub(count.of(side)))
    }

    fn rune(&self) -> Option<Step> {
        let rune = self.item.runes.iter().find(|r| r.name.as_deref().is_some_and(|name| self.is_fair(name, FAIR_PRICE)))?;
        Some(self.step(Action::Rune, rune.name.clone()?, vec![rune.clone()]))
    }

    fn essence(&self, swaps: bool) -> Option<Step> {
        let fair = |e: &&Addition| e.swaps == swaps && e.name.as_deref().is_some_and(|name| self.is_fair(name, self.most(FAIR_PRICE)));
        let essence = self.item.essences.iter().find(fair)?;
        let action = if swaps { Action::Swap } else { Action::Essence };
        Some(self.step(action, essence.name.clone()?, vec![essence.clone()]))
    }

    /// One step for each side with room, the most useful side first.
    fn exalts(&self) -> Vec<Step> {
        let currency = self.graded("Exalted Orb");
        if self.item.count.is_none() {
            let times = self.item.room(None).max(1);
            return vec![Step { times, ..self.step(Action::Exalt, currency, self.aims(None)) }];
        }
        let mut sides = [Side::Prefix, Side::Suffix];
        sides.sort_by(|a, b| self.best(*b).total_cmp(&self.best(*a)));
        let useful = sides.into_iter().filter(|side| self.free(*side) > 0 && self.best(*side) > MATTERS);
        useful
            .map(|side| {
                let mut step = self.step(Action::Exalt, currency.clone(), self.aims(Some(side)));
                (step.side, step.times) = (Some(side), self.free(side));
                let omen = side.omen("Exaltation");
                if self.free(side.other()) > 0 && self.is_fair(&omen, self.most(OMEN_PRICE)) {
                    step = self.with_omen(step, omen);
                }
                step
            })
            .collect()
    }

    fn magic_steps(&self) -> Vec<Step> {
        let mut steps = Vec::new();
        if self.item.filled() < 2 {
            let open = self.item.count.and_then(|c| [Side::Prefix, Side::Suffix].into_iter().find(|side| c.of(*side) == 0));
            let side = open.filter(|_| !self.item.mods.is_empty());
            let mut step = self.step(Action::Augment, self.graded("Orb of Augmentation"), self.aims(side));
            step.side = side;
            steps.push(step);
        }
        steps.push(self.essence(false).unwrap_or_else(|| self.step(Action::Regal, self.graded("Regal Orb"), self.aims(None))));
        // O item chega a raro com 3 mods.
        let times = (self.item.limit * 2).saturating_sub(3).max(1);
        steps.push(Step { times, ..self.step(Action::Exalt, self.graded("Exalted Orb"), self.aims(None)) });
        steps
    }

    /// A full item only changes by losing a mod, so there must be one that is worth nothing.
    fn full_steps(&self) -> Vec<Step> {
        let loose = self.item.mods.iter().filter(|m| !m.is_fixed());
        let Some(worst) = loose.min_by(|a, b| a.holds().total_cmp(&b.holds())) else { return Vec::new() };
        let Some(side) = worst.affix.filter(|_| worst.holds() <= EXPENDABLE) else { return Vec::new() };
        if let Some(mut step) = self.essence(true).filter(|s| s.aims[0].affix == Some(side) && s.aims[0].gain.total() > EXPENDABLE) {
            step.side = Some(side);
            return vec![self.with_omen(step, side.omen("Crystallisation"))];
        }
        if self.best(side) <= EXPENDABLE {
            return Vec::new();
        }
        let omen = side.omen("Erasure");
        if !self.is_fair(&omen, self.most(FAIR_PRICE)) {
            return vec![self.step(Action::Chaos, self.graded("Chaos Orb"), self.aims(None))];
        }
        let mut step = self.step(Action::Chaos, self.graded("Chaos Orb"), self.aims(Some(side)));
        step.side = Some(side);
        vec![self.with_omen(step, omen)]
    }

    /// Os mods bons deste lado, ou do item todo. Um mod de lado desconhecido também corre risco.
    fn at_risk(&self, side: Option<Side>) -> Vec<Loss> {
        let on_side = |m: &&Mod| side.is_none() || m.affix.is_none() || m.affix == side;
        let mut mods: Vec<&Mod> = self.item.mods.iter().filter(on_side).filter(|m| !m.is_fixed() && m.holds() > EXPENDABLE).collect();
        mods.sort_by(|a, b| b.holds().total_cmp(&a.holds()));
        mods.into_iter().map(|m| Loss { line: m.line.clone(), keeps: m.keeps }).collect()
    }

    fn route(&self) -> Vec<Step> {
        if self.item.corrupted {
            return Vec::new();
        }
        let mut steps: Vec<Step> = self.rune().into_iter().collect();
        // Com uma runa a pôr, o que não arrisca nada é parar nela.
        let full_steps = || if self.kind == Kind::Risk && self.rune().is_some() { Vec::new() } else { self.full_steps() };
        match self.item.rarity.as_str() {
            "NORMAL" => {
                steps.push(self.step(Action::Transmute, self.graded("Orb of Transmutation"), self.aims(None)));
                steps.extend(self.magic_steps());
            }
            "MAGIC" => steps.extend(self.magic_steps()),
            _ if self.item.filled() >= self.item.limit * 2 => steps.extend(full_steps()),
            _ => {
                let exalts = self.exalts();
                steps.extend(if exalts.is_empty() { full_steps() } else { exalts });
            }
        }
        for step in steps.iter_mut().filter(|s| matches!(s.action, Action::Chaos | Action::Swap)) {
            step.loses = self.at_risk(step.side);
        }
        // The same hopes in every step would only make the card longer.
        for i in (1..steps.len()).rev() {
            let lines = |step: &Step| step.aims.iter().map(|a| a.line.clone()).collect::<Vec<_>>();
            if !steps[i].certain && steps[..i].iter().any(|s| lines(s) == lines(&steps[i])) {
                steps[i].aims.clear();
            }
        }
        steps
    }

    /// Everything that still fits, with the best mod in every place. It is a ceiling, not a forecast.
    fn ceiling(&self) -> f64 {
        let side = |side: Side| {
            let best = self.item.additions.iter().filter(move |a| a.affix == Some(side));
            best.take(self.free(side) as usize).map(|a| a.gain.total()).sum::<f64>()
        };
        side(Side::Prefix) + side(Side::Suffix)
    }
}

/// A rota sugerida e até duas outras: a que gasta menos por tentativa e a que depende menos de sorte.
fn routes(item: &Measured, prices: Option<&Prices>) -> Vec<Route> {
    let route = |kind| Route::new(kind, Bench { item, prices, kind }.route());
    let mut routes = vec![route(Kind::Best)];
    routes.retain(|r| !r.steps.is_empty());
    let Some(best) = routes.first() else { return routes };
    let total = |r: &Route| r.cost.once + r.cost.attempt;
    let (cost, risk) = (route(Kind::Cost), route(Kind::Risk));
    // Sem todos os preços não dá para dizer qual é mais barata.
    let cheaper = cost.cost.complete && best.cost.complete && total(&cost) < total(best);
    let safer = !risk.steps.is_empty() && risk.currencies() != best.currencies();
    routes.extend(cheaper.then_some(cost));
    routes.extend(safer.then_some(risk));
    routes
}

/// Adds to what the engine measured the verdict, the steps and their prices.
pub(crate) fn advise(measured: &Value, prices: Option<&Prices>) -> Value {
    let Ok(item) = Measured::deserialize(measured) else { return measured.clone() };
    let bench = Bench { item: &item, prices, kind: Kind::Best };
    let routes = routes(&item, prices);
    let route = routes.first().map_or(&[][..], |r| &r.steps);
    let hoped = route.iter().filter_map(|s| s.aims.first()).map(|a| a.gain.total()).fold(0.0, f64::max);
    let verdict = match item.now.total() {
        // A chaos orb may take away a mod that matters.
        now if now + hoped > MATTERS && route.iter().any(|s| s.action != Action::Chaos) => "craft",
        now if now > MATTERS => "wear",
        now if !route.is_empty() && now + hoped.max(bench.ceiling()) > MATTERS => "gamble",
        _ => "skip",
    };
    let mut out = measured.clone();
    if let Some(fields) = out.as_object_mut() {
        fields.retain(|key, _| !matches!(key.as_str(), "additions" | "essences" | "runes" | "name"));
        fields.insert("verdict".into(), json!(verdict));
        fields.insert("routes".into(), json!(routes));
        fields.insert("prices".into(), prices.map_or(Value::Null, |p| json!({ "at": p.at, "exalted": p.exalted, "league": p.league })));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn addition(line: &str, affix: &str, dps: f64) -> Value {
        json!({ "line": line, "affix": affix, "tier": 1, "of": 8, "gain": { "dps": dps, "ehp": 0 } })
    }

    fn item(rarity: &str, prefixes: u64, suffixes: u64, keeps: f64) -> Value {
        let mods: Vec<Value> = (0..prefixes + suffixes)
            .map(|i| json!({ "affix": if i < prefixes { "Prefix" } else { "Suffix" }, "keeps": { "dps": if i == 0 { keeps } else { 9.0 }, "ehp": 0 } }))
            .collect();
        json!({
            "rarity": rarity, "level": 80, "corrupted": false, "now": { "dps": -3, "ehp": 0 }, "mods": mods, "limit": 3,
            "count": { "Prefix": prefixes, "Suffix": suffixes }, "essences": [], "runes": [],
            "additions": [addition("speed", "Suffix", 8.0), addition("damage", "Prefix", 6.0)],
        })
    }

    fn prices(entries: &[(&str, f64)]) -> Prices {
        Prices { exalted: 300.0, divine: entries.iter().map(|(n, p)| (n.to_string(), *p)).collect(), ..Prices::default() }
    }

    fn steps(advice: &Value) -> &Value {
        &advice["routes"][0]["steps"]
    }

    fn kinds(advice: &Value) -> Vec<&str> {
        advice["routes"].as_array().unwrap().iter().map(|r| r["kind"].as_str().unwrap()).collect()
    }

    fn actions(advice: &Value) -> Vec<&str> {
        steps(advice).as_array().into_iter().flatten().map(|s| s["action"].as_str().unwrap()).collect()
    }

    #[test]
    fn a_mod_of_two_lines_takes_one_place() {
        let two_lines = |rarity: &str, prefixes: u64, suffixes: u64| {
            let mut item = item(rarity, prefixes, suffixes, 5.0);
            let line = item["mods"][0].clone();
            item["mods"].as_array_mut().unwrap().insert(0, line);
            advise(&item, None)
        };
        assert_eq!(actions(&two_lines("RARE", 2, 3)), ["exalt"]);
        assert_eq!(actions(&two_lines("MAGIC", 1, 0)), ["augment", "regal", "exalt"]);
    }

    #[test]
    fn room_on_both_sides_starts_with_the_side_that_gains_more() {
        let table = prices(&[
            ("Exalted Orb", 0.003),
            ("Greater Exalted Orb", 0.02),
            ("Omen of Dextral Exaltation", 0.03),
            ("Omen of Sinistral Exaltation", 4.0),
        ]);
        let advice = advise(&item("RARE", 2, 1, 5.0), Some(&table));
        let first = &advice["routes"][0]["steps"][0];
        assert_eq!((&first["side"], &first["times"], &first["omen"]), (&json!("Suffix"), &json!(2), &json!("Omen of Dextral Exaltation")));
        assert_eq!(first["currency"], "Greater Exalted Orb");
        assert!((first["price"].as_f64().unwrap() - 0.05).abs() < 1e-9);
        assert_eq!(advice["routes"][0]["steps"][1]["omen"], Value::Null, "too dear just to pick a side");
        assert_eq!(advice["verdict"], "craft");
    }

    #[test]
    fn full_item_changes_only_when_a_mod_is_worth_nothing() {
        assert_eq!(advise(&item("RARE", 3, 3, 5.0), None)["verdict"], "skip");
        let advice = advise(&item("RARE", 3, 3, 0.2), None);
        assert_eq!((actions(&advice), &advice["routes"][0]["steps"][0]["omen"]), (vec!["chaos"], &json!("Omen of Sinistral Erasure")));
        let dear = prices(&[("Chaos Orb", 0.04), ("Omen of Sinistral Erasure", 6.0)]);
        assert_eq!(advise(&item("RARE", 3, 3, 0.2), Some(&dear))["routes"][0]["steps"][0]["omen"], Value::Null);
        let mut worse = item("RARE", 3, 3, 0.2);
        worse["now"]["dps"] = json!(-1);
        assert_eq!(advise(&worse, None)["verdict"], "gamble");
    }

    #[test]
    fn weak_item_with_room_depends_on_luck() {
        let mut weak = item("RARE", 2, 1, 5.0);
        weak["now"]["dps"] = json!(-10);
        assert_eq!(advise(&weak, None)["verdict"], "gamble");
        weak["now"]["dps"] = json!(-40);
        assert_eq!(advise(&weak, None)["verdict"], "skip");
    }

    #[test]
    fn each_rarity_starts_with_its_own_currency() {
        assert_eq!(actions(&advise(&item("NORMAL", 0, 0, 0.0), None)), ["transmute", "augment", "regal", "exalt"]);
        let mut magic = item("MAGIC", 1, 0, 5.0);
        magic["essences"] = json!([{ "name": "Greater Essence of Haste", "line": "speed", "affix": "Suffix", "gain": { "dps": 7, "ehp": 0 }, "swaps": false }]);
        let advice = advise(&magic, None);
        assert_eq!(actions(&advice), ["augment", "essence", "exalt"]);
        assert_eq!(
            (&advice["routes"][0]["steps"][0]["side"], &advice["routes"][0]["steps"][1]["certain"]),
            (&json!("Suffix"), &json!(true))
        );
        magic["corrupted"] = json!(true);
        assert_eq!(actions(&advise(&magic, None)), [""; 0]);
    }

    #[test]
    fn the_cost_is_for_one_attempt_and_counts_every_use() {
        let table = prices(&[("Exalted Orb", 0.01), ("Rune", 0.5)]);
        let mut rare = item("RARE", 2, 1, 5.0);
        rare["runes"] = json!([{ "name": "Rune", "line": "life", "gain": { "dps": 0, "ehp": 3 } }]);
        let route = &advise(&rare, Some(&table))["routes"][0];
        // 2 sufixos e 1 prefixo; a runa se paga uma vez só.
        assert_eq!((&route["cost"]["once"], &route["cost"]["complete"]), (&json!(0.5), &json!(true)));
        assert!((route["cost"]["attempt"].as_f64().unwrap() - 0.03).abs() < 1e-9);
        assert_eq!((&route["stop"], &route["lucky"]), (&json!("full"), &json!(true)));
        assert_eq!(advise(&rare, None)["routes"][0]["cost"]["complete"], false);
        let normal = advise(&item("NORMAL", 0, 0, 0.0), None);
        assert_eq!(steps(&normal)[3]["times"], 3);
    }

    #[test]
    fn a_step_that_can_take_a_good_mod_says_which() {
        let mut full = item("RARE", 3, 3, 0.2);
        for (i, m) in full["mods"].as_array_mut().unwrap().iter_mut().enumerate() {
            m["line"] = json!(format!("mod {i}"));
        }
        full["mods"][1]["origin"] = json!("fractured");
        let lost = |advice: &Value| steps(advice)[0]["loses"].as_array().unwrap().iter().map(|l| l["line"].clone()).collect::<Vec<_>>();
        let advice = advise(&full, None);
        assert_eq!((lost(&advice), &advice["routes"][0]["stop"]), (vec![json!("mod 2")], &json!("hit")));
        let dear = prices(&[("Chaos Orb", 0.04), ("Omen of Sinistral Erasure", 6.0)]);
        assert_eq!(lost(&advise(&full, Some(&dear))).len(), 4, "sem omen, os dois lados correm risco");
        // O único mod sem valor é o fraturado, que não sai.
        full["mods"][0]["origin"] = json!("fractured");
        assert_eq!(advise(&full, None)["routes"], json!([]));
    }

    #[test]
    fn other_routes_spend_less_or_depend_less_on_luck() {
        let table = prices(&[
            ("Exalted Orb", 0.003),
            ("Greater Exalted Orb", 0.02),
            ("Omen of Dextral Exaltation", 0.03),
            ("Omen of Sinistral Exaltation", 4.0),
        ]);
        let advice = advise(&item("RARE", 2, 1, 5.0), Some(&table));
        assert_eq!(kinds(&advice), ["best", "cost", "risk"]);
        assert_eq!(
            (&advice["routes"][1]["steps"][0]["currency"], &advice["routes"][1]["steps"][0]["omen"]),
            (&json!("Exalted Orb"), &Value::Null)
        );
        assert_eq!(advice["routes"][2]["steps"][1]["omen"], "Omen of Sinistral Exaltation");
        assert_eq!(kinds(&advise(&item("RARE", 2, 1, 5.0), None)), ["best"], "sem preço não há mais barata");

        let mut full = item("RARE", 3, 3, 0.2);
        full["runes"] = json!([{ "name": "Rune", "line": "life", "gain": { "dps": 0, "ehp": 3 } }]);
        let advice = advise(&full, None);
        assert_eq!(kinds(&advice), ["best", "risk"]);
        assert_eq!(advice["routes"][1]["steps"].as_array().unwrap().len(), 1, "só a runa");
    }
}
