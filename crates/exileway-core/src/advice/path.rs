use super::swaps::swapped;
use crate::collect::Pool;
use crate::Result;
use exileway_pob::{paste_format, Gem};
use serde_json::{json, Map, Value};

const STATS: [&str; 15] = [
    "CombinedDPS",
    "TotalEHP",
    "Life",
    "EnergyShield",
    "SpiritUnreserved",
    "FireResist",
    "ColdResist",
    "LightningResist",
    "ChaosResist",
    "Str",
    "Dex",
    "Int",
    "ReqStr",
    "ReqDex",
    "ReqInt",
];

/// Everything the steps changed so far.
#[derive(Debug, Clone)]
struct Scenario {
    config: Map<String, Value>,
    mods: Vec<String>,
    disable: Vec<Value>,
    nodes: Vec<Value>,
    gems: Vec<Gem>,
    pasted: bool,
}

impl Scenario {
    fn new(main: &[Gem]) -> Self {
        Scenario { config: Map::new(), mods: vec![], disable: vec![], nodes: vec![], gems: main.to_vec(), pasted: false }
    }

    fn apply(&mut self, change: &Value) {
        let list = |key: &str| change[key].as_array().cloned().unwrap_or_default();
        self.config.extend(change["config"].as_object().cloned().unwrap_or_default());
        self.mods.extend(change["mods"].as_str().map(str::to_string));
        self.disable.extend(list("disable"));
        self.nodes.extend(list("nodes"));
        if let (Some(from), Some(to)) = (change["swap"][0].as_str(), change["swap"][1].as_str()) {
            self.gems = swapped(&self.gems, from, to);
            self.pasted = true;
        }
        if let Some(level) = change["gemLevel"].as_u64().and_then(|l| u32::try_from(l).ok()) {
            self.gems[0].level = level;
            self.pasted = true;
        }
    }

    fn job(&self, name: String) -> Value {
        let mut job = json!({ "name": name, "config": self.config, "disable": self.disable });
        if !self.mods.is_empty() {
            job["mods"] = json!(self.mods.join("\n"));
        }
        if !self.nodes.is_empty() {
            job["nodes"] = json!(self.nodes);
        }
        if self.pasted {
            job["skill"] = json!(paste_format(&self.gems));
        }
        job
    }
}

/// Measures each step on top of the previous ones; `action` is its position in `actions`.
pub(super) fn walk(main: &[Gem], actions: &[Value], pool: &mut Pool) -> Result<Vec<Value>> {
    let mut scenario = Scenario::new(main);
    let steps: Vec<usize> = (0..actions.len()).filter(|i| actions[*i]["apply"].is_object()).collect();
    let jobs: Vec<Value> = steps
        .iter()
        .map(|i| {
            scenario.apply(&actions[*i]["apply"]);
            scenario.job(format!("path|{i}"))
        })
        .collect();
    let results = pool.run(&jobs, &|_, _| {})?;
    let measured = |i: &usize| {
        let result = results.get(&format!("path|{i}")).filter(|r| r["error"].is_null())?;
        let mut stats: Map<String, Value> = STATS.iter().map(|k| (k.to_string(), result[*k].clone())).collect();
        stats.insert("action".into(), json!(i));
        Some(Value::Object(stats))
    };
    Ok(steps.iter().filter_map(measured).collect())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn steps_add_up() {
        let gem = |name: &str| Gem { name: name.into(), level: 19, quality: 0 };
        let mut scenario = Scenario::new(&[gem("Spark"), gem("Heft")]);
        scenario.apply(&json!({ "config": { "questA": true } }));
        assert!(scenario.job("a".into())["skill"].is_null());
        scenario.apply(&json!({ "swap": ["Heft", "Clarity"] }));
        scenario.apply(&json!({ "gemLevel": 20 }));
        scenario.apply(&json!({ "disable": [3] }));
        let job = scenario.job("b".into());
        assert_eq!(job["config"]["questA"], true);
        assert_eq!(job["skill"], "Spark 20/0  1\nClarity 1/0  1");
        assert_eq!(job["disable"], json!([3]));
    }
}
