//! Builds de outras pessoas guardados como referência, com as versões antigas e o que mudou entre elas.

use crate::planner::{ascendancy_key, group, parse, read_folder, split, Found, GuideFile, Plan, Stage, EXTENSION};
use crate::root::{read_json, write_atomic};
use crate::{share, Error, Result, Root};
use exileway_pob::{Character, Item};
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::cmp::Reverse;
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::fs;
use std::path::{Path, PathBuf};

const GUIDES: &str = "guides";
const REMOVED: &str = "removed";
const VERSIONS: &str = "versions";
/// De que guia é a pasta, porque um arquivo sem link não diz.
const LABEL: &str = "reference.json";
/// O build como chegou, para quando a conversão aprender algo novo.
const ORIGINAL: &str = "original.xml";
pub(crate) const POB_STAGE: &str = "Build";
pub(crate) const TREE: &str = "vendor/pob/src/TreeData/1_0/tree.lua";
pub(crate) const GEMS: &str = "vendor/pob/src/Data/Gems.lua";
const MAX_BYTES: usize = 1024 * 1024;
const MAX_FILES: usize = 100;
const MAX_NAME: usize = 100;
const MAX_LINK: usize = 500;
/// Espaços do Path of Building e os mesmos no planner do jogo.
const SLOTS: [(&str, &str, u32); 17] = [
    ("Weapon 1", "Weapon1", 0),
    ("Weapon 2", "Offhand1", 0),
    ("Weapon 1 Swap", "Weapon2", 0),
    ("Weapon 2 Swap", "Offhand2", 0),
    ("Helmet", "Helm1", 0),
    ("Body Armour", "BodyArmour1", 0),
    ("Gloves", "Gloves1", 0),
    ("Boots", "Boots1", 0),
    ("Amulet", "Amulet1", 0),
    ("Belt", "Belt1", 0),
    ("Ring 1", "Ring1", 0),
    ("Ring 2", "Ring2", 0),
    ("Flask 1", "Flask1", 0),
    ("Flask 2", "Flask1", 1),
    ("Charm 1", "Charm1", 0),
    ("Charm 2", "Charm1", 1),
    ("Charm 3", "Charm1", 2),
];

/// O que a pessoa trouxe: arquivos do planner do jogo, ou código, link ou XML do Path of Building.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(default)]
pub struct Source {
    /// Planner files, one per stage.
    pub files: Vec<GuideFile>,
    /// Código, link ou XML do Path of Building; não vale quando há arquivos.
    pub text: String,
    /// Página de onde o build veio, quando a pessoa a colou antes do código.
    pub link: String,
}

impl Source {
    /// Troca um código ou link pelo XML dele, para o site responder só uma vez.
    ///
    /// # Errors
    ///
    /// Falha quando o texto não é um build de Path of Exile 2 ou o site não responde.
    pub fn fetched(mut self) -> Result<Self> {
        if self.files.is_empty() {
            let xml = share::read(&self.text)?;
            if self.text.trim().starts_with("http") {
                self.link = self.text.trim().into();
            }
            self.text = xml;
        }
        Ok(self)
    }
}

/// Uma etapa na lista de referências.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct StageSize {
    /// Name such as `Act 2`.
    pub name: String,
    /// Allocated passives.
    pub points: usize,
}

/// Um guia com o que o app guarda sobre ele.
#[derive(Debug, Clone, Serialize)]
pub struct Reference {
    /// The guide.
    #[serde(flatten)]
    pub plan: Plan,
    /// Etapas, da que tem menos passivas para a que tem mais.
    pub stages: Vec<StageSize>,
    /// Se o app tem uma cópia; os outros estão só na pasta do jogo.
    pub saved: bool,
    /// Quando cada versão antiga foi salva, da mais nova para a mais velha.
    pub versions: Vec<u64>,
}

/// What saving a build changed.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Outcome {
    /// Não estava no app.
    New,
    /// Substituiu uma versão antiga, que continua guardada.
    Updated,
    /// O app já tinha este conteúdo.
    Same,
}

/// A build after being saved.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Saved {
    /// Identificador do guia.
    pub id: String,
    /// What changed.
    pub outcome: Outcome,
}

/// Um build lido e ainda não salvo.
struct Incoming {
    id: String,
    linked: bool,
    files: Vec<Found>,
    /// Nomes e conteúdos dos arquivos, como vão para o disco.
    contents: Vec<(String, String)>,
}

/// Todos os guias do app e do planner do jogo, do mais novo para o mais antigo.
pub fn list(root: &Root) -> Vec<Reference> {
    let describe = |plan: Plan| Reference { saved: folder(root, &plan.id).is_dir(), versions: versions(root, &plan.id), ..reference(plan) };
    crate::planner::plans(root).into_iter().map(describe).collect()
}

/// O que há na origem, sem guardar nada; `saved` diz que o app já conhece o build pelo link.
///
/// # Errors
///
/// Falha quando um arquivo não é do planner do jogo ou o texto não é um build de Path of Exile 2.
pub fn preview(root: &Root, source: &Source) -> Result<Vec<Reference>> {
    let describe = |build: Incoming| {
        let saved = build.linked && folder(root, &build.id).is_dir();
        group(build.files).into_iter().next().map(|plan| Reference { saved, ..reference(plan) })
    };
    Ok(read(root, source)?.into_iter().filter_map(describe).collect())
}

/// Guarda os builds da origem. Um build só vira uma versão nova de `into` quando a pessoa pede.
///
/// # Errors
///
/// Falha, sem guardar nenhum, quando um não pode ser lido; ou quando um arquivo não pode ser gravado.
pub fn save(root: &Root, source: &Source, into: Option<&str>) -> Result<Vec<Saved>> {
    let mut builds = read(root, source)?;
    let into = into.filter(|id| builds.len() == 1 && folder(root, id).is_dir());
    builds
        .iter_mut()
        .map(|build| {
            if let Some(id) = into {
                build.id = id.into();
            } else if !build.linked {
                let numbered = (2..).map(|n| format!("{} ({n})", build.id));
                let free = [build.id.clone()].into_iter().chain(numbered).find(|id| !folder(root, id).exists());
                build.id = free.unwrap_or_default();
            }
            Ok(Saved { id: build.id.clone(), outcome: store(root, build)? })
        })
        .collect()
}

/// Tira uma referência do app; [`restore`] a traz de volta até [`empty_trash`].
///
/// # Errors
///
/// Falha quando o app não tem cópia dela ou a pasta não pode ser movida.
pub fn remove(root: &Root, id: &str) -> Result<()> {
    let (kept, trash) = (folder(root, id), trash(root, id));
    if !kept.is_dir() {
        return Err(Error::BuildNotFound(id.into()));
    }
    let _ = fs::remove_dir_all(&trash);
    let parent = trash.parent().map_or(Ok(()), fs::create_dir_all);
    parent.and_then(|()| fs::rename(&kept, &trash)).map_err(Error::file(&kept))
}

/// Traz de volta uma referência removida. A que foi importada de novo nesse meio-tempo fica como está.
///
/// # Errors
///
/// Falha quando ela não está na lixeira ou a pasta não pode ser movida.
pub fn restore(root: &Root, id: &str) -> Result<()> {
    let (kept, trash) = (folder(root, id), trash(root, id));
    if kept.is_dir() {
        return Ok(());
    }
    if !trash.is_dir() {
        return Err(Error::BuildNotFound(id.into()));
    }
    fs::rename(&trash, &kept).map_err(Error::file(&kept))
}

/// Apaga de vez as referências removidas, quando já não dá para desfazer.
pub fn empty_trash(root: &Root) {
    let _ = fs::remove_dir_all(guides(root).join(REMOVED));
}

/// O que mudou de uma versão antiga, ou da última, para a atual: só as etapas com diferença.
///
/// # Errors
///
/// Falha quando a versão não existe ou faltam os dados do Path of Building.
pub fn changes(root: &Root, id: &str, version: Option<u64>) -> Result<Value> {
    let missing = || Error::BuildNotFound(id.into());
    let version = versions(root, id).into_iter().find(|v| version.is_none_or(|wanted| *v == wanted)).ok_or_else(missing)?;
    let dir = folder(root, id);
    let plan = |dir: &Path| group(read_folder(dir, Some(id))).into_iter().next().ok_or_else(missing);
    let (old, new) = (plan(&dir.join(VERSIONS).join(version.to_string()))?, plan(&dir)?);
    let names = Names::load(root)?;
    let find = |plan: &Plan, name: &str| plan.stages.iter().find(|s| s.name == name).cloned();
    let mut stages: Vec<Value> = new
        .stages
        .iter()
        .filter_map(|stage| match find(&old, &stage.name) {
            Some(before) => names.stage_changes(&before, stage),
            None => Some(json!({ "name": stage.name, "state": "new", "points": stage.passives().len() })),
        })
        .collect();
    let gone = old.stages.iter().filter(|stage| find(&new, &stage.name).is_none());
    stages.extend(gone.map(|stage| json!({ "name": stage.name, "state": "gone", "points": stage.passives().len() })));
    Ok(json!({ "title": new.title, "from": version, "to": new.modified, "stages": stages }))
}

/// Arquivos de todas as referências do app.
pub(crate) fn files(root: &Root) -> Vec<Found> {
    let folders = fs::read_dir(guides(root)).into_iter().flatten().flatten().map(|entry| entry.path());
    let read = |dir: PathBuf| {
        let label: Option<Value> = read_json(&dir.join(LABEL)).ok();
        let mut found = read_folder(&dir, label.as_ref().and_then(|label| label["id"].as_str()));
        // Só na leitura: gravar as runas no guia faria o mesmo build parecer uma versão nova.
        if let Some(stage) = found.iter_mut().find(|found| split(&found.file).0 == POB_STAGE) {
            if let Some(runes) = fs::read_to_string(dir.join(ORIGINAL)).ok().and_then(|xml| runes(&xml)) {
                stage.plan["runes"] = json!(runes);
            }
        }
        found
    };
    folders.flat_map(read).collect()
}

/// O personagem de um build que veio do Path of Building, com o que o formato do planner não guarda.
pub(crate) fn original(root: &Root, id: &str) -> Option<Character> {
    Character::from_xml(&fs::read_to_string(folder(root, id).join(ORIGINAL)).ok()?).ok()
}

/// Runas de todas as peças de um build do Path of Building, repetidas quando ele usa mais de uma.
fn runes(xml: &str) -> Option<Vec<String>> {
    let character = Character::from_xml(xml).ok()?;
    let lines = SLOTS.iter().filter_map(|(slot, ..)| character.gear.get(*slot)).flat_map(|text| text.lines());
    let names = lines.filter_map(|line| line.trim().strip_prefix("Rune:")).map(str::trim);
    Some(names.filter(|name| !name.is_empty() && *name != "None").map(str::to_string).collect())
}

fn guides(root: &Root) -> PathBuf {
    root.as_path().join(GUIDES)
}

fn folder(root: &Root, id: &str) -> PathBuf {
    guides(root).join(folder_name(id))
}

fn trash(root: &Root, id: &str) -> PathBuf {
    guides(root).join(REMOVED).join(folder_name(id))
}

/// O mesmo guia vai sempre para a mesma pasta, tenha o link o que tiver.
pub(crate) fn folder_name(id: &str) -> String {
    // FNV-1a: o hash da biblioteca padrão pode mudar entre versões.
    let hash = id.bytes().fold(0xcbf2_9ce4_8422_2325_u64, |hash, byte| (hash ^ u64::from(byte)).wrapping_mul(0x0100_0000_01b3));
    format!("{hash:016x}")
}

/// O nome vem do arquivo de um estranho, então nada nele pode funcionar como caminho.
fn file_safe(name: &str) -> Option<String> {
    let allowed = |c: char| if c.is_control() || r#"<>:"/\|?*"#.contains(c) { ' ' } else { c };
    let safe: String = name.chars().map(allowed).take(MAX_NAME).collect();
    Some(safe.trim_matches([' ', '.']).to_string()).filter(|name| !name.is_empty())
}

fn versions(root: &Root, id: &str) -> Vec<u64> {
    let entries = fs::read_dir(folder(root, id).join(VERSIONS)).into_iter().flatten().flatten();
    let mut found: Vec<u64> = entries.filter_map(|entry| entry.file_name().to_str()?.parse().ok()).collect();
    found.sort_by_key(|version| Reverse(*version));
    found
}

fn reference(plan: Plan) -> Reference {
    let stages = plan.stages.iter().map(|s| StageSize { name: s.name.clone(), points: s.passives().len() }).collect();
    Reference { plan, stages, saved: false, versions: Vec::new() }
}

fn read(root: &Root, source: &Source) -> Result<Vec<Incoming>> {
    if source.files.is_empty() {
        read_pob(root, source).map(|build| vec![build])
    } else {
        read_files(&source.files)
    }
}

fn read_files(files: &[GuideFile]) -> Result<Vec<Incoming>> {
    if files.len() > MAX_FILES {
        return Err(Error::NotAGuide(String::new()));
    }
    let mut builds: Vec<Incoming> = Vec::new();
    for file in files {
        let refused = || Error::NotAGuide(file.name.clone());
        let stem = file.name.strip_suffix(EXTENSION).ok_or_else(refused)?;
        let name = file_safe(stem).ok_or_else(refused)?;
        let plan = Some(&file.text).filter(|text| text.len() <= MAX_BYTES).and_then(|text| parse(text)).ok_or_else(refused)?;
        let link = plan["link"].as_str().filter(|link| !link.is_empty()).map(str::to_string);
        // Sem link, os arquivos enviados juntos são um guia só, até uma etapa se repetir.
        let same = |build: &&mut Incoming| match &link {
            Some(link) => build.linked && build.id == *link,
            None => !build.linked && build.files.iter().all(|known| split(&known.file).0 != split(&name).0),
        };
        let content = (format!("{name}{EXTENSION}"), file.text.clone());
        let found = |id: &str| Found { id: id.into(), file: name.clone(), plan: plan.clone(), modified: 0 };
        if let Some(build) = builds.iter_mut().find(same) {
            build.files.push(found(&build.id));
            build.contents.push(content);
        } else {
            let (linked, id) = (link.is_some(), link.unwrap_or_else(|| name.clone()));
            builds.push(Incoming { linked, files: vec![found(&id)], contents: vec![content], id });
        }
    }
    Ok(builds)
}

/// Um build do Path of Building no formato do planner, com uma etapa só.
// shortcut: só a árvore e as gemas marcadas entram; virar etapas quando um build com várias árvores precisar.
fn read_pob(root: &Root, source: &Source) -> Result<Incoming> {
    let xml = share::read(&source.text)?;
    let character = Character::from_xml(&xml)?;
    let link = Some(source.link.trim()).filter(|link| {
        link.starts_with("https://") && link.len() <= MAX_LINK && !link.contains(|c: char| c.is_whitespace() || c.is_control())
    });
    let names = Names::load(root)?;
    let sids: HashMap<u32, &str> = names.nodes.iter().map(|(sid, node)| (*node, sid.as_str())).collect();
    let mut gems: Vec<_> = names.gems.iter().map(|(id, name)| (name.as_str(), id.as_str())).collect();
    gems.sort_unstable_by_key(|gem| Reverse(*gem));
    let gems: HashMap<&str, &str> = gems.into_iter().collect();
    let gem = |name: &str| json!({ "id": gems.get(name).copied().unwrap_or(name) });
    let skills = character.groups.iter().filter_map(|g| g.gems.split_first()).map(|(skill, supports)| {
        let mut entry = gem(&skill.name);
        entry["support_skills"] = supports.iter().map(|s| gem(&s.name)).collect();
        entry
    });
    let items = SLOTS.iter().filter_map(|(slot, id, x)| Some(wanted_item(character.gear.get(*slot)?, id, *x)));
    let plan = json!({
        "link": link.unwrap_or_default(),
        "author": "",
        "ascendancy": ascendancy_key(root, &character.ascendancy).unwrap_or_else(|| character.class.clone()),
        "passives": character.nodes.iter().filter_map(|node| sids.get(node)).map(|sid| json!({ "id": sid })).collect::<Vec<_>>(),
        "skills": skills.collect::<Vec<_>>(),
        "inventory_slots": items.collect::<Vec<_>>(),
    });
    let file = format!("{POB_STAGE} - [PoB] {} {}", share::file_safe(share::who(&character)), character.level);
    let id = link.unwrap_or(&file).to_string();
    let contents = vec![(format!("{file}{EXTENSION}"), plan.to_string()), (ORIGINAL.into(), xml)];
    Ok(Incoming { linked: link.is_some(), files: vec![Found { id: id.clone(), file, plan, modified: 0 }], contents, id })
}

/// Um item do Path of Building como o planner do jogo escreve: a base e depois os mods.
fn wanted_item(text: &str, slot: &str, x: u32) -> Value {
    let item = Item::parse(text);
    // Antes de "Implicits" ficam as anotações do Path of Building, que não são mods.
    let mods = match text.find("Implicits:") {
        Some(at) => Item::parse(&format!("Rarity: NORMAL\n{}\n{}", item.base, &text[at..])).mods,
        None => item.mods.clone(),
    };
    let text = [vec![item.base.clone()], mods].concat().join("\n");
    let mut entry = json!({ "inventory_id": slot, "slot_x": x, "additional_text": text });
    if item.is_unique() {
        entry["unique_name"] = json!(item.name);
    }
    entry
}

fn store(root: &Root, build: &Incoming) -> Result<Outcome> {
    let dir = folder(root, &build.id);
    let old = read_folder(&dir, Some(&build.id));
    let stage = |found: &Found| split(&found.file).0.to_string();
    let known = |new: &Found| old.iter().any(|o| stage(o) == stage(new) && o.plan == new.plan);
    let outcome = match () {
        () if old.is_empty() => Outcome::New,
        () if build.files.iter().all(known) => Outcome::Same,
        () => Outcome::Updated,
    };
    if outcome == Outcome::Updated {
        archive(&dir, old.iter().map(|o| o.modified).max().unwrap_or(0))?;
    }
    fs::create_dir_all(&dir).map_err(Error::file(&dir))?;
    // shortcut: uma etapa que o autor tirou do guia continua, porque a pessoa pode ter enviado só uma parte; remover e importar resolve.
    for (name, text) in &build.contents {
        write_atomic(&dir.join(name), text.as_bytes())?;
    }
    write_atomic(&dir.join(LABEL), json!({ "id": build.id }).to_string().as_bytes())?;
    let on_disk = names_in(&dir);
    for replaced in old.iter().filter(|o| build.files.iter().any(|n| stage(n) == stage(o) && are_apart(&on_disk, &n.file, &o.file))) {
        let path = dir.join(format!("{}{EXTENSION}", replaced.file));
        fs::remove_file(&path).map_err(Error::file(&path))?;
    }
    Ok(outcome)
}

fn names_in(dir: &Path) -> Vec<String> {
    fs::read_dir(dir).into_iter().flatten().flatten().filter_map(|entry| entry.file_name().into_string().ok()).collect()
}

/// Se as duas etapas são dois arquivos na pasta. No Windows, nomes que só diferem em maiúsculas são o mesmo, e ele aparece uma vez.
fn are_apart(on_disk: &[String], new: &str, old: &str) -> bool {
    let is_there = |file: &str| on_disk.iter().any(|name| name.strip_suffix(EXTENSION) == Some(file));
    new != old && is_there(new) && is_there(old)
}

/// Copia os arquivos atuais para uma pasta com a data do mais novo.
fn archive(dir: &Path, modified: u64) -> Result<()> {
    let version = (modified..).map(|date| dir.join(VERSIONS).join(date.to_string())).find(|path| !path.exists()).unwrap_or_default();
    // Uma cópia interrompida não pode passar por versão, e só nomes que são datas contam.
    let partial = version.with_extension("tmp");
    fs::create_dir_all(&partial).map_err(Error::file(&partial))?;
    for entry in fs::read_dir(dir).map_err(Error::file(dir))?.flatten().filter(|entry| entry.path().is_file()) {
        fs::copy(entry.path(), partial.join(entry.file_name())).map_err(Error::file(&entry.path()))?;
    }
    fs::rename(&partial, &version).map_err(Error::file(&version))
}

/// Nomes das passivas e gemas que um guia só identifica.
pub(crate) struct Names {
    pub(crate) nodes: HashMap<String, u32>,
    pub(crate) gems: HashMap<String, String>,
}

impl Names {
    pub(crate) fn load(root: &Root) -> Result<Self> {
        let read = |file: &str| {
            let path = root.as_path().join(file);
            fs::read_to_string(&path).map_err(Error::file(&path))
        };
        let mut nodes = HashMap::new();
        let mut node = None;
        for line in read(TREE)?.lines() {
            if let Some(id) = line.strip_prefix("\t\t[").and_then(|l| l.strip_suffix("]={")) {
                node = id.parse().ok();
            } else if let Some(sid) = line.strip_prefix("\t\t\tstringId=\"").and_then(|l| l.split('"').next()) {
                nodes.extend(node.map(|node| (sid.to_string(), node)));
            }
        }
        let gem = Regex::new(r#"name = "([^"]+)",\s*baseTypeName = "[^"]*",\s*gameId = "([^"]+)""#).expect("fixed pattern");
        let mut gems: HashMap<String, String> = HashMap::new();
        for found in gem.captures_iter(&read(GEMS)?) {
            let (name, id) = (&found[1], last_part(&found[2]));
            let known = gems.entry(id.into()).or_insert_with(|| name.into());
            if name < known.as_str() {
                *known = name.into();
            }
        }
        Ok(Names { nodes, gems })
    }

    fn gem(&self, entry: &Value) -> String {
        let id = last_part(entry["id"].as_str().unwrap_or_default());
        self.gems.get(id).map_or(id, String::as_str).into()
    }

    /// Cada skill de uma etapa com os suportes dela.
    pub(crate) fn skills(&self, stage: &Stage) -> Skills {
        let mut skills = Skills::new();
        for skill in array(&stage.plan["skills"]) {
            skills.entry(self.gem(skill)).or_default().extend(array(&skill["support_skills"]).map(|s| self.gem(s)));
        }
        skills
    }

    /// Nada quando passivas, gemas, suportes e itens são os mesmos.
    fn stage_changes(&self, old: &Stage, new: &Stage) -> Option<Value> {
        let passives = |stage: &Stage| stage.passives().into_iter().map(str::to_string).collect::<BTreeSet<_>>();
        let named = |ids: Vec<String>| ids.into_iter().map(|id| json!({ "node": self.nodes.get(&id), "id": id })).collect::<Vec<_>>();
        let (lost, won) = apart(&passives(old), &passives(new));
        let (gems, supports) = skill_changes(&self.skills(old), &self.skills(new));
        let (left, entered) = (items_only_in(old, new), items_only_in(new, old));
        let same = [lost.len(), won.len(), gems.0.len(), gems.1.len(), supports.len(), left.len(), entered.len()].iter().all(|n| *n == 0);
        (!same).then(|| {
            json!({
                "name": new.name, "state": "kept",
                "passives": { "gone": named(lost), "came": named(won) },
                "gems": { "gone": gems.0, "came": gems.1 },
                "supports": supports,
                "items": { "gone": left, "came": entered },
            })
        })
    }
}

/// Cada skill com os suportes dela.
pub(crate) type Skills = BTreeMap<String, BTreeSet<String>>;

/// As skills que saíram e entraram, e a troca de suportes em cada uma das que ficaram ou entraram.
pub(crate) fn skill_changes(before: &Skills, after: &Skills) -> ((Vec<String>, Vec<String>), Vec<Value>) {
    let gems = apart(&before.keys().cloned().collect(), &after.keys().cloned().collect());
    let none = BTreeSet::new();
    let supports = after
        .iter()
        .map(|(skill, now)| (skill, apart(before.get(skill).unwrap_or(&none), now)))
        .filter(|(_, (gone, came))| !gone.is_empty() || !came.is_empty())
        .map(|(skill, (gone, came))| json!({ "skill": skill, "gone": gone, "came": came }))
        .collect();
    (gems, supports)
}

/// O que só está no primeiro conjunto e o que só está no segundo.
pub(crate) fn apart<T: Ord + Clone>(old: &BTreeSet<T>, new: &BTreeSet<T>) -> (Vec<T>, Vec<T>) {
    (old.difference(new).cloned().collect(), new.difference(old).cloned().collect())
}

/// Itens por lugar, nome e mods; o nível em que cada um entra não conta.
fn items_only_in(stage: &Stage, other: &Stage) -> Vec<Value> {
    let fields = ["inventory_id", "slot_x", "unique_name", "additional_text"];
    let items = |stage: &Stage| {
        let keep = |slot: &Value| fields.iter().map(|k| (k.to_string(), slot[*k].clone())).collect::<Value>();
        array(&stage.plan["inventory_slots"]).map(keep).collect::<Vec<Value>>()
    };
    let known = items(other);
    items(stage).into_iter().filter(|item| !known.contains(item)).collect()
}

fn array(value: &Value) -> impl Iterator<Item = &Value> {
    value.as_array().into_iter().flatten()
}

fn last_part(id: &str) -> &str {
    id.rsplit('/').next().unwrap_or(id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::planner::plans;

    const TREE_LUA: &str =
        "\tnodes={\n\t\t[7]={\n\t\t\tstringId=\"fire1\"\n\t\t},\n\t\t[8]={\n\t\t\tskill=8,\n\t\t\tstringId=\"cold1\"\n\t\t},\n";
    const GEMS_LUA: &str = r#"
        ["Metadata/Items/Gems/SkillGemSpark"] = { name = "Spark", baseTypeName = "Spark", gameId = "Metadata/Items/Gems/SkillGemSpark", },
        ["Metadata/Items/Gem/SupportGemOne"] = { name = "One I", baseTypeName = "One I", gameId = "Metadata/Items/Gem/SupportGemOne", },"#;
    const POB: &str = r#"<PathOfBuilding2><Build level="60" className="Monk" ascendClassName="None"/>
        <Skills><SkillSet id="1"><Skill><Gem nameSpec="Spark"/><Gem nameSpec="One I"/></Skill></SkillSet></Skills>
        <Tree activeSpec="1"><Spec nodes="7,999"/></Tree>
        <Items activeItemSet="1"><Item id="1">Rarity: UNIQUE
Fake Hat
Plain Cap
Prefix: None
Rune: Iron Rune
Rune: Iron Rune
Rune: None
Implicits: 1
+1 to Strength
+2 to maximum Life</Item><ItemSet id="1"><Slot name="Helmet" itemId="1"/></ItemSet></Items></PathOfBuilding2>"#;

    fn root(name: &str) -> Root {
        let root = Root::new(std::env::temp_dir().join(format!("exileway-library-{name}-{}", std::process::id())));
        let _ = fs::remove_dir_all(root.as_path());
        for (file, text) in [(TREE, TREE_LUA), (GEMS, GEMS_LUA), ("ui/tree.json", "{}")] {
            let path = root.as_path().join(file);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, text).unwrap();
        }
        root
    }

    fn file(name: &str, link: &str, passives: &[&str], supports: &[&str]) -> GuideFile {
        let ids = |ids: &[&str]| ids.iter().map(|id| json!({ "id": id })).collect::<Vec<_>>();
        let skills = json!([{ "id": "Metadata/Items/Gems/SkillGemSpark", "support_skills": ids(supports) }]);
        let plan = json!({ "link": link, "author": "Author", "ascendancy": "Monk1", "passives": ids(passives), "skills": skills });
        GuideFile { name: name.into(), text: format!("\u{feff}{plan}") }
    }

    fn files(files: &[GuideFile]) -> Source {
        Source { files: files.to_vec(), ..Source::default() }
    }

    fn outcomes(root: &Root, source: &Source, into: Option<&str>) -> Vec<Outcome> {
        save(root, source, into).unwrap().into_iter().map(|saved| saved.outcome).collect()
    }

    #[test]
    fn sent_files_stay_in_the_app_folder() {
        let root = root("files");
        let guide = |name: &str, link: &str| file(name, link, &[], &[]);
        let sent = files(&[guide("Act 1 - [1.0] X.build", "a"), guide("../../Act 2.build", "a"), guide("Act 1 - [1.0] X.build", "b")]);
        assert_eq!(preview(&root, &sent).unwrap().iter().map(|r| (r.stages.len(), r.saved)).collect::<Vec<_>>(), [(2, false), (1, false)]);
        assert!(!guides(&root).exists());
        assert_eq!(outcomes(&root, &sent, None), [Outcome::New, Outcome::New]);
        let stages = |id: &str| plans(&root).into_iter().find(|p| p.id == id).unwrap().stages.len();
        assert_eq!((stages("a"), stages("b")), (2, 1));
        assert_eq!(fs::read_dir(root.as_path()).unwrap().count(), 3);

        let bad = GuideFile { name: "junk.build".into(), text: "{}".into() };
        assert!(matches!(save(&root, &files(&[guide("New.build", "c"), bad]), None), Err(Error::NotAGuide(name)) if name == "junk.build"));
        assert!(plans(&root).iter().all(|p| p.id != "c"));
        assert!(save(&root, &files(&[guide("photo.png", "a")]), None).is_err());
        assert!(matches!(save(&root, &Source::default(), None), Err(Error::NotABuild)));
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn files_sent_before_the_library_still_count() {
        let root = root("old");
        let dir = folder(&root, "a");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join("Act 1 - [1.0] X.build"), file("", "a", &["fire1"], &[]).text).unwrap();
        let known = list(&root).into_iter().find(|r| r.plan.id == "a").unwrap();
        assert!(known.saved && known.versions.is_empty());
        assert_eq!(outcomes(&root, &files(&[file("Act 1 - [1.0] X.build", "a", &["cold1"], &[])]), None), [Outcome::Updated]);
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_new_version_keeps_the_old_one_and_shows_the_difference() {
        let root = root("versions");
        let first = files(&[file("Act 1 - [1.0] X.build", "a", &["fire1"], &["Metadata/Items/Gem/SupportGemOne", "Two"])]);
        let second =
            files(&[file("Act 1 - [1.1] X.build", "a", &["cold1"], &["Three", "Four"]), file("Act 2 - [1.1] X.build", "a", &[], &[])]);
        assert_eq!(outcomes(&root, &first, None), [Outcome::New]);
        assert_eq!(outcomes(&root, &first, None), [Outcome::Same]);
        assert!(changes(&root, "a", None).is_err());
        assert!(preview(&root, &second).unwrap()[0].saved);
        assert_eq!(outcomes(&root, &second, None), [Outcome::Updated]);

        let changed = changes(&root, "a", None).unwrap();
        let act = changed["stages"].as_array().unwrap().iter().find(|s| s["name"] == "Act 1").unwrap();
        assert_eq!(act["supports"], json!([{ "skill": "Spark", "gone": ["One I", "Two"], "came": ["Four", "Three"] }]));
        assert_eq!(act["passives"], json!({ "gone": [{ "node": 7, "id": "fire1" }], "came": [{ "node": 8, "id": "cold1" }] }));
        assert!(changed["stages"].as_array().unwrap().iter().any(|s| s["name"] == "Act 2" && s["state"] == "new"));
        assert_eq!(list(&root)[0].versions.len(), 1);
        assert_eq!(plans(&root)[0].stages.len(), 2);
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_title_with_other_capitals_does_not_lose_the_stage() {
        let on_disk = |names: &[&str]| names.iter().map(|name| format!("{name}{EXTENSION}")).collect::<Vec<_>>();
        let (new, old) = ("Act 1 - [1.0] Arrow", "Act 1 - [1.0] arrow");
        assert!(are_apart(&on_disk(&[new, old]), new, old));
        // O Windows troca o arquivo de mesmo nome e fica com um só, com qualquer um dos dois.
        assert!(!are_apart(&on_disk(&[new]), new, old) && !are_apart(&on_disk(&[old]), new, old));

        let root = root("capitals");
        for name in [old, new] {
            save(&root, &files(&[file(&format!("{name}{EXTENSION}"), "a", &["fire1"], &[])]), None).unwrap();
        }
        assert_eq!(names_in(&folder(&root, "a")).iter().filter(|name| name.ends_with(EXTENSION)).count(), 1);
        assert_eq!(plans(&root)[0].stages.len(), 1);
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_build_of_path_of_building_is_a_guide_with_one_stage() {
        let root = root("pob");
        let source = |xml: &str, link: &str| Source { text: xml.into(), link: link.into(), ..Source::default() };
        let saved = save(&root, &source(POB, "javascript:run()"), None).unwrap();
        let plan = plans(&root).into_iter().find(|p| p.id == saved[0].id).unwrap();
        assert_eq!((plan.title.as_str(), plan.link.as_str(), plan.ascendancy.as_str(), plan.stages.len()), ("Monk 60", "", "Monk", 1));
        let stage = &plan.stages[0];
        assert_eq!(stage.passives(), ["fire1"]);
        assert_eq!(stage.plan["skills"], json!([{ "id": "SkillGemSpark", "support_skills": [{ "id": "SupportGemOne" }] }]));
        let hat = json!([{ "inventory_id": "Helm1", "slot_x": 0, "additional_text": "Plain Cap\n+2 to maximum Life", "unique_name": "Fake Hat" }]);
        assert_eq!(stage.plan["inventory_slots"], hat);
        assert_eq!(stage.plan["runes"], json!(["Iron Rune", "Iron Rune"]));
        assert!(root.builds().iter().all(|build| build.name != "Monk 60"));
        assert_eq!(fs::read_to_string(folder(&root, &saved[0].id).join(ORIGINAL)).unwrap(), POB);

        // Sem link, é a pessoa que diz se é outro build ou uma versão nova.
        let other = save(&root, &source(POB, ""), None).unwrap();
        assert_ne!(other[0].id, saved[0].id);
        let newer = save(&root, &source(&POB.replace("60", "61"), ""), Some(&saved[0].id)).unwrap();
        assert_eq!(newer, [Saved { id: saved[0].id.clone(), outcome: Outcome::Same }]);
        assert_eq!(plans(&root).into_iter().find(|p| p.id == saved[0].id).unwrap().title, "Monk 61");
        let linked = save(&root, &source(POB, "https://example.com/build"), None).unwrap();
        assert_eq!(linked[0].id, "https://example.com/build");
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn removing_can_be_undone_until_the_trash_is_emptied() {
        let root = root("trash");
        save(&root, &files(&[file("Act 1.build", "a", &["fire1"], &[])]), None).unwrap();
        let there = || plans(&root).iter().any(|p| p.id == "a");
        remove(&root, "a").unwrap();
        assert!(!there() && remove(&root, "a").is_err());
        restore(&root, "a").unwrap();
        assert!(there());
        remove(&root, "a").unwrap();
        empty_trash(&root);
        assert!(restore(&root, "a").is_err() && !there());
        fs::remove_dir_all(root.as_path()).unwrap();
    }
}
