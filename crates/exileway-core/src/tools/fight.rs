//! A luta: o motor mede cada estado uma vez, e a linha do tempo diz quando cada um acontece.

use super::schemas::{object, tool};
use super::{number, Tools};
use crate::timeline::{ManaFlask, Plan, Rates, State, Timeline, Timing, LONGEST};
use crate::{Error, Result};
use serde::{Deserialize, Serialize};
use serde_json::{json, Map, Value};
use std::collections::HashMap;
use std::path::Path;

/// Cada efeito que vai e volta dobra os estados a medir: com três são até 16, um ou dois segundos de conta.
const MOST_CHANGING: usize = 3;
/// O estado é um bit por efeito.
const MOST_EFFECTS: usize = 64;
const DEFAULT_SECONDS: f64 = 20.0;
const SHORTEST_CYCLE: f64 = 1.0;
/// Respostas guardadas antes de começar de novo.
const MOST_KEPT: usize = 2000;

/// Alvo da luta, com a resistência e a armadura que o Path of Building dá a ele.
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

    /// Nome da opção no Path of Building.
    fn option(self) -> &'static str {
        match self {
            Enemy::Map => "None",
            Enemy::MapBoss => "Boss",
            Enemy::Pinnacle => "Pinnacle",
            Enemy::Uber => "Uber",
        }
    }
}

/// Tempo que a pessoa informou para um efeito; sem `up`, ele não acaba.
#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(default, deny_unknown_fields)]
struct TimingArgs {
    start: f64,
    up: Option<f64>,
    every: Option<f64>,
}

#[derive(Debug, Deserialize)]
#[serde(default)]
pub(super) struct FightArgs {
    enemy: Enemy,
    /// Distância do alvo, com 10 unidades por metro.
    distance: Option<u32>,
    /// Condições que a pessoa mantém, por id: true ou uma quantidade. Sem isto, valem as marcadas no Path of Building.
    active: Option<Map<String, Value>>,
    /// Mede também quanto cada condição vale: true para todas, o que leva segundos, ou uma lista de ids.
    measure: Value,
    timing: HashMap<String, TimingArgs>,
    /// Porcentagem do tempo batendo.
    uptime: f64,
    /// Acertos de um uso no mesmo alvo, ou quantos minions ou totens batem.
    hits: f64,
    /// Usos por segundo, quando o número do motor é por uso.
    rate: Option<f64>,
    seconds: f64,
    life: Option<f64>,
    /// Tempo que a pessoa levou no jogo.
    took: Option<f64>,
    /// Mede a luta sem cada suposição: true para todas, ou uma lista de ids.
    explain: Value,
}

impl Default for FightArgs {
    fn default() -> Self {
        Self {
            enemy: Enemy::default(),
            distance: None,
            active: None,
            measure: Value::Null,
            timing: HashMap::new(),
            uptime: 100.0,
            hits: 1.0,
            rate: None,
            seconds: DEFAULT_SECONDS,
            life: None,
            took: None,
            explain: Value::Null,
        }
    }
}

impl FightArgs {
    fn check(&self) -> Result<()> {
        let refuse = |name, reason: &str| Err(Error::InvalidArgument { name, reason: reason.into() });
        let positive = |n: Option<f64>| n.is_none_or(|n| n.is_finite() && n > 0.0);
        if !(1.0..=LONGEST).contains(&self.seconds) || !self.took.is_none_or(|t| (0.1..=LONGEST).contains(&t)) {
            return refuse("seconds", "a fight takes from 1 to 600 seconds");
        }
        if !positive(self.life) || !positive(self.rate) || !positive(Some(self.hits)) {
            return refuse("life", "life, rate and hits must be above zero");
        }
        if self.took.is_some() && self.life.is_none() {
            return refuse("life", "the time of the player needs the life of the target");
        }
        if !(1.0..=100.0).contains(&self.uptime) {
            return refuse("uptime", "a percentage from 1 to 100");
        }
        let good = |n: f64| (0.0..=LONGEST).contains(&n);
        let fits = |t: &TimingArgs| good(t.start) && t.up.is_none_or(good) && t.every.is_none_or(|e| good(e) && e >= SHORTEST_CYCLE);
        if !self.timing.values().all(fits) {
            return refuse("timing", "start and up go from 0 to 600 seconds, and every from 1 to 600");
        }
        Ok(())
    }

    fn explains(&self, id: &str) -> bool {
        self.explain == Value::Bool(true) || self.explain.as_array().is_some_and(|ids| ids.iter().any(|v| v == id))
    }
}

/// Condição, buff, marca, frasco ou charm que o motor conhece.
#[derive(Debug, Deserialize)]
struct Known {
    id: String,
    label: String,
    kind: String,
    #[serde(default)]
    on: Value,
    duration: Option<f64>,
    cooldown: Option<f64>,
    uses: Option<u32>,
    #[serde(default)]
    instant: f64,
    #[serde(default)]
    gradual: f64,
}

impl Known {
    /// O que o app supõe sem a pessoa dizer: só vai e volta o que o motor sabe quando acaba e quando volta.
    fn timing(&self) -> Timing {
        match (self.duration, self.cooldown, self.uses) {
            _ if self.on == false => Timing::NEVER,
            (up @ Some(_), every @ Some(_), None) => Timing { up, every, ..Timing::ALWAYS },
            (up @ Some(_), _, uses @ Some(_)) => Timing { up, every: up, uses, ..Timing::ALWAYS },
            _ => Timing::ALWAYS,
        }
    }
}

/// Uma suposição da luta: o efeito, o valor que vai para o motor e quando ele está ativo.
#[derive(Debug)]
struct Assumed {
    known: Known,
    value: Value,
    timing: Timing,
    by_player: bool,
    /// O tempo dele ficou de fora, porque já há efeitos demais indo e voltando.
    limited: bool,
}

/// Outro resultado da luta, com uma suposição mudada.
#[derive(Debug, Clone, Serialize)]
struct Alternative {
    kind: &'static str,
    average: f64,
    /// Quando o alvo cai; vazio sem a vida dele ou quando ele resiste ao tempo máximo.
    seconds: Option<f64>,
}

/// O que o motor já respondeu sobre o build, enquanto o arquivo e a skill principal forem os mesmos.
#[derive(Debug, Default)]
pub(super) struct Cache {
    build: (String, usize),
    answers: HashMap<String, Value>,
}

/// Dano por segundo na barra de vida inteira, quando a parte final `threshold` dela leva o dano do fim da luta.
fn average_dps(opening: f64, finish: f64, threshold: f64) -> f64 {
    if opening <= 0.0 || finish <= 0.0 {
        return 0.0;
    }
    1.0 / ((1.0 - threshold) / opening + threshold / finish)
}

fn timing_json(t: &Timing) -> Value {
    json!({ "start": t.start, "up": t.up, "every": t.every, "uses": t.uses })
}

/// Quanto da diferença entre a simulação e o jogo some com outro resultado; negativo quando ela aumenta.
fn closes(average: f64, other: f64, real: f64) -> f64 {
    let gap = |dps: f64| (dps / real).ln().abs();
    if average <= 0.0 || other <= 0.0 || gap(average) < 1e-6 {
        return 0.0;
    }
    1.0 - gap(other) / gap(average)
}

/// A conta de uma luta: os estados medidos e o que a pessoa disse sobre ela.
struct Bout<'a> {
    args: &'a FightArgs,
    states: &'a HashMap<State, Rates>,
}

impl Bout<'_> {
    fn run(&self, plan: &Plan, uptime: f64) -> Timeline {
        let rates = |state: State| {
            let r = self.states.get(&state).copied().unwrap_or_default();
            Rates { dps: r.dps * self.args.hits * uptime / 100.0, cost: r.cost * uptime / 100.0, ..r }
        };
        match self.args.life {
            Some(life) => plan.run(life, &rates),
            None => plan.run_for(self.args.seconds, &rates),
        }
    }

    fn alternative(&self, kind: &'static str, plan: &Plan, uptime: f64) -> Alternative {
        let fight = self.run(plan, uptime);
        Alternative { kind, average: fight.average(), seconds: (self.args.life.is_some() && fight.killed).then(|| fight.seconds()) }
    }

    /// Tempo batendo que daria o tempo do jogo, quando a simulação mata antes.
    fn uptime_for(&self, plan: &Plan, took: f64) -> Option<f64> {
        let slower = |uptime| {
            let fight = self.run(plan, uptime);
            !fight.killed || fight.seconds() > took
        };
        if slower(self.args.uptime) || !slower(1.0) {
            return None;
        }
        let (mut from, mut to) = (1.0, self.args.uptime);
        for _ in 0..30 {
            let uptime = f64::midpoint(from, to);
            if slower(uptime) {
                from = uptime;
            } else {
                to = uptime;
            }
        }
        Some(to)
    }
}

impl Tools {
    /// Pergunta ao motor uma vez só enquanto o build não muda.
    fn ask_fight(&mut self, build: &Path, request: Value) -> Result<Value> {
        let key = request.to_string();
        if let Some(answer) = self.fights.answers.get(&key) {
            return Ok(answer.clone());
        }
        let answer = self.ask_one(build, request)?;
        self.fights.answers.insert(key, answer.clone());
        Ok(answer)
    }

    pub(super) fn fight_damage(&mut self, build: &Path, args: &FightArgs) -> Result<Value> {
        args.check()?;
        let xml = std::fs::read_to_string(build).map_err(|source| Error::File { path: build.into(), source })?;
        let now = (xml, self.root.character(build)?.main_group);
        if self.fights.build != now || self.fights.answers.len() > MOST_KEPT {
            self.fights = Cache { build: now, answers: HashMap::new() };
        }
        let request = json!({ "enemy": args.enemy.option(), "distance": args.distance, "active": args.active, "measure": args.measure });
        let mut fight = self.ask_fight(build, json!({ "fight": request }))?;
        let average = average_dps(number(&fight, "opening"), number(&fight, "finish"), number(&fight, "threshold"));
        fight["average"] = json!(average);
        // A tela mede as condições em lotes e só quer o ganho delas.
        if !args.measure.is_array() {
            fight["simulation"] = self.simulate_fight(build, args, &fight)?;
        }
        if let Some(fight) = fight.as_object_mut() {
            fight.remove("name");
            fight.remove("effects");
        }
        Ok(fight)
    }

    /// Mede de uma vez os estados que ainda faltam.
    fn measure_states(
        &mut self,
        build: &Path,
        args: &FightArgs,
        assumed: &[Assumed],
        measure: &str,
        plans: &[&Plan],
        states: &mut HashMap<State, Rates>,
    ) -> Result<()> {
        let horizon = if args.life.is_some() { LONGEST } else { args.seconds };
        let mut wanted: Vec<(State, Value)> = Vec::new();
        for mask in plans.iter().flat_map(|plan| plan.states(horizon)) {
            for state in [(mask, false), (mask, true)] {
                if states.contains_key(&state) || wanted.iter().any(|(other, _)| *other == state) {
                    continue;
                }
                let on = assumed.iter().enumerate().filter(|(i, _)| mask >> i & 1 == 1);
                let up: Map<String, Value> = on.map(|(_, a)| (a.known.id.clone(), a.value.clone())).collect();
                wanted.push((state, json!({ "up": up, "low": state.1 })));
            }
        }
        let key = |state: &Value| format!("{}|{:?}|{state}", args.enemy.option(), args.distance);
        let missing: Vec<&Value> = wanted.iter().map(|(_, s)| s).filter(|s| !self.fights.answers.contains_key(&key(s))).collect();
        if !missing.is_empty() {
            let request = json!({ "enemy": args.enemy.option(), "distance": args.distance, "states": missing });
            let answer = self.ask_one(build, json!({ "fight_states": request }))?;
            for (state, measured) in missing.iter().zip(answer["states"].as_array().into_iter().flatten()) {
                self.fights.answers.insert(key(state), measured.clone());
            }
        }
        for (state, asked) in wanted {
            let measured = self.fights.answers.get(&key(&asked)).ok_or_else(|| Error::MissingResult("fight".into()))?;
            let (speed, mana) = (number(measured, "speed"), &measured["mana"]);
            let rate = args.rate.unwrap_or(speed);
            // O motor dá o dano de um uso; quem invoca não gasta mana a cada golpe do minion ou do totem.
            let (dps, cost) = match measure {
                "use" => (number(measured, "dps") * rate, if speed > 0.0 { number(mana, "cost") * rate / speed } else { 0.0 }),
                "minion" | "totem" => (number(measured, "dps"), 0.0),
                _ => (number(measured, "dps"), number(mana, "cost")),
            };
            states.insert(state, Rates { dps, cost, pool: number(mana, "pool"), gain: number(mana, "gain") });
        }
        Ok(())
    }

    fn simulate_fight(&mut self, build: &Path, args: &FightArgs, fight: &Value) -> Result<Value> {
        let read = |key: &str| Vec::<Known>::deserialize(&fight[key]).map_err(exileway_pob::Error::from);
        let measure = fight["measure"].as_str().unwrap_or("none");
        let (mut assumed, flasks) = assumptions(args, read("options")?, read("effects")?)?;
        limit(&mut assumed);
        let plan = Plan {
            effects: assumed.iter().map(|a| a.timing).collect(),
            flasks: flasks.iter().filter(|f| f.timing != Timing::NEVER).map(|f| mana_flask(&f.known)).collect(),
            threshold: number(fight, "threshold"),
            endless_mana: false,
        };
        let changed = |i: usize, timing: Timing| {
            let mut other = plan.clone();
            other.effects[i] = timing;
            other
        };
        // As lutas alternativas de cada efeito entram na mesma medição.
        let mut others: Vec<(usize, &'static str, Plan)> = Vec::new();
        for (i, a) in assumed.iter().enumerate().filter(|(_, a)| args.explains(&a.known.id)) {
            for (kind, timing) in [("never", Timing::NEVER), ("always", Timing::ALWAYS)] {
                if a.timing != timing && (kind == "never" || a.timing.changes()) {
                    others.push((i, kind, changed(i, timing)));
                }
            }
        }
        let mut states = HashMap::new();
        let plans: Vec<&Plan> = std::iter::once(&plan).chain(others.iter().map(|(_, _, p)| p)).collect();
        self.measure_states(build, args, &assumed, measure, &plans, &mut states)?;
        if states.values().all(|r| r.dps <= 0.0) {
            return Ok(Value::Null);
        }

        let bout = Bout { args, states: &states };
        let main = bout.run(&plan, args.uptime);
        let (seconds, average) = (main.seconds(), main.average());
        let mut listed: Vec<(Value, Vec<Alternative>)> = Vec::new();
        for (i, a) in assumed.iter().enumerate() {
            let own = others.iter().filter(|(at, _, _)| *at == i);
            listed.push((a.json(), own.map(|(_, kind, other)| bout.alternative(kind, other, args.uptime)).collect()));
        }
        for flask in &flasks {
            let without = Plan { flasks: Vec::new(), ..plan.clone() };
            let used = flask.timing != Timing::NEVER;
            listed.push((flask.json(), used.then(|| bout.alternative("never", &without, args.uptime)).into_iter().collect()));
        }
        let endless = Plan { endless_mana: true, ..plan.clone() };
        let steady = Plan { threshold: 0.0, ..plan.clone() };
        let whole = |kind, id: &str, plan, uptime| (json!({ "id": id, "kind": "fight" }), vec![bout.alternative(kind, plan, uptime)]);
        listed.push(whole("endless", "mana", &endless, args.uptime));
        listed.push(whole("never", "low_life", &steady, args.uptime));
        if args.uptime < 100.0 {
            listed.push(whole("full", "uptime", &plan, 100.0));
        }

        let compared = args.took.zip(args.life).map(|(took, life)| {
            let real = life / took;
            let mut explains: Vec<Value> = Vec::new();
            for (assumption, alternatives) in &listed {
                for other in alternatives {
                    let part = closes(average, other.average, real);
                    if part > 0.01 {
                        explains.push(json!({ "id": assumption["id"], "kind": other.kind, "seconds": other.seconds, "closes": part }));
                    }
                }
            }
            explains.sort_by(|a, b| number(b, "closes").total_cmp(&number(a, "closes")));
            json!({
                "took": took, "real_dps": real, "difference": main.killed.then_some(took - seconds),
                "uptime_needed": bout.uptime_for(&plan, took), "explained_by": explains,
            })
        });
        let phases: Vec<Value> = ["opening", "middle", "end"]
            .iter()
            .zip(0u8..)
            .map(|(name, i)| {
                let (from, to) = (seconds * f64::from(i) / 3.0, seconds * f64::from(i + 1) / 3.0);
                json!({ "name": name, "from": from, "to": to, "dps": main.between(from, to) })
            })
            .collect();
        let up = |mask: u64| assumed.iter().enumerate().filter(move |(i, _)| mask >> i & 1 == 1).map(|(_, a)| a.known.id.as_str());
        let segments: Vec<Value> = main
            .segments
            .iter()
            .map(|s| {
                json!({ "from": s.from, "to": s.to, "dps": s.dps, "active": up(s.state.0).collect::<Vec<_>>(), "low_life": s.state.1, "no_mana": s.starved })
            })
            .collect();
        let first = |found: &dyn Fn(&&crate::timeline::Segment) -> bool| main.segments.iter().find(found).map(|s| s.from);
        let assumptions: Vec<Value> = listed
            .into_iter()
            .map(|(mut assumption, alternatives)| {
                assumption["alternatives"] = json!(alternatives);
                assumption
            })
            .collect();
        Ok(json!({
            "seconds": seconds, "killed": args.life.is_some() && main.killed, "life": args.life, "damage": main.damage, "average": average, "phases": phases,
            "segments": segments, "mana_out": first(&|s| s.starved), "low_life_at": first(&|s| s.state.1), "assumptions": assumptions,
            "most_changing": MOST_CHANGING, "states_measured": states.len(), "compared": compared,
        }))
    }
}

impl Assumed {
    fn json(&self) -> Value {
        let known = &self.known;
        let kind = if matches!(known.kind.as_str(), "check" | "count") { "condition" } else { known.kind.as_str() };
        json!({
            "id": known.id, "label": known.label, "kind": kind, "timing": timing_json(&self.timing), "by_player": self.by_player,
            "limited": self.limited, "known": { "duration": known.duration, "cooldown": known.cooldown, "uses": known.uses },
        })
    }
}

fn mana_flask(known: &Known) -> ManaFlask {
    // Sem carga gasta por uso, o frasco não acaba.
    let uses = known.uses.unwrap_or(u32::MAX);
    ManaFlask { duration: known.duration.unwrap_or_default(), gradual: known.gradual, instant: known.instant, uses }
}

/// Tudo o que a luta supõe: as condições ligadas, os efeitos do build e, à parte, os frascos de mana.
fn assumptions(args: &FightArgs, options: Vec<Known>, effects: Vec<Known>) -> Result<(Vec<Assumed>, Vec<Assumed>)> {
    if let Some(id) = args.timing.keys().find(|id| !options.iter().chain(&effects).any(|k| k.id == **id)) {
        return Err(Error::InvalidArgument { name: "timing", reason: format!("no such condition or effect: {id}") });
    }
    let given = |known: &Known| args.timing.get(&known.id).copied();
    let mut found = Vec::new();
    for known in options {
        let set = args.active.as_ref().map_or(&known.on, |active| active.get(&known.id).unwrap_or(&Value::Null));
        // Dizer o tempo de uma condição também a liga.
        let value = if set.is_null() && given(&known).is_some() { json!(true) } else { set.clone() };
        if !matches!(value, Value::Null | Value::Bool(false)) {
            found.push((known, value));
        }
    }
    found.extend(effects.into_iter().map(|known| (known, json!(true))));
    let all = found.into_iter().take(MOST_EFFECTS).map(|(known, value)| {
        let player = given(&known);
        // A pessoa muda o tempo; as cargas do frasco continuam sendo as do motor.
        let timing = player.map_or_else(
            || known.timing(),
            |t| {
                let uses = known.uses.filter(|_| t.up.is_some_and(|up| up > 0.0));
                Timing { start: t.start, up: t.up, every: t.every, uses }
            },
        );
        let timing = if timing.up == Some(0.0) { Timing::NEVER } else { timing };
        Assumed { known, value, timing, by_player: player.is_some(), limited: false }
    });
    Ok(all.partition(|a| a.known.kind != "mana_flask"))
}

/// Os que a pessoa ajustou têm a vez; os que passam do limite ficam como o Path of Building conta, sempre ativos.
fn limit(assumed: &mut [Assumed]) {
    let mut order: Vec<usize> = (0..assumed.len()).filter(|&i| assumed[i].timing.changes()).collect();
    order.sort_by_key(|&i| !assumed[i].by_player);
    for &i in order.iter().skip(MOST_CHANGING) {
        (assumed[i].timing, assumed[i].limited) = (Timing::ALWAYS, true);
    }
}

pub(super) fn schema() -> Value {
    let seconds = |text: &str| json!({ "type": "number", "minimum": 0, "maximum": LONGEST, "description": text });
    let timing = object(
        json!({
            "start": seconds("Seconds until it starts"), "up": seconds("How long each use lasts; 0 means never, absent means until the end"),
            "every": { "type": "number", "minimum": SHORTEST_CYCLE, "maximum": LONGEST, "description": "Seconds from one use to the next; absent means it happens once" },
        }),
        &[],
    );
    tool(
        "fight_damage",
        "Damage of the main skill in a real fight. Path of Building shows one snapshot, against a pinnacle boss at 2 metres and with the conditions of the fight turned off. This one measures the start (opening) and the end with the enemy on Low Life (finish), the average over the whole life bar and how long the mana lasts, with the conditions the player keeps up. Call it with measure to list the conditions (options) and the gain of each one in percent; `used` marks the ones that the build depends on. Ask the player which ones they keep up instead of assuming. `simulation` is the same fight over time, the one the player sees on the screen: damage per second of each stretch, opening, middle and end, when the mana runs out, and every assumption behind it with the duration and cooldown that Path of Building knows; `limited` marks an effect counted as always active because too many come and go. Always call it a simulation, never damage measured in the game, and state its assumptions. With `explain`, each assumption brings the result without it. With `life` and `took`, `compared` shows the difference to the game and which assumptions would close it (`closes`, 1 is all of it): they are candidates, not the cause. Path of Building does not know the life of the bosses, so ask the player and never guess it.",
        object(
            json!({
                "enemy": { "type": "string", "enum": Enemy::ALL, "description": "Default: pinnacle" },
                "distance": { "type": "integer", "minimum": 0, "maximum": 150, "description": "Distance to the enemy, 10 units per metre" },
                "active": { "type": "object", "description": "Conditions that stay up, by id: true or an amount", "additionalProperties": { "type": ["boolean", "number"] } },
                "measure": { "type": "boolean" },
                "timing": { "type": "object", "description": "When each condition or effect is active, by the id in options or in simulation.assumptions", "additionalProperties": timing },
                "uptime": { "type": "number", "minimum": 1, "maximum": 100, "description": "Percent of the time the player is attacking. Default: 100" },
                "hits": { "type": "number", "description": "Hits of one use on the same target, or how many minions or totems attack. Default: 1" },
                "rate": { "type": "number", "description": "Uses per second, only when measure is `use` and the engine rate is wrong" },
                "seconds": { "type": "number", "minimum": 1, "maximum": LONGEST, "description": "Length of the fight when the life is unknown. Default: 20" },
                "life": { "type": "number", "description": "Life of the target, given by the player" },
                "took": { "type": "number", "minimum": 0.1, "maximum": LONGEST, "description": "Seconds the player took to kill the target; needs life" },
                "explain": { "type": "boolean", "description": "Also simulate the fight without each assumption; takes seconds" },
            }),
            &[],
        ),
    )
}

#[cfg(test)]
mod tests {
    use super::super::parse;
    use super::*;

    fn known(id: &str, extra: Value) -> Known {
        let mut all = json!({ "id": id, "label": id, "kind": "skill", "on": true });
        all.as_object_mut().unwrap().extend(extra.as_object().unwrap().clone());
        serde_json::from_value(all).unwrap()
    }

    fn args(value: Value) -> FightArgs {
        parse(&value).unwrap()
    }

    #[test]
    fn average_weighs_the_time_of_each_part() {
        assert_eq!(average_dps(100.0, 100.0, 0.35), 100.0);
        // 50 de vida a 100 por segundo e 50 a 200: 0,75 s para 100 de vida
        assert!((average_dps(100.0, 200.0, 0.5) - 133.333).abs() < 0.01);
        assert_eq!(average_dps(0.0, 10.0, 0.35), 0.0);
    }

    #[test]
    fn only_what_the_engine_knows_comes_and_goes_by_itself() {
        let four = known("a", json!({ "duration": 4, "cooldown": 10 })).timing();
        assert_eq!(four, Timing { up: Some(4.0), every: Some(10.0), ..Timing::ALWAYS });
        assert_eq!(known("b", json!({ "duration": 6 })).timing(), Timing::ALWAYS);
        assert_eq!(known("c", json!({ "cooldown": 6 })).timing(), Timing::ALWAYS);
        let bottle = known("d", json!({ "duration": 3, "uses": 2 })).timing();
        assert_eq!(bottle, Timing { up: Some(3.0), every: Some(3.0), uses: Some(2), start: 0.0 });
        assert_eq!(known("e", json!({ "duration": 3, "uses": 2, "on": false })).timing(), Timing::NEVER);
    }

    #[test]
    fn the_choices_of_the_player_come_before_the_limit() {
        let cycle = json!({ "duration": 4, "cooldown": 10 });
        let effects = ["a", "b", "c", "d"].map(|id| known(id, cycle.clone()));
        let options = vec![known("e", json!({ "on": null })), known("f", json!({ "on": null }))];
        let args = args(json!({ "timing": { "d": { "up": 2, "every": 5 }, "e": { "up": 3 } } }));
        let (mut all, _) = assumptions(&args, options, effects.into()).unwrap();
        limit(&mut all);
        let left: Vec<&str> = all.iter().filter(|a| a.limited).map(|a| a.known.id.as_str()).collect();
        assert_eq!(all.iter().map(|a| a.known.id.as_str()).collect::<Vec<_>>(), ["e", "a", "b", "c", "d"]);
        assert_eq!(left, ["b", "c"]);
        assert_eq!(all[4].timing.up, Some(2.0));
        assert!(assumptions(&args, Vec::new(), Vec::new()).is_err());
    }

    #[test]
    fn arguments_that_make_no_fight_are_refused() {
        for bad in [json!({ "seconds": 0 }), json!({ "took": 30 }), json!({ "life": -1 }), json!({ "uptime": 0 })] {
            assert!(args(bad.clone()).check().is_err(), "{bad}");
        }
        assert!(args(json!({ "timing": { "a": { "up": 1, "every": 0.01 } } })).check().is_err());
        assert!(args(json!({ "life": 1000, "took": 30, "timing": { "a": { "up": 4, "every": 10 } } })).check().is_ok());
    }

    #[test]
    fn an_assumption_explains_what_it_brings_closer_to_the_game() {
        assert_eq!(closes(200.0, 100.0, 100.0), 1.0);
        assert!((closes(400.0, 200.0, 100.0) - 0.5).abs() < 1e-9);
        assert!(closes(200.0, 300.0, 100.0) < 0.0);
        assert_eq!(closes(100.0, 50.0, 100.0), 0.0);
    }
}
