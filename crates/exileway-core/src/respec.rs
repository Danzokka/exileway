//! Troca de build: o caminho da árvore do personagem até a de um build guardado e o que falta antes de gastar.

use crate::collect::{highest, number, StageGoals, WantedItem, ATTRIBUTES};
use crate::planner::{self, Stage};
use crate::{library, Error, Result, Tools};
use exileway_pob::Character;
use serde_json::{json, Map, Value};
use std::collections::{BTreeMap, BTreeSet};

/// O plano da troca até uma etapa do build `id`; sem `stage`, até a última.
///
/// As etapas vêm sem números: cada `tree` delas é um cenário que o motor mede.
///
/// # Errors
///
/// Falha quando o build ou a etapa não existe, ou quando o motor para.
pub fn plan(tools: &mut Tools, id: &str, stage: Option<&str>) -> Result<Value> {
    let root = tools.root().clone();
    let build = root.active_build()?;
    let character = root.character(&build)?;
    let plan = planner::plans(&root).into_iter().find(|p| p.id == id).ok_or_else(|| Error::BuildNotFound(id.into()))?;
    let names: Vec<&str> = plan.stages.iter().map(|s| s.name.as_str()).collect();
    let wanted = match stage {
        Some(name) => plan.stages.iter().find(|s| s.name == name),
        None => plan.stages.last(),
    };
    let wanted = wanted.ok_or_else(|| Error::UnknownStage(names.join(", ")))?;

    let catalog = tools.ask_one(&build, json!({ "catalog": true }))?;
    let goals = StageGoals::from_plan(&wanted.plan, &catalog);
    let lookup = tools.ask_one(&build, json!({ "lookup": asked(&goals, wanted) }))?;
    let mut answer = json!({
        "title": plan.title, "stage": wanted.name, "stages": names, "skills": goals.skills, "slots": goals.slots,
        "needs": needs(&goals, &lookup, character.level), "class": null, "steps": [],
    });
    // O jogo não troca a classe, e a árvore de outra classe começa em outro lugar.
    let class = plan.ascendancy.trim_end_matches(|c: char| c.is_ascii_digit());
    if !class.is_empty() && class != character.class {
        answer["class"] = json!(class);
        return Ok(answer);
    }
    let original = (wanted.name == library::POB_STAGE).then(|| library::original(&root, id)).flatten();
    let nodes = nodes(wanted, &lookup["passives"], original.as_ref());
    let unmapped = wanted.passives().len() - nodes.len();
    let mut route = tools.ask_one(&build, json!({ "respec": { "nodes": nodes } }))?;
    answer["steps"] = route["stages"].take();
    route["unknown"] = json!(unmapped + route["unknown"].as_array().map_or(0, Vec::len));
    for key in ["gone", "came", "twice", "spare", "undecided", "unknown", "unreachable", "other_ascendancy"] {
        answer["points"][key] = route[key].take();
    }
    Ok(answer)
}

/// O que o motor precisa dizer sobre a etapa: requisitos de gemas e bases e o número de cada passiva.
fn asked(goals: &StageGoals, stage: &Stage) -> Value {
    let gems: BTreeSet<&str> = goals.skills.iter().flat_map(|s| s.supports.iter().chain([&s.name])).map(String::as_str).collect();
    let (uniques, bases): (Vec<_>, Vec<_>) = goals.slots.iter().filter_map(WantedItem::from_slot).partition(|item| item.unique);
    let names = |items: Vec<WantedItem<'_>>| items.iter().map(|item| item.name.to_string()).collect::<BTreeSet<_>>();
    json!({ "gems": gems, "uniques": names(uniques), "bases": names(bases), "passives": stage.passives() })
}

/// Cada passiva com o conjunto de armas e o atributo escolhido, quando o build diz.
fn nodes(stage: &Stage, ids: &Value, original: Option<&Character>) -> Vec<Value> {
    let (mut sets, mut attributes) = (BTreeMap::new(), BTreeMap::new());
    for choice in original.iter().flat_map(|character| &character.setup) {
        let Some((key, list)) = choice.split_once('=') else { continue };
        let listed = list.split(',').filter_map(|id| id.trim().parse::<u64>().ok());
        match key {
            "WeaponSet1 nodes" => sets.extend(listed.map(|id| (id, 1))),
            "WeaponSet2 nodes" => sets.extend(listed.map(|id| (id, 2))),
            "AttributeOverride strNodes" => attributes.extend(listed.map(|id| (id, "Str"))),
            "AttributeOverride dexNodes" => attributes.extend(listed.map(|id| (id, "Dex"))),
            "AttributeOverride intNodes" => attributes.extend(listed.map(|id| (id, "Int"))),
            _ => {}
        }
    }
    let entry = |passive: &Value| {
        let id = ids[passive["id"].as_str()?].as_u64()?;
        // O arquivo é de outra pessoa: só um conjunto que existe passa.
        let set = passive["weapon_set"].as_u64().filter(|set| *set <= 2).or_else(|| sets.get(&id).copied()).unwrap_or(0);
        Some(json!({ "id": id, "set": set, "attribute": attributes.get(&id) }))
    };
    stage.plan["passives"].as_array().into_iter().flatten().filter_map(entry).collect()
}

/// Nível, atributos e Spirit que as gemas e os itens do build pedem de um personagem deste nível.
fn needs(goals: &StageGoals, lookup: &Value, level: u32) -> Value {
    let rows = |name: &str| lookup["gems"][name].as_array().map(Vec::as_slice).unwrap_or_default();
    let usable = |name: &str| rows(name).iter().rev().find(|row| number(row, "char") <= f64::from(level)).or_else(|| rows(name).first());
    let supports: Vec<&str> = goals.skills.iter().flat_map(|s| &s.supports).map(String::as_str).collect();
    let skills = goals.skills.iter().map(|s| s.name.as_str());

    let mut levels = BTreeMap::new();
    for name in skills.clone().chain(supports.iter().copied()) {
        levels.extend(rows(name).first().map(|row| (name, number(row, "char"))));
    }
    for item in goals.slots.iter().filter_map(WantedItem::from_slot) {
        let base = if item.unique { lookup["uniques"][item.name].as_str().unwrap_or_default() } else { item.name };
        levels.insert(item.name, number(&lookup["bases"][base], "level"));
    }
    levels.retain(|_, needed| *needed > f64::from(level));

    let (max, driver) = highest(&goals.needs_with(lookup, |name| usable(name).and_then(|row| row["level"].as_u64()).unwrap_or(1)));
    let attribute = |name: &str| {
        // O jogo soma os suportes de todas as skills num requisito só.
        let together: f64 = supports.iter().filter_map(|s| rows(s).first()).map(|row| number(row, name)).sum();
        let alone = max[name].as_f64().unwrap_or(0.0);
        let (need, what) = if together > alone { (together, &Value::Null) } else { (alone, &driver[name]) };
        (name.to_string(), json!({ "need": need, "what": what }))
    };
    json!({
        "levels": levels.iter().map(|(what, level)| json!({ "what": what, "level": level })).collect::<Vec<_>>(),
        "attributes": ATTRIBUTES.into_iter().map(attribute).collect::<Map<_, _>>(),
        "spirit": skills.filter_map(usable).map(|row| number(row, "spirit")).sum::<f64>(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn what_blocks_the_change_is_known_before_it_starts() {
        let row = |level: u32, char: u32, int: u32, spirit: u32| json!({ "level": level, "char": char, "Str": 0, "Dex": 0, "Int": int, "spirit": spirit });
        let lookup = json!({
            "gems": { "Aura": [row(1, 4, 9, 30), row(2, 20, 40, 30), row(3, 50, 90, 30)], "Late": [row(1, 65, 0, 0)], "One": [row(1, 0, 25, 0)], "Two": [row(1, 0, 25, 0)] },
            "bases": { "Big Hat": { "level": 70, "Str": 30, "Dex": 0, "Int": 0 } }, "uniques": { "Crown": "Big Hat" },
        });
        let ids = |names: &[&str]| names.iter().map(|n| json!({ "id": n })).collect::<Vec<_>>();
        let plan = json!({
            "skills": [{ "id": "Aura", "support_skills": ids(&["One", "Two"]) }, { "id": "Late" }],
            "inventory_slots": [{ "inventory_id": "Helm1", "unique_name": "Crown" }],
        });
        let goals = StageGoals::from_plan(&plan, &json!({ "gems": {} }));
        let found = needs(&goals, &lookup, 30);
        assert_eq!(found["levels"], json!([{ "what": "Crown", "level": 70.0 }, { "what": "Late", "level": 65.0 }]));
        assert_eq!(found["spirit"], 30.0);
        assert_eq!(found["attributes"]["Str"], json!({ "need": 30.0, "what": "Crown" }));
        // Dois suportes de 25 pedem mais do que a gema de 40 que este nível usa.
        assert_eq!(found["attributes"]["Int"], json!({ "need": 50.0, "what": null }));
        assert_eq!(needs(&goals, &lookup, 90)["attributes"]["Int"], json!({ "need": 90.0, "what": "Aura" }));
    }

    #[test]
    fn weapon_sets_and_attributes_come_from_whoever_knows_them() {
        let xml = r#"<P><Tree activeSpec="1"><Spec nodes="7,8,9"><WeaponSet1 nodes="7"/>
            <Overrides><AttributeOverride strNodes="" dexNodes="8" intNodes=""/></Overrides></Spec></Tree></P>"#;
        let passives =
            json!([{ "id": "a" }, { "id": "b" }, { "id": "c", "weapon_set": 2 }, { "id": "gone" }, { "id": "a", "weapon_set": 9 }]);
        let stage = Stage { name: "Build".into(), plan: json!({ "passives": passives }) };
        let found = nodes(&stage, &json!({ "a": 7, "b": 8, "c": 9 }), Some(&Character::from_xml(xml).unwrap()));
        let brief: Vec<_> =
            found.iter().map(|n| (n["id"].as_u64().unwrap(), n["set"].as_u64().unwrap(), n["attribute"].as_str())).collect();
        assert_eq!(brief, [(7, 1, None), (8, 0, Some("Dex")), (9, 2, None), (7, 1, None)]);
    }
}
