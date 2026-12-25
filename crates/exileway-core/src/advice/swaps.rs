use super::notes::Note;
use super::{effect, Facts};
use crate::collect::{number, Pool, ATTRIBUTES};
use crate::Result;
use exileway_pob::{paste_format, Gem};
use serde_json::{json, Map, Value};

/// How many supports are measured for each one that leaves.
const TRIED: usize = 5;
const MAX_SWAPS: usize = 2;
const MIN_GAIN: f64 = 1.01;

/// Support swaps for the chart, and the same ones as steps.
#[derive(Debug, Default)]
pub(super) struct Swaps {
    pub(super) swaps: Vec<Value>,
    pub(super) actions: Vec<Value>,
}

pub(super) fn swapped(gems: &[Gem], from: &str, to: &str) -> Vec<Gem> {
    gems.iter().map(|g| if g.name == from { Gem { name: to.into(), level: 1, quality: 0 } } else { g.clone() }).collect()
}

/// "Close Combat II" and "Close Combat I" cannot be on the same skill.
fn family(name: &str) -> &str {
    name.trim_end_matches([' ', 'I', 'V'])
}

fn missing_attributes(result: &Value) -> Map<String, Value> {
    let gap = |a: &str| number(result, &format!("Req{a}")) - number(result, a);
    ATTRIBUTES.into_iter().filter(|a| gap(a) > 0.0).map(|a| (a.to_string(), json!(gap(a).round()))).collect()
}

impl Facts<'_> {
    /// Swaps for the supports that add the least, each one measured on top of the previous.
    pub(super) fn support_swaps(&self, pool: &mut Pool) -> Result<Swaps> {
        let mut out = Swaps::default();
        let (mut gems, mut before, mut previous) = (self.main.to_vec(), self.dps(), None::<String>);
        for from in self.weakest_supports().into_iter().take(MAX_SWAPS) {
            let tried = self.try_swaps(pool, &gems, from)?;
            let Some((to, best)) = tried.first() else { break };
            let after = number(best, "CombinedDPS");
            if after <= before || after < before * MIN_GAIN {
                break;
            }
            let mut swap = json!({ "from": from, "to": to, "dps": after });
            if let Some(previous) = &previous {
                swap["after"] = json!(previous);
            }
            out.swaps.push(swap);
            if let (None, Some((second, result))) = (&previous, tried.get(1)) {
                if number(result, "CombinedDPS") > before {
                    out.swaps.push(json!({ "from": from, "to": second, "dps": result["CombinedDPS"] }));
                }
            }
            let mut action = json!({
                "kind": "swap_support", "from": from, "to": to, "tried": TRIED, "worth": self.worth(from), "missing": missing_attributes(best),
                "cost": { "kind": "gems", "amount": 1 }, "effects": [effect("CombinedDPS", before, after)],
                "apply": { "swap": [from, to] }, "go": "#gems",
            });
            let about = |n: &&Note| (n.is_about_support(from) || n.is_about_support(to)) && self.subject.applies(n);
            let notes: Vec<Value> = self.notes.swap.iter().filter(about).map(|n| n.shown(self.patch)).collect();
            if !notes.is_empty() {
                action["notes"] = json!(notes);
            }
            out.actions.push(action);
            gems = swapped(&gems, from, to);
            before = after;
            previous = Some(to.clone());
        }
        Ok(out)
    }

    fn worth(&self, support: &str) -> f64 {
        let without = self.without.iter().find(|w| w["name"] == support);
        without.map_or(0.0, |w| (self.dps() - number(w, "dps")).round())
    }

    fn weakest_supports(&self) -> Vec<&str> {
        let utility = |name: &str| self.notes.utility.iter().any(|x| x == name);
        let mut weak: Vec<(&str, f64)> =
            self.without.iter().filter_map(|w| Some((w["name"].as_str()?, number(w, "dps")))).filter(|(name, _)| !utility(name)).collect();
        weak.sort_by(|a, b| b.1.total_cmp(&a.1));
        weak.into_iter().map(|(name, _)| name).collect()
    }

    /// Best replacements for `from`, with the previous swaps already made in `gems`.
    fn try_swaps(&self, pool: &mut Pool, gems: &[Gem], from: &str) -> Result<Vec<(String, Value)>> {
        let fits = |support: &'_ Value| {
            let name = support["name"].as_str()?;
            let taken = gems.iter().any(|g| g.name != from && family(&g.name) == family(name));
            (!taken && support["lineage"] != true && !self.notes.caveats.iter().any(|n| n.is_about_support(name))).then(|| name.to_string())
        };
        let jobs: Vec<Value> = self
            .supports
            .iter()
            .filter_map(fits)
            .take(TRIED)
            .map(|to| json!({ "name": to, "skill": paste_format(&swapped(gems, from, &to)) }))
            .collect();
        let mut results: Vec<(String, Value)> = pool.run(&jobs, &|_, _| {})?.into_accepted().collect();
        results.sort_by(|a, b| number(&b.1, "CombinedDPS").total_cmp(&number(&a.1, "CombinedDPS")).then_with(|| a.0.cmp(&b.0)));
        Ok(results)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tiers_share_a_family() {
        assert_eq!(family("Close Combat II"), family("Close Combat I"));
        assert_ne!(family("Chain III"), family("Retreat III"));
    }

    #[test]
    fn only_attributes_that_fall_short_are_listed() {
        let result = json!({ "Str": 10, "ReqStr": 25, "Dex": 50, "ReqDex": 40 });
        assert_eq!(Value::Object(missing_attributes(&result)), json!({ "Str": 15.0 }));
    }
}
