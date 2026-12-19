use crate::paths;
use serde::Serialize;
use serde_json::Value;
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

const PLANNER: &str = "Documents/My Games/Path of Exile 2/BuildPlanner";

pub struct Stage {
    pub name: String,
    pub plan: Value,
}

impl Stage {
    pub fn passives(&self) -> Vec<&str> {
        self.plan["passives"].as_array().into_iter().flatten().filter_map(|p| p["id"].as_str()).collect()
    }
}

/// Uma build baixada para o planner do jogo, com as etapas na ordem dos pontos de passiva.
#[derive(Serialize)]
pub struct Plan {
    pub id: String,
    pub title: String,
    pub author: String,
    pub link: String,
    /// "Shadow2": classe e número da ascendência, como o jogo grava
    pub ascendancy: String,
    #[serde(skip)]
    pub stages: Vec<Stage>,
    #[serde(skip)]
    modified: u64,
}

pub fn plans() -> Vec<Plan> {
    let files = paths::windows_homes().into_iter().flat_map(|home| fs::read_dir(home.join(PLANNER)).into_iter().flatten().flatten());
    group(files.filter_map(|file| {
        let name = file.file_name().to_string_lossy().strip_suffix(".build")?.to_string();
        let plan = serde_json::from_slice(&fs::read(file.path()).ok()?).ok()?;
        Some((name, plan, paths::modified(&file.path()).unwrap_or(0)))
    }))
}

fn group(files: impl Iterator<Item = (String, Value, u64)>) -> Vec<Plan> {
    let mut found: BTreeMap<String, Plan> = BTreeMap::new();
    for (file, plan, modified) in files {
        let text = |key: &str| plan[key].as_str().unwrap_or_default().to_string();
        let (stage, title) = split(&file);
        let id = Some(text("link")).filter(|l| !l.is_empty()).unwrap_or_else(|| file.clone());
        let entry = found.entry(id.clone()).or_insert_with(|| Plan {
            id,
            title: String::new(),
            author: text("author"),
            link: text("link"),
            ascendancy: text("ascendancy"),
            stages: Vec::new(),
            modified: 0,
        });
        if title.len() > entry.title.len() {
            entry.title = title.into();
        }
        entry.modified = entry.modified.max(modified);
        entry.stages.push(Stage { name: stage.into(), plan });
    }
    let mut plans: Vec<Plan> = found.into_values().collect();
    for plan in &mut plans {
        plan.stages.sort_by_key(|s| (s.passives().len(), s.name.clone()));
        if plan.title.is_empty() {
            plan.title = plan.stages[0].name.clone();
        }
    }
    plans.sort_by_key(|p| std::cmp::Reverse(p.modified));
    plans
}

/// "Act 2 - [1.0] Nome da build": etapa e título, que o jogo corta no tamanho do arquivo.
fn split(file: &str) -> (&str, &str) {
    match file.split_once(" - [") {
        Some((stage, title)) => (stage.trim(), title.split_once(']').map_or(title, |(_, t)| t).trim()),
        None => (file.trim(), ""),
    }
}

/// A build escolhida, senão a mais recente da mesma ascendência.
pub fn followed(plans: Vec<Plan>, chosen: Option<&str>, ascendancy: &str) -> Option<Plan> {
    let pick = plans.iter().position(|p| Some(p.id.as_str()) == chosen).or_else(|| plans.iter().position(|p| p.ascendancy == ascendancy))?;
    plans.into_iter().nth(pick)
}

/// "Infiltrator" -> "Shadow2", pelo nome do recorte da classe na arte da árvore.
pub fn ascendancy_key(root: &Path, ascendancy: &str) -> Option<String> {
    let tree: Value = serde_json::from_slice(&fs::read(root.join("design/tree.json")).ok()?).ok()?;
    Some(tree["art"]["asc"][ascendancy]["image"].as_str()?.replacen("class", "", 1).replace(":Class", ""))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn file(name: &str, link: &str, asc: &str, points: usize, modified: u64) -> (String, Value, u64) {
        let passives: Vec<Value> = (0..points).map(|i| json!({ "id": i.to_string() })).collect();
        (name.into(), json!({ "link": link, "author": "Autor", "ascendancy": asc, "passives": passives }), modified)
    }

    #[test]
    fn files_of_one_build_become_ordered_stages() {
        let plans = group(
            [
                file("Act 2 - [1.0] Lamina", "a", "Shadow2", 40, 1),
                file("Act 1 - [1.0] Lamina girat", "a", "Shadow2", 5, 2),
                file("Mapas - [1.0] Outra", "b", "Witch1", 90, 9),
            ]
            .into_iter(),
        );
        assert_eq!(plans.iter().map(|p| p.title.as_str()).collect::<Vec<_>>(), ["Outra", "Lamina girat"]);
        assert_eq!(plans[1].stages.iter().map(|s| s.name.as_str()).collect::<Vec<_>>(), ["Act 1", "Act 2"]);
    }

    #[test]
    fn plan_follows_the_choice_then_the_ascendancy() {
        let plans = || group([file("A - [1.0] X", "a", "Shadow2", 1, 1), file("B - [1.0] Y", "b", "Witch1", 1, 2)].into_iter());
        assert_eq!(followed(plans(), None, "Shadow2").unwrap().id, "a");
        assert_eq!(followed(plans(), Some("b"), "Shadow2").unwrap().id, "b");
        assert!(followed(plans(), None, "Monk1").is_none());
    }
}
