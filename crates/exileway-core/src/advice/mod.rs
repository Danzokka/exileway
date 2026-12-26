mod notes;
mod path;
mod swaps;

use crate::collect::{number, GearPiece, Pool, Results, StageGoals, ATTRIBUTES};
use crate::Result;
use exileway_pob::{paste_format, Character, Gem};
use exileway_trade::search_link;
use serde_json::{json, Map, Value};
use swaps::{swapped, Swaps};

pub(crate) use notes::{Notes, Subject};

/// Resistance stat, its name in a mod line and in a trade filter.
const RESISTS: [(&str, &str, &str); 3] =
    [("FireResist", "Fire", "fire"), ("ColdResist", "Cold", "cold"), ("LightningResist", "Lightning", "lightning")];
const RESIST_CAP: f64 = 75.0;
/// Slot and its trade category.
const REPLACEABLE: [(&str, &str); 8] = [
    ("Helmet", "armour.helmet"),
    ("Body Armour", "armour.chest"),
    ("Gloves", "armour.gloves"),
    ("Boots", "armour.boots"),
    ("Amulet", "accessory.amulet"),
    ("Ring 1", "accessory.ring"),
    ("Ring 2", "accessory.ring"),
    ("Belt", "accessory.belt"),
];
const PLANNED_STAGES: usize = 2;

/// What the collection already knows when the advice starts.
#[derive(Debug)]
pub(crate) struct Facts<'a> {
    pub(crate) character: &'a Character,
    pub(crate) main: &'a [Gem],
    pub(crate) league: &'a str,
    /// Whether the player follows a planner build.
    pub(crate) followed: bool,
    pub(crate) base: &'a Value,
    pub(crate) first: &'a Results,
    pub(crate) catalog: &'a Value,
    pub(crate) lookup: &'a Value,
    pub(crate) notes: &'a Notes,
    pub(crate) subject: Subject<'a>,
    /// Versão do jogo que o Path of Building conhece.
    pub(crate) patch: &'a str,
    pub(crate) gear: &'a [GearPiece],
    /// Supports that work on the main skill, from the highest DPS to the lowest.
    pub(crate) supports: &'a [Value],
    pub(crate) without: &'a [Value],
    pub(crate) gem_levels: &'a [Value],
    pub(crate) goals: &'a [StageGoals],
}

/// Next steps as data; the interface writes the sentences.
#[derive(Debug)]
pub(crate) struct Advice {
    pub(crate) actions: Vec<Value>,
    /// O que o Path of Building não mede, separado dos passos medidos.
    pub(crate) notes: Vec<Value>,
    pub(crate) swaps: Vec<Value>,
    pub(crate) combined: Value,
    /// Stats after each step that Path of Building can measure, on top of the previous ones.
    pub(crate) path: Vec<Value>,
}

fn effect(stat: &str, from: f64, to: f64) -> Value {
    json!({ "stat": stat, "from": from, "to": to })
}

fn resists(result: &Value) -> [f64; 3] {
    RESISTS.map(|(stat, _, _)| number(result, stat).round())
}

fn resists_effect(before: &Value, after: &Value) -> Value {
    json!({ "stat": "Resists", "from": resists(before), "to": resists(after) })
}

fn stat_effect(stat: &str, before: &Value, after: &Value) -> Value {
    effect(stat, number(before, stat), number(after, stat))
}

/// Next steps, support swaps and the effect of everything together, measured in Path of Building.
pub(crate) fn build(facts: &Facts<'_>, pool: &mut Pool) -> Result<Advice> {
    let quests: Map<String, Value> =
        facts.catalog["quests"].as_array().into_iter().flatten().filter_map(|k| Some((k.as_str()?.to_string(), json!(true)))).collect();
    let after_quests = if quests.is_empty() { facts.base.clone() } else { pool.run_one(json!({ "name": "quests", "config": quests }))? };
    let missing = missing_resists(&after_quests);
    let cap_mods: Vec<String> = missing.iter().map(|m| format!("+{}% to {} Resistance", m.gap, m.name)).collect();
    let cap_mods = cap_mods.join("\n");

    let quest_action = (!quests.is_empty()).then(|| facts.quest_rewards(&quests, &after_quests));
    let (measured_notes, notes) = facts.notes_that_apply(pool)?;
    let gear_action = if missing.is_empty() {
        None
    } else {
        let capped = pool.run_one(json!({ "name": "capped", "config": quests, "mods": cap_mods }))?;
        Some(facts.cap_resists(&after_quests, &capped, &missing, &cap_mods))
    };
    let Swaps { swaps, actions: swap_actions } = facts.support_swaps(pool)?;
    let (disabled, skill_actions) = facts.unplanned_skills(number(&after_quests, "SpiritUnreserved"));

    let mut parts = Vec::new();
    let mut everything = json!({ "name": "all", "config": quests, "mods": cap_mods, "disable": disabled });
    if let Some(swap) = swaps.first() {
        parts.push("first_swap");
        let (from, to) = (swap["from"].as_str().unwrap_or_default(), swap["to"].as_str().unwrap_or_default());
        everything["skill"] = json!(paste_format(&swapped(facts.main, from, to)));
    }
    parts.extend(quest_action.is_some().then_some("quest_rewards"));
    parts.extend(gear_action.is_some().then_some("capped_resists"));
    parts.extend((!disabled.is_empty()).then_some("skills_off"));
    let all = pool.run_one(everything)?;
    let pair = |stat: &str| json!([number(facts.base, stat).round(), number(&all, stat).round()]);

    let mut swap_actions = swap_actions.into_iter();
    let mut actions: Vec<Value> = quest_action.into_iter().collect();
    actions.extend(gear_action);
    actions.extend(swap_actions.next());
    actions.extend(facts.raise_gem());
    actions.extend(measured_notes);
    actions.extend(swap_actions);
    actions.extend(skill_actions);
    Ok(Advice {
        path: path::walk(facts.main, &actions, pool)?,
        actions,
        notes,
        swaps,
        combined: json!({
            "DPS": pair("CombinedDPS"), "Life": pair("Life"), "TotalEHP": pair("TotalEHP"),
            "SpiritUnreserved": pair("SpiritUnreserved"), "Resists": [resists(facts.base), resists(&all)], "parts": parts,
        }),
    })
}

/// A resistance below the cap.
#[derive(Debug, Clone, Copy, PartialEq)]
struct Missing {
    name: &'static str,
    filter: &'static str,
    gap: f64,
}

fn missing_resists(result: &Value) -> Vec<Missing> {
    let all = RESISTS.iter().map(|(stat, name, filter)| Missing { name, filter, gap: RESIST_CAP - number(result, stat) });
    let mut missing: Vec<Missing> = all.filter(|m| m.gap > 0.0).collect();
    missing.sort_by(|a, b| b.gap.total_cmp(&a.gap));
    missing
}

impl Facts<'_> {
    fn dps(&self) -> f64 {
        number(self.base, "CombinedDPS")
    }

    fn quest_rewards(&self, quests: &Map<String, Value>, after: &Value) -> Value {
        json!({
            "kind": "quest_rewards", "count": quests.len(), "cost": { "kind": "free" }, "apply": { "config": quests },
            "effects": [
                stat_effect("SpiritUnreserved", self.base, after),
                resists_effect(self.base, after),
                stat_effect("TotalEHP", self.base, after),
            ],
        })
    }

    /// Anotações que valem para o personagem: as que o Path of Building mede como ganho e as outras.
    fn notes_that_apply(&self, pool: &mut Pool) -> Result<(Vec<Value>, Vec<Value>)> {
        let (mut measured, mut unmeasured) = (Vec::new(), Vec::new());
        for note in self.notes.actions.iter().filter(|n| self.subject.applies(n)) {
            let mut action = note.shown(self.patch);
            action["kind"] = json!("note");
            if let Some(link) = note.link(self.league, self.wearable()) {
                action["links"] = json!([{ "label": "Trade", "url": link }]);
            }
            let Some(node) = note.get("node").as_u64() else {
                action["effects"] = json!(note.get("effects").as_array().cloned().unwrap_or_default());
                unmeasured.push(action);
                continue;
            };
            let gain = number(&pool.run_one(json!({ "name": "node", "nodes": [node] }))?, "CombinedDPS");
            if gain > self.dps() {
                action["effects"] = json!([effect("CombinedDPS", self.dps(), gain)]);
                action["apply"] = json!({ "nodes": [node] });
                measured.push(action);
            }
        }
        Ok((measured, unmeasured))
    }

    /// Filtros de requisito do trade para o que o personagem já consegue usar.
    fn wearable(&self) -> Value {
        let mut required = Map::new();
        required.insert("lvl".into(), json!({ "max": self.character.level }));
        required.extend(ATTRIBUTES.map(|a| (a.to_lowercase(), json!({ "max": number(self.base, a) }))));
        Value::Object(required)
    }

    fn cap_resists(&self, before: &Value, capped: &Value, missing: &[Missing], mods: &str) -> Value {
        let weakest = self.weakest_gear();
        let pieces: Vec<Value> = weakest.iter().map(|(piece, _)| json!({ "slot": piece.slot, "name": piece.item.name })).collect();
        let links: Vec<Value> = weakest
            .iter()
            .map(|(piece, category)| json!({ "slot": piece.slot, "url": self.replacement_link(&piece.slot, category, missing) }))
            .collect();
        json!({
            "kind": "cap_resists", "pieces": pieces, "cost": { "kind": "trade" }, "apply": { "mods": mods },
            "effects": [resists_effect(before, capped), stat_effect("TotalEHP", before, capped)], "links": links,
        })
    }

    /// The two pieces that hold the least DPS and effective life, with their trade category.
    fn weakest_gear(&self) -> Vec<(&GearPiece, &'static str)> {
        let held = |piece: &GearPiece| {
            let dps = piece.lost("CombinedDPS") / self.dps().max(1.0);
            -(dps + piece.lost("TotalEHP") / number(self.base, "TotalEHP").max(1.0))
        };
        let equipped = |(slot, category): &(&str, &'static str)| Some((self.gear.iter().find(|p| p.slot == *slot)?, *category));
        let mut found: Vec<_> = REPLACEABLE.iter().filter_map(equipped).collect();
        found.sort_by(|a, b| held(a.0).total_cmp(&held(b.0)));
        found.truncate(2);
        found
    }

    fn replacement_link(&self, slot: &str, category: &str, missing: &[Missing]) -> String {
        let pseudo = |id: &str, min: f64| json!({ "id": format!("pseudo.pseudo_{id}"), "value": { "min": min } });
        let mut filters = vec![pseudo("total_life", 60.0)];
        if slot == "Boots" {
            filters.push(pseudo("increased_movement_speed", 20.0));
        }
        filters.extend(missing.iter().take(2).map(|m| pseudo(&format!("total_{}_resistance", m.filter), 25.0)));
        let query = json!({
            "stats": [{ "type": "and", "filters": filters }],
            "filters": { "req_filters": { "filters": self.wearable() }, "type_filters": { "filters": { "category": { "option": category } } } },
        });
        search_link(self.league, &query)
    }

    /// The highest level of the main gem that the character can already use.
    fn raise_gem(&self) -> Option<Value> {
        let gem = &self.main[0];
        let usable = |r: &&Value| {
            number(r, "level") <= 20.0
                && number(r, "char") <= self.character.level.into()
                && ATTRIBUTES.iter().all(|a| number(r, a) <= number(self.base, a))
        };
        let best = self.lookup["gems"][&gem.name].as_array()?.iter().rev().find(usable)?;
        if number(best, "level") <= gem.level.into() {
            return None;
        }
        let dps = self.gem_levels.iter().find(|g| g["level"] == best["level"]).map(|g| number(g, "dps")).filter(|dps| *dps > self.dps())?;
        Some(json!({
            "kind": "raise_gem", "gem": gem.name, "from": gem.level, "to": best["level"], "characterLevel": self.character.level,
            "cost": { "kind": "gems", "amount": 1 }, "effects": [effect("CombinedDPS", self.dps(), dps)],
            "apply": { "gemLevel": best["level"] }, "go": "#gems",
        }))
    }

    /// Skills outside the followed build to turn off until the Spirit is no longer negative.
    fn unplanned_skills(&self, mut spirit: f64) -> (Vec<usize>, Vec<Value>) {
        let planned = |name: &str| self.goals.iter().rev().take(PLANNED_STAGES).any(|g| g.skills.iter().any(|s| s.name == name));
        let mut extra: Vec<(usize, &str, f64)> = Vec::new();
        for (i, group) in self.character.groups.iter().enumerate() {
            let (Some(gem), Some(result)) = (group.gems.first(), self.first.get(&format!("off|{}", i + 1))) else { continue };
            let freed = number(result, "SpiritUnreserved") - number(self.base, "SpiritUnreserved");
            if self.followed && result["error"].is_null() && freed > 0.0 && !planned(&gem.name) {
                extra.push((i + 1, &gem.name, freed));
            }
        }
        extra.sort_by(|a, b| b.2.total_cmp(&a.2));
        let (mut disabled, mut actions) = (Vec::new(), Vec::new());
        for (index, name, freed) in extra {
            if spirit >= 0.0 {
                break;
            }
            let keep = self.notes.keep.iter().find(|n| n.is_about_gem(name) && self.subject.applies(n));
            let mut action = json!({
                "kind": "disable_skill", "gem": name, "reserved": freed, "cost": { "kind": "free" },
                "effects": [effect("SpiritUnreserved", spirit, spirit + freed)], "apply": { "disable": [index] }, "go": "#gems",
            });
            if let Some(keep) = keep {
                action["after"] = keep.get("after").clone();
                action["notes"] = json!([keep.shown(self.patch)]);
            }
            actions.push(action);
            spirit += freed;
            disabled.push(index);
        }
        (disabled, actions)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn biggest_resistance_gap_comes_first() {
        let missing = missing_resists(&json!({ "FireResist": 70, "ColdResist": 75, "LightningResist": -10 }));
        assert_eq!(missing.iter().map(|m| (m.filter, m.gap)).collect::<Vec<_>>(), [("lightning", 85.0), ("fire", 5.0)]);
    }
}
