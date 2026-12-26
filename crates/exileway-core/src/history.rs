//! Versões do personagem ao longo do tempo: o que mudou de um save para o outro e o efeito nos números.

use crate::library::{apart, folder_name, skill_changes, Skills};
use crate::root::{modified_at, read_json, write_atomic};
use crate::{Error, Result, Root, Settings, Tools};
use exileway_pob::{Character, Item};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

const FOLDER: &str = "history";
const INDEX: &str = "versions.json";
/// Acima disso fica só a última versão de cada nível, a começar pelas mais antigas.
const LIMIT: usize = 100;
const STATS: [&str; 10] =
    ["CombinedDPS", "TotalEHP", "Life", "EnergyShield", "Armour", "Evasion", "FireResist", "ColdResist", "LightningResist", "ChaosResist"];
/// O commit do Path of Building que acompanha o app.
// shortcut: quem trocar a pasta vendor à mão não muda este texto; ler do motor quando ele disser a própria versão.
const PINNED: &str = include_str!("../../../scripts/vendor.sh");
const BRIDGE: &str = "engine/calc.lua";

/// Um save guardado, com os números principais.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Version {
    /// Data do save, em milissegundos desde 1970; também é o nome do arquivo.
    pub at: u64,
    /// Nível do personagem.
    pub level: u32,
    /// Motor que mediu; nada enquanto a versão espera a vez.
    pub engine: Option<String>,
    /// Números principais, com os nomes do Path of Building.
    pub stats: BTreeMap<String, f64>,
}

impl Version {
    fn measured(&mut self, engine: &str, result: &Value) {
        self.engine = Some(engine.into());
        self.stats = STATS.iter().filter_map(|key| Some((key.to_string(), result[*key].as_f64()?))).collect();
    }

    /// Para as telas, que só precisam saber se os números são do motor de hoje.
    fn describe(&self, engine: &str) -> Value {
        json!({ "at": self.at, "level": self.level, "stats": self.stats, "comparable": self.engine.as_deref() == Some(engine) })
    }
}

/// As versões de um personagem, da mais antiga para a mais nova.
#[derive(Debug, Default, Serialize, Deserialize)]
struct Log {
    build: String,
    versions: Vec<Version>,
}

struct History {
    build: String,
    dir: PathBuf,
}

impl History {
    fn of(root: &Root, build: &Path) -> Self {
        let build = build.file_stem().unwrap_or_default().to_string_lossy().into_owned();
        History { dir: root.as_path().join(FOLDER).join(folder_name(&build)), build }
    }

    fn save(&self, at: u64) -> PathBuf {
        self.dir.join(format!("{at}.xml"))
    }

    /// Um arquivo ilegível para aqui: começar outro por cima perderia as versões antigas.
    fn load(&self) -> Result<Log> {
        let file = self.dir.join(INDEX);
        if file.exists() {
            read_json(&file)
        } else {
            Ok(Log { build: self.build.clone(), versions: Vec::new() })
        }
    }

    fn store(&self, log: &Log) -> Result<()> {
        write_atomic(&self.dir.join(INDEX), json!(log).to_string().as_bytes())
    }

    fn find(&self, log: &Log, at: u64) -> Result<Version> {
        log.versions.iter().find(|v| v.at == at).cloned().ok_or_else(|| Error::BuildNotFound(self.build.clone()))
    }

    /// Guarda o save atual quando ele muda o personagem, e os números quando já se sabe quais são.
    fn keep(&self, build: &Path, modified: u64, measure: Option<(&str, &Value)>) -> Result<Log> {
        let _turn = turn();
        let mut log = self.load()?;
        let (xml, character) = read_save(build)?;
        // Um save mais novo chegou no meio do caminho, e estes números não são dele.
        if modified_at(build) != Some(modified) {
            return Ok(log);
        }
        let known = log
            .versions
            .last()
            .is_some_and(|last| read_save(&self.save(last.at)).is_ok_and(|(_, old)| arranged(old) == arranged(character.clone())));
        let mut gone = Vec::new();
        if !known {
            fs::create_dir_all(&self.dir).map_err(Error::file(&self.dir))?;
            // O nome livre vale mesmo sem índice: um save antigo nunca é regravado.
            let at = (modified..).find(|at| !self.save(*at).exists()).unwrap_or(modified);
            write_atomic(&self.save(at), xml.as_bytes())?;
            log.versions.push(Version { at, level: character.level, engine: None, stats: BTreeMap::new() });
            gone = prune(&mut log.versions);
        }
        let last = log.versions.last_mut();
        let stale = last.zip(measure).filter(|(last, (engine, _))| last.engine.as_deref() != Some(*engine));
        let measured = stale.map(|(last, (engine, result))| last.measured(engine, result)).is_some();
        if !known || measured {
            self.store(&log)?;
        }
        for version in gone {
            let _ = fs::remove_file(self.save(version.at));
        }
        Ok(log)
    }

    /// Mede uma versão no motor de hoje e guarda os números principais.
    fn measure(&self, tools: &mut Tools, engine: &str, at: u64) -> Result<(Version, Value)> {
        self.find(&self.load()?, at)?;
        read_save(&self.save(at))?;
        let result = tools.measure(&self.save(at), &self.build)?;
        let _turn = turn();
        let mut log = self.load()?;
        let version = log.versions.iter_mut().find(|v| v.at == at).ok_or_else(|| Error::BuildNotFound(self.build.clone()))?;
        version.measured(engine, &result);
        let version = version.clone();
        self.store(&log)?;
        Ok((version, result))
    }
}

/// Guarda o save que acabou de ser medido, se ele muda o personagem.
pub(crate) fn record(root: &Root, build: &Path, modified: Option<u64>, base: &Value) -> Result<()> {
    if let Some(modified) = modified {
        History::of(root, build).keep(build, modified, Some((&engine(root, build)?, base)))?;
    }
    Ok(())
}

/// As versões do personagem em uso, da mais antiga para a mais nova; o save atual entra se ainda não estava.
///
/// # Errors
///
/// Falha sem build, ou quando o histórico não pode ser lido ou gravado.
pub fn list(root: &Root) -> Result<Vec<Value>> {
    let build = root.active_build()?;
    let modified = modified_at(&build).ok_or_else(|| Error::BuildNotFound(build.to_string_lossy().into()))?;
    let engine = engine(root, &build)?;
    let log = History::of(root, &build).keep(&build, modified, None)?;
    Ok(log.versions.iter().map(|v| v.describe(&engine)).collect())
}

/// As versões já guardadas, sem guardar o save de agora: para quem só pode ler.
///
/// # Errors
///
/// Falha sem build, ou quando o histórico não pode ser lido.
pub fn kept(root: &Root) -> Result<Vec<Value>> {
    let build = root.active_build()?;
    let log = History::of(root, &build).load()?;
    let engine = engine(root, &build)?;
    Ok(log.versions.iter().map(|v| v.describe(&engine)).collect())
}

/// Uma versão inteira, medida agora: todos os números, os itens e as gemas.
///
/// # Errors
///
/// Falha quando a versão não existe ou o motor não consegue medi-la.
pub fn open(tools: &mut Tools, at: u64) -> Result<Value> {
    let build = tools.root().active_build()?;
    let (history, engine) = (History::of(tools.root(), &build), engine(tools.root(), &build)?);
    let (version, result) = history.measure(tools, &engine, at)?;
    let character = tools.root().character_as(&history.save(at), &history.build)?;
    let gear: Vec<Value> = character.gear.iter().map(|(slot, text)| json!({ "slot": slot, "item": Item::parse(text) })).collect();
    Ok(json!({
        "version": version.describe(&engine), "now": result, "class": character.class, "ascendancy": character.ascendancy,
        "main": main_skill(&character), "gear": gear, "groups": character.groups, "passives": character.nodes.len(),
    }))
}

/// O que mudou entre duas versões, com os números das duas. As que outro motor mediu são medidas de novo.
///
/// # Errors
///
/// Falha quando uma das versões não existe ou não pode ser lida.
pub fn compare(tools: &mut Tools, from: u64, to: u64) -> Result<Value> {
    let build = tools.root().active_build()?;
    let (history, engine) = (History::of(tools.root(), &build), engine(tools.root(), &build)?);
    let mut side = |at: u64| -> Result<(Value, Character)> {
        let known = history.find(&history.load()?, at)?;
        let (_, character) = read_save(&history.save(at))?;
        let version = if known.engine.as_deref() == Some(engine.as_str()) {
            known
        } else {
            // Se não der para medir, os números antigos aparecem marcados.
            history.measure(tools, &engine, at).map_or(known, |(version, _)| version)
        };
        Ok((version.describe(&engine), character))
    };
    let ((old, before), (new, after)) = (side(from)?, side(to)?);
    Ok(json!({ "from": old, "to": new, "changes": changes(&before, &after) }))
}

/// Recusa um save pela metade: o motor não reclama dele e devolve os números do build anterior.
fn read_save(path: &Path) -> Result<(String, Character)> {
    let xml = fs::read_to_string(path).map_err(Error::file(path))?;
    if !xml.trim_end().ends_with("</PathOfBuilding2>") {
        return Err(Error::file(path)(ErrorKind::InvalidData.into()));
    }
    let character = Character::from_xml(&xml)?;
    Ok((xml, character))
}

fn turn() -> MutexGuard<'static, ()> {
    // A medição e a tela podem gravar ao mesmo tempo, e uma não pode apagar o que a outra gravou.
    static TURN: Mutex<()> = Mutex::new(());
    TURN.lock().unwrap_or_else(PoisonError::into_inner)
}

/// A linha `POB=<commit>` do motor que acompanha o app.
pub(crate) fn pinned_engine() -> &'static str {
    PINNED.lines().find(|line| line.starts_with("POB=")).unwrap_or(PINNED)
}

/// Identifica o Path of Building e a ponte com ele: qualquer um dos dois pode mudar um número.
/// O que define os números: o motor e a skill principal escolhida no app. Se um dos dois muda, a versão é medida de novo.
fn engine(root: &Root, build: &Path) -> Result<String> {
    let path = root.as_path().join(BRIDGE);
    let bridge = fs::read_to_string(&path).map_err(Error::file(&path))?;
    let pinned = pinned_engine();
    let chosen = Settings::load(root).main_skills.remove(&*build.file_stem().unwrap_or_default().to_string_lossy());
    Ok(folder_name(&format!("{pinned}\n{bridge}\n{}", chosen.map_or_else(String::new, |main| main.gem))))
}

/// Tira as mais antigas que têm outra mais nova no mesmo nível, até caber no limite.
fn prune(versions: &mut Vec<Version>) -> Vec<Version> {
    let mut gone = Vec::new();
    while versions.len() > LIMIT {
        let repeated = (0..versions.len()).find(|&i| versions[i + 1..].iter().any(|v| v.level == versions[i].level));
        let Some(at) = repeated else { break };
        gone.push(versions.remove(at));
    }
    gone
}

fn main_skill(character: &Character) -> Option<&str> {
    character.main_gems().ok().map(|gems| gems[0].name.as_str())
}

/// O personagem sem o que muda sozinho ao importar de novo: liga e ordem das gemas e passivas.
fn arranged(mut character: Character) -> (Option<String>, Character) {
    let main = main_skill(&character).map(str::to_string);
    (character.main_group, character.league) = (0, None);
    character.nodes.sort_unstable();
    character.groups.sort_by_cached_key(|group| format!("{group:?}"));
    (main, character)
}

fn changes(old: &Character, new: &Character) -> Value {
    let pieces = |c: &Character| -> BTreeMap<String, String> {
        let jewels = c.jewels.iter().map(|(node, text)| (format!("Jewel {node}"), text.clone()));
        c.gear.clone().into_iter().chain(jewels).collect()
    };
    let only_in = |one: &Character, other: &Character| -> Vec<Value> {
        let known = pieces(other);
        let mine = pieces(one).into_iter().filter(|(slot, text)| known.get(slot) != Some(text));
        mine.map(|(slot, text)| json!({ "slot": slot, "item": Item::parse(&text) })).collect()
    };
    let skills = |c: &Character| {
        let mut skills = Skills::new();
        for (skill, supports) in c.groups.iter().filter_map(|g| g.gems.split_first()) {
            skills.entry(skill.name.clone()).or_default().extend(supports.iter().map(|s| s.name.clone()));
        }
        skills
    };
    // Entre gemas repetidas vale a mais forte.
    let levels = |c: &Character| {
        let mut levels: BTreeMap<String, (u32, u32)> = BTreeMap::new();
        for gem in c.groups.iter().flat_map(|g| &g.gems) {
            let known = levels.entry(gem.name.clone()).or_default();
            *known = (*known).max((gem.level, gem.quality));
        }
        levels
    };
    let before = levels(old);
    let grown = levels(new).into_iter().filter_map(|(name, to)| {
        let from = *before.get(&name).filter(|from| **from != to)?;
        Some(json!({ "name": name, "from": from, "to": to }))
    });
    let (gems, supports) = skill_changes(&skills(old), &skills(new));
    let (lost, won) = apart(&old.nodes.iter().copied().collect(), &new.nodes.iter().copied().collect());
    let nodes = |ids: Vec<u32>| ids.into_iter().map(|id| json!({ "node": id, "id": id })).collect::<Vec<_>>();
    let (was, is) = (main_skill(old), main_skill(new));
    json!({
        "items": { "gone": only_in(old, new), "came": only_in(new, old) },
        "gems": { "gone": gems.0, "came": gems.1 },
        "supports": supports,
        "levels": grown.collect::<Vec<_>>(),
        "passives": { "gone": nodes(lost), "came": nodes(won) },
        "main": (was != is).then_some([was, is]),
        "setup": old.setup != new.setup,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAVE: &str = r#"<PathOfBuilding2><Build level="60" className="Monk" ascendClassName="None" mainSocketGroup="1" viewMode="TREE"/>
        <Skills><SkillSet id="1"><Skill><Gem nameSpec="Spark" level="9"/><Gem nameSpec="One I"/></Skill><Skill><Gem nameSpec="Ice Nova"/></Skill></SkillSet></Skills>
        <Tree activeSpec="1"><Spec nodes="7,8"/></Tree>
        <Items activeItemSet="1"><Item id="1">Rarity: RARE
Old Hat
Plain Cap
Implicits: 0
+2 to maximum Life</Item><ItemSet id="1"><Slot name="Helmet" itemId="1"/></ItemSet></Items></PathOfBuilding2>"#;

    fn root(name: &str) -> (Root, PathBuf) {
        let dir = std::env::temp_dir().join(format!("exileway-history-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        for folder in ["builds", "engine"] {
            fs::create_dir_all(dir.join(folder)).unwrap();
        }
        fs::write(dir.join(BRIDGE), "one").unwrap();
        (Root::new(&dir), dir.join("builds/Mine.xml"))
    }

    fn count(root: &Root, build: &Path, xml: &str, dps: f64) -> usize {
        fs::write(build, xml).unwrap();
        record(root, build, modified_at(build), &json!({ "CombinedDPS": dps, "skill": "Spark" })).unwrap();
        History::of(root, build).load().unwrap().versions.len()
    }

    #[test]
    fn only_a_save_that_changes_the_character_becomes_a_version() {
        let (root, build) = root("same");
        assert_eq!(count(&root, &build, SAVE, 10.0), 1);
        // Importar de novo troca a ordem e os números internos dos itens, e a tela aberta não é do personagem.
        let again = SAVE
            .replace("7,8", "8,7")
            .replace("TREE", "ITEMS")
            .replace("id=\"1\">Rarity", "id=\"5\">Rarity")
            .replace("itemId=\"1\"", "itemId=\"5\"");
        assert_ne!(again, SAVE);
        assert_eq!(count(&root, &build, &again, 99.0), 1);
        let history = History::of(&root, &build);
        assert_eq!(history.load().unwrap().versions[0].stats["CombinedDPS"], 10.0);
        assert_eq!(count(&root, &build, &SAVE.replace("7,8", "7,9"), 20.0), 2);
        assert_eq!(count(&root, &build, SAVE, 10.0), 3);

        // O save mudou depois da medição: os números não são dele.
        fs::write(&build, SAVE.replace("60", "61")).unwrap();
        record(&root, &build, Some(1), &json!({ "CombinedDPS": 1.0 })).unwrap();
        assert_eq!(history.load().unwrap().versions.len(), 3);
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_new_engine_makes_the_old_numbers_not_comparable() {
        let (root, build) = root("engine");
        count(&root, &build, SAVE, 10.0);
        let history = History::of(&root, &build);
        let comparable = || history.load().unwrap().versions[0].describe(&engine(&root, &build).unwrap())["comparable"].clone();
        assert_eq!(comparable(), true);
        fs::write(root.as_path().join(BRIDGE), "two").unwrap();
        assert_eq!(comparable(), false);
        assert_eq!(count(&root, &build, SAVE, 12.0), 1);
        assert_eq!(history.load().unwrap().versions[0].stats["CombinedDPS"], 12.0);
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_damaged_history_is_never_overwritten() {
        let (root, build) = root("damaged");
        count(&root, &build, SAVE, 10.0);
        let history = History::of(&root, &build);
        let (index, first) = (history.dir.join(INDEX), history.load().unwrap().versions[0].at);
        fs::write(&index, "{").unwrap();
        fs::write(&build, SAVE.replace("60", "61")).unwrap();
        let refused = record(&root, &build, modified_at(&build), &json!({})).unwrap_err();
        assert_eq!(refused.code(), "file_invalid");
        assert_eq!(fs::read_to_string(&index).unwrap(), "{");
        // Sem o índice, o save antigo com a mesma data continua lá.
        fs::remove_file(&index).unwrap();
        let log = history.keep(&build, modified_at(&build).unwrap(), None).unwrap();
        assert_ne!(log.versions[0].at, first);
        assert_eq!(fs::read_to_string(history.save(first)).unwrap(), SAVE);
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn past_the_limit_each_level_keeps_its_last_version() {
        let version = |at: u64, level: u32| Version { at, level, engine: None, stats: BTreeMap::new() };
        let mut versions: Vec<Version> = [(1, 5), (2, 5), (3, 6)].map(|(at, level)| version(at, level)).into();
        versions.extend((4..=LIMIT as u64 + 2).map(|at| version(at, 90)));
        assert_eq!(prune(&mut versions).iter().map(|v| v.at).collect::<Vec<_>>(), [1, 4]);
        assert_eq!(versions.len(), LIMIT);
        assert_eq!(versions[..2].iter().map(|v| (v.at, v.level)).collect::<Vec<_>>(), [(2, 5), (3, 6)]);
    }

    #[test]
    fn the_difference_covers_items_gems_and_passives() {
        let old = Character::from_xml(SAVE).unwrap();
        let newer = SAVE.replace("Old Hat", "New Hat").replace("One I", "Two").replace("7,8", "8,9").replace("level=\"9\"", "level=\"10\"");
        let new = Character::from_xml(&newer.replace("mainSocketGroup=\"1\"", "mainSocketGroup=\"2\"")).unwrap();
        let changed = changes(&old, &new);
        assert_eq!(
            (&changed["items"]["gone"][0]["item"]["name"], &changed["items"]["came"][0]["slot"]),
            (&json!("Old Hat"), &json!("Helmet"))
        );
        assert_eq!(changed["supports"], json!([{ "skill": "Spark", "gone": ["One I"], "came": ["Two"] }]));
        assert_eq!(changed["levels"], json!([{ "name": "Spark", "from": [9, 0], "to": [10, 0] }]));
        assert_eq!(changed["passives"], json!({ "gone": [{ "node": 7, "id": 7 }], "came": [{ "node": 9, "id": 9 }] }));
        assert_eq!((&changed["main"], &changed["setup"]), (&json!(["Spark", "Ice Nova"]), &json!(false)));
    }
}
