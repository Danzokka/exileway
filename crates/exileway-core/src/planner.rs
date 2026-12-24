//! Builds downloaded to the planner of the game.

use crate::root::{modified_at, read_json, windows_homes};
use crate::Root;
use serde::Serialize;
use serde_json::Value;
use std::cmp::Reverse;
use std::collections::BTreeMap;
use std::fs;

const PLANNER: &str = "Documents/My Games/Path of Exile 2/BuildPlanner";

/// One file of a planner build.
#[derive(Debug, Clone, PartialEq)]
pub struct Stage {
    /// Name such as `Act 2`.
    pub name: String,
    /// Content of the file, as the game wrote it.
    pub plan: Value,
}

impl Stage {
    /// Identifiers of the passives of this stage.
    pub fn passives(&self) -> Vec<&str> {
        self.plan["passives"].as_array().into_iter().flatten().filter_map(|p| p["id"].as_str()).collect()
    }
}

/// A build with its stages ordered by passive points.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct Plan {
    /// Link of the guide, or the file name when it has none.
    pub id: String,
    /// Title, possibly cut by the game.
    pub title: String,
    /// Author of the guide.
    pub author: String,
    /// Address of the guide, exactly as the third-party file says: check it before opening.
    pub link: String,
    /// Class and ascendancy number as the game writes them, such as `Shadow2`.
    pub ascendancy: String,
    /// Stages, from the fewest to the most passives.
    #[serde(skip)]
    pub stages: Vec<Stage>,
    #[serde(skip)]
    modified: u64,
}

/// Every planner build on this machine, newest first.
pub fn plans() -> Vec<Plan> {
    let files = windows_homes().into_iter().flat_map(|home| fs::read_dir(home.join(PLANNER)).into_iter().flatten().flatten());
    group(files.filter_map(|file| {
        let name = file.file_name().to_string_lossy().strip_suffix(".build")?.to_string();
        let plan = serde_json::from_slice(&fs::read(file.path()).ok()?).ok()?;
        Some((name, plan, modified_at(&file.path()).unwrap_or(0)))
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
    plans.sort_by_key(|p| Reverse(p.modified));
    plans
}

/// Splits "Act 2 - [1.0] Build name" into stage and title, which the game cuts to fit the file name.
fn split(file: &str) -> (&str, &str) {
    match file.split_once(" - [") {
        Some((stage, title)) => (stage.trim(), title.split_once(']').map_or(title, |(_, t)| t).trim()),
        None => (file.trim(), ""),
    }
}

/// The chosen build, or the newest one of the same ascendancy.
pub fn followed(plans: Vec<Plan>, chosen: Option<&str>, ascendancy: &str) -> Option<Plan> {
    let pick =
        plans.iter().position(|p| Some(p.id.as_str()) == chosen).or_else(|| plans.iter().position(|p| p.ascendancy == ascendancy))?;
    plans.into_iter().nth(pick)
}

/// Turns "Infiltrator" into "Shadow2", using the name of the class picture in the tree art.
pub fn ascendancy_key(root: &Root, ascendancy: &str) -> Option<String> {
    let tree: Value = read_json(&root.ui().join("tree.json")).ok()?;
    Some(tree["art"]["asc"][ascendancy]["image"].as_str()?.replacen("class", "", 1).replace(":Class", ""))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn file(name: &str, link: &str, asc: &str, points: usize, modified: u64) -> (String, Value, u64) {
        let passives: Vec<Value> = (0..points).map(|i| json!({ "id": i.to_string() })).collect();
        (name.into(), json!({ "link": link, "author": "Author", "ascendancy": asc, "passives": passives }), modified)
    }

    #[test]
    fn files_of_one_build_become_ordered_stages() {
        let plans = group(
            [
                file("Act 2 - [1.0] Spinning", "a", "Shadow2", 40, 1),
                file("Act 1 - [1.0] Spinning Bla", "a", "Shadow2", 5, 2),
                file("Maps - [1.0] Other", "b", "Witch1", 90, 9),
            ]
            .into_iter(),
        );
        assert_eq!(plans.iter().map(|p| p.title.as_str()).collect::<Vec<_>>(), ["Other", "Spinning Bla"]);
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
