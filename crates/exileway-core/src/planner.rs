//! Guias do planner do jogo e referências guardadas no app, que usam os mesmos arquivos.

use crate::root::{modified_at, read_json, windows_homes};
use crate::{library, Root};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::cmp::Reverse;
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

const PLANNER: &str = "Documents/My Games/Path of Exile 2/BuildPlanner";
pub(crate) const EXTENSION: &str = ".build";

/// Um arquivo de guia escolhido pela pessoa.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct GuideFile {
    /// Nome do arquivo, com a etapa e o título.
    pub name: String,
    /// Conteúdo do arquivo.
    pub text: String,
}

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
    /// Etapas, da que tem menos passivas para a que tem mais.
    #[serde(skip)]
    pub stages: Vec<Stage>,
    /// Newest file, in milliseconds since 1970.
    pub modified: u64,
}

/// Um arquivo de guia com o guia a que pertence.
#[derive(Debug, Clone)]
pub(crate) struct Found {
    pub(crate) id: String,
    /// Nome do arquivo sem a extensão.
    pub(crate) file: String,
    pub(crate) plan: Value,
    pub(crate) modified: u64,
}

/// Todos os guias do planner do jogo e do app, do mais novo para o mais antigo.
pub fn plans(root: &Root) -> Vec<Plan> {
    let game = windows_homes().into_iter().flat_map(|home| read_folder(&home.join(PLANNER), None));
    // Os guias da pessoa não valem para o personagem de exemplo.
    group(game.filter(|_| !root.is_example()).chain(library::files(root)))
}

/// Os arquivos de guia de uma pasta; sem `id`, cada arquivo diz de que guia é.
pub(crate) fn read_folder(dir: &Path, id: Option<&str>) -> Vec<Found> {
    let files = fs::read_dir(dir).into_iter().flatten().flatten();
    let read = |file: fs::DirEntry| {
        let name = file.file_name().to_string_lossy().strip_suffix(EXTENSION)?.to_string();
        let plan = parse(&fs::read_to_string(file.path()).ok()?)?;
        let id = id.map_or_else(|| guide_id(&plan, &name), str::to_string);
        Some(Found { id, file: name, plan, modified: modified_at(&file.path()).unwrap_or(0) })
    };
    files.filter_map(read).collect()
}

pub(crate) fn parse(text: &str) -> Option<Value> {
    let plan: Value = serde_json::from_str(text.trim_start_matches('\u{feff}')).ok()?;
    plan["passives"].is_array().then_some(plan)
}

fn guide_id(plan: &Value, file: &str) -> String {
    plan["link"].as_str().filter(|link| !link.is_empty()).unwrap_or(file).into()
}

pub(crate) fn group(files: impl IntoIterator<Item = Found>) -> Vec<Plan> {
    let mut files: Vec<_> = files.into_iter().collect();
    // Com o mesmo guia no jogo e no app, vale a cópia mais nova de cada etapa.
    files.sort_by_key(|found| Reverse(found.modified));
    let mut found: BTreeMap<String, Plan> = BTreeMap::new();
    for Found { id, file, plan, modified } in files {
        let text = |key: &str| plan[key].as_str().unwrap_or_default().to_string();
        let (stage, title) = split(&file);
        let entry = found.entry(id.clone()).or_insert_with(|| Plan {
            id,
            title: String::new(),
            author: text("author"),
            link: text("link"),
            ascendancy: text("ascendancy"),
            stages: Vec::new(),
            modified: 0,
        });
        // Um arquivo sem link pode ser versão de um guia que tem.
        if entry.link.is_empty() {
            entry.link = text("link");
        }
        if entry.author.is_empty() {
            entry.author = text("author");
        }
        if title.len() > entry.title.len() {
            entry.title = title.into();
        }
        entry.modified = entry.modified.max(modified);
        if entry.stages.iter().all(|known| known.name != stage) {
            entry.stages.push(Stage { name: stage.into(), plan });
        }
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
pub(crate) fn split(file: &str) -> (&str, &str) {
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

    fn file(name: &str, link: &str, asc: &str, points: usize, modified: u64) -> Found {
        let passives: Vec<Value> = (0..points).map(|i| json!({ "id": i.to_string() })).collect();
        let plan = json!({ "link": link, "author": "Author", "ascendancy": asc, "passives": passives });
        Found { id: link.into(), file: name.into(), plan, modified }
    }

    #[test]
    fn files_of_one_build_become_ordered_stages() {
        let plans = group([
            file("Act 2 - [1.0] Spinning", "a", "Shadow2", 40, 1),
            file("Act 1 - [1.0] Spinning Bla", "a", "Shadow2", 5, 2),
            file("Maps - [1.0] Other", "b", "Witch1", 90, 9),
        ]);
        assert_eq!(plans.iter().map(|p| p.title.as_str()).collect::<Vec<_>>(), ["Other", "Spinning Bla"]);
        assert_eq!(plans[1].stages.iter().map(|s| s.name.as_str()).collect::<Vec<_>>(), ["Act 1", "Act 2"]);
    }

    #[test]
    fn newest_copy_of_a_stage_wins() {
        let plans = group([file("Act 1 - [1.0] X", "a", "Shadow2", 5, 1), file("Act 1 - [1.0] X", "a", "Shadow2", 7, 2)]);
        assert_eq!((plans[0].stages.len(), plans[0].stages[0].passives().len()), (1, 7));
    }

    #[test]
    fn plan_follows_the_choice_then_the_ascendancy() {
        let plans = || group([file("A - [1.0] X", "a", "Shadow2", 1, 1), file("B - [1.0] Y", "b", "Witch1", 1, 2)]);
        assert_eq!(followed(plans(), None, "Shadow2").unwrap().id, "a");
        assert_eq!(followed(plans(), Some("b"), "Shadow2").unwrap().id, "b");
        assert!(followed(plans(), None, "Monk1").is_none());
    }
}
