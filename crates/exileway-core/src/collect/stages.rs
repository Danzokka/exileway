use crate::collect::{number, ATTRIBUTES};
use exileway_pob::Character;
use serde::Serialize;
use serde_json::{json, Map, Value};

const STAGE_GEM_LEVEL: u64 = 20;

/// Skills and wanted items of a stage.
#[derive(Debug, Clone)]
pub(crate) struct StageGoals {
    pub(crate) skills: Vec<StageSkill>,
    pub(crate) slots: Vec<Value>,
}

/// A skill that the stage uses.
#[derive(Debug, Clone, Serialize)]
pub(crate) struct StageSkill {
    pub(crate) name: String,
    pub(crate) level: Option<Vec<u64>>,
    pub(crate) supports: Vec<String>,
}

impl StageGoals {
    pub(crate) fn from_plan(plan: &Value, catalog: &Value) -> Self {
        let name = |v: &Value| skill_name(catalog, v["id"].as_str().unwrap_or_default());
        let skills = array(&plan["skills"]).map(|s| StageSkill {
            name: name(s),
            level: interval(&s["level_interval"]),
            supports: array(&s["support_skills"]).map(name).collect(),
        });
        let mut slots: Vec<Value> = array(&plan["inventory_slots"]).cloned().collect();
        // The planner file comes from a third party, and its links must not pass as ours.
        slots.iter_mut().filter_map(Value::as_object_mut).for_each(|slot| drop(slot.shift_remove("trade")));
        StageGoals { skills: skills.collect(), slots }
    }

    pub(crate) fn from_character(character: &Character) -> Self {
        let skills = character.groups.iter().filter_map(|g| g.gems.split_first()).map(|(skill, supports)| StageSkill {
            name: skill.name.clone(),
            level: None,
            supports: supports.iter().map(|s| s.name.clone()).collect(),
        });
        StageGoals { skills: skills.collect(), slots: Vec::new() }
    }

    pub(crate) fn needs(&self, lookup: &Value) -> Vec<Need> {
        self.needs_with(lookup, |_| STAGE_GEM_LEVEL)
    }

    /// Os requisitos com cada gema no nível que `gem_level` disser.
    pub(crate) fn needs_with(&self, lookup: &Value, gem_level: impl Fn(&str) -> u64) -> Vec<Need> {
        let gems = self.skills.iter().filter_map(|s| Need::for_gem(lookup, &s.name, gem_level(&s.name)));
        let items = self.slots.iter().filter_map(|slot| {
            let wanted = WantedItem::from_slot(slot)?;
            let base = if wanted.unique { lookup["uniques"][wanted.name].as_str()? } else { wanted.name };
            Need::for_item(lookup, wanted.name, base, slot["inventory_id"].as_str())
        });
        gems.chain(items).collect()
    }
}

fn array(v: &Value) -> impl Iterator<Item = &Value> {
    v.as_array().into_iter().flatten()
}

fn skill_name(catalog: &Value, id: &str) -> String {
    let id = id.rsplit('/').next().unwrap_or(id);
    let gems = || catalog["gems"].as_object().into_iter().flatten();
    let known = gems().filter(|(_, g)| g["id"] == id).map(|(name, _)| name).min();
    let bare = id.replace("SkillGem", "").replace("SupportGem", "");
    let squeezed = bare.trim_start_matches("Ascendancy").to_lowercase();
    let same = |name: &&String| name.chars().filter(|c| c.is_alphanumeric()).collect::<String>().to_lowercase() == squeezed;
    known.or_else(|| gems().map(|(name, _)| name).find(same)).cloned().unwrap_or(bare)
}

/// The planner file comes from a third party: only a list of whole numbers goes through.
fn interval(v: &Value) -> Option<Vec<u64>> {
    v.as_array()?.iter().map(Value::as_u64).collect::<Option<Vec<_>>>().filter(|l| !l.is_empty())
}

/// Unique or base that a stage asks for in a slot.
#[derive(Debug, Clone, Copy, PartialEq)]
pub(crate) struct WantedItem<'a> {
    pub(crate) name: &'a str,
    pub(crate) unique: bool,
}

impl<'a> WantedItem<'a> {
    pub(crate) fn from_slot(slot: &'a Value) -> Option<Self> {
        if let Some(name) = slot["unique_name"].as_str().filter(|n| !n.is_empty()) {
            return Some(WantedItem { name, unique: true });
        }
        let name = slot["additional_text"].as_str()?.lines().next()?.trim();
        (!name.is_empty()).then_some(WantedItem { name, unique: false })
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
enum NeedKind {
    Gem,
    Item,
}

/// Attributes that a gem or an item requires.
#[derive(Debug, Clone, Serialize)]
pub(crate) struct Need {
    what: String,
    kind: NeedKind,
    level: Value,
    #[serde(flatten)]
    attributes: Map<String, Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    slot: Option<String>,
}

impl Need {
    fn new(what: &str, kind: NeedKind, level: Value, required: &Value, slot: Option<&str>) -> Option<Self> {
        ATTRIBUTES.iter().any(|a| number(required, a) != 0.0).then(|| Need {
            what: what.into(),
            kind,
            level,
            attributes: ATTRIBUTES.map(|a| (a.to_string(), required[a].clone())).into_iter().collect(),
            slot: slot.map(str::to_string),
        })
    }

    pub(crate) fn for_gem(lookup: &Value, name: &str, level: u64) -> Option<Self> {
        let required = lookup["gems"][name].as_array()?.iter().rev().find(|r| r["level"].as_u64().unwrap_or(0) <= level)?;
        Need::new(name, NeedKind::Gem, json!(level), required, None)
    }

    pub(crate) fn for_item(lookup: &Value, name: &str, base: &str, slot: Option<&str>) -> Option<Self> {
        let required = lookup["bases"].get(base)?;
        Need::new(name, NeedKind::Item, required["level"].clone(), required, slot)
    }

    fn attribute(&self, name: &str) -> f64 {
        self.attributes[name].as_f64().unwrap_or(0.0)
    }
}

/// Highest requirement of each attribute and what asks for it.
pub(crate) fn highest(needs: &[Need]) -> (Map<String, Value>, Map<String, Value>) {
    let (mut max, mut driver) = (Map::new(), Map::new());
    for name in ATTRIBUTES {
        let top = needs.iter().map(|n| n.attribute(name)).fold(0.0, f64::max);
        let asks = needs.iter().find(|n| top > 0.0 && n.attribute(name) == top);
        max.insert(name.into(), json!(top as i64));
        driver.insert(name.into(), json!(asks.map(|n| &n.what)));
    }
    (max, driver)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn links_of_the_planner_file_are_dropped() {
        let plan = json!({ "inventory_slots": [{ "unique_name": "Wanderlust", "trade": "javascript:alert(1)" }] });
        let goals = StageGoals::from_plan(&plan, &json!({}));
        assert_eq!(goals.slots, [json!({ "unique_name": "Wanderlust" })]);
        assert_eq!(WantedItem::from_slot(&goals.slots[0]), Some(WantedItem { name: "Wanderlust", unique: true }));
    }

    #[test]
    fn highest_need_names_its_driver() {
        let lookup =
            json!({ "gems": { "A": [{ "level": 1, "Str": 5, "Dex": 0, "Int": 0 }], "B": [{ "level": 1, "Str": 9, "Dex": 0, "Int": 0 }] } });
        let needs: Vec<Need> = ["A", "B"].iter().filter_map(|n| Need::for_gem(&lookup, n, 20)).collect();
        let (max, driver) = highest(&needs);
        assert_eq!((&max["Str"], &driver["Str"], &driver["Dex"]), (&json!(9), &json!("B"), &Value::Null));
    }
}
