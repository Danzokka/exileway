//! O que o app calculou de cada morte e o golpe que a pessoa informou, guardados para não mudar quando o personagem mudar.

use crate::game_log::Death;
use crate::root::{read_or_default, write_atomic};
use crate::{Error, Result, Root, Tools};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;
use std::fs;
use std::io::ErrorKind;
use std::path::Path;
use std::sync::{Mutex, PoisonError};
use std::time::UNIX_EPOCH;

const FILE: &str = "deaths.json";
const MONSTERS: &str = "vendor/pob/src/Data/Misc.lua";
/// shortcut: guarda só as mortes mais novas; arquivar as antigas se alguém pedir.
const MOST: usize = 200;

/// O personagem que morreu, medido pelo motor.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Measured {
    /// Save, skill e versão do app: com os mesmos, a conta de outra morte serve.
    stamp: String,
    /// Build ligado ao personagem que morreu.
    pub build: String,
    /// Nível dele no save.
    pub level: u32,
    /// Data do save, em milissegundos desde 1970.
    pub modified: u64,
    /// O maior golpe de cada tipo, as defesas e o que cada mudança levantaria.
    pub found: Value,
    /// Dano base de um monstro do nível da área, nos dados do Path of Building.
    pub monster: Option<f64>,
}

/// O que se sabe de uma morte além do log.
#[derive(Debug, Default, Clone, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Record {
    /// Conta que o app fez sozinho.
    pub measured: Option<Measured>,
    /// Golpe que a pessoa copiou do Death Recap, com o resultado.
    pub recap: Option<Value>,
}

/// Golpe que a pessoa informou para uma morte.
#[derive(Debug, Clone, Deserialize)]
pub struct Recap {
    /// Hora da morte no log.
    pub at: String,
    /// Valores e resultado, no formato da tela.
    pub value: Value,
}

type Records = BTreeMap<String, Record>;

fn change(root: &Root, at: &str, put: impl FnOnce(&mut Record)) -> Result<Records> {
    static WRITING: Mutex<()> = Mutex::new(());
    let _only_one = WRITING.lock().unwrap_or_else(PoisonError::into_inner);
    let file = root.data().join(FILE);
    let mut records: Records = read_or_default(&file)?;
    put(records.entry(at.into()).or_default());
    while records.len() > MOST {
        records.pop_first();
    }
    write_atomic(&file, json!(records).to_string().as_bytes())?;
    Ok(records)
}

/// O que está guardado de cada morte, pela hora dela, depois do golpe que a tela manda guardar.
///
/// # Errors
///
/// Falha quando o arquivo não pode ser lido ou escrito; um com defeito não é trocado.
pub fn open(root: &Root, recap: Option<Recap>) -> Result<Records> {
    match recap {
        Some(Recap { at, value }) => change(root, &at, |record| record.recap = Some(value)),
        None => read_or_default(&root.data().join(FILE)),
    }
}

/// Apaga tudo, junto com o que veio do log.
///
/// # Errors
///
/// Falha quando o arquivo não pode ser apagado.
pub fn forget(root: &Root) -> Result<()> {
    let file = root.data().join(FILE);
    match fs::remove_file(&file) {
        Err(e) if e.kind() != ErrorKind::NotFound => Err(Error::file(&file)(e)),
        _ => Ok(()),
    }
}

/// Mede o personagem que morreu, uma vez só por morte.
///
/// # Errors
///
/// Falha quando o build dele não existe mais, o motor para ou o arquivo não pode ser escrito.
pub fn measure(tools: &mut Tools, death: &Death) -> Result<Record> {
    let root = tools.root().clone();
    let records = open(&root, None)?;
    if let Some(done) = records.get(&death.at).filter(|record| record.measured.is_some()) {
        return Ok(done.clone());
    }
    let active = root.active_build().ok();
    let used = active.filter(|file| file.file_stem().is_some_and(|name| death.builds.iter().any(|build| *name == **build)));
    let file = match (used, death.builds.first()) {
        (Some(file), _) => file,
        (None, Some(name)) => root.find_build(name)?,
        (None, None) => return Err(Error::BuildNotFound(String::new())),
    };
    let character = root.character(&file)?;
    let build = file.file_stem().unwrap_or_default().to_string_lossy().into_owned();
    let changed = fs::metadata(&file).and_then(|data| data.modified()).map_err(Error::file(&file))?;
    let modified = u64::try_from(changed.duration_since(UNIX_EPOCH).unwrap_or_default().as_millis()).unwrap_or_default();
    let stamp = format!("{build}|{modified}|{}|{}", character.main_group, env!("CARGO_PKG_VERSION"));
    let same = records.into_values().rev().filter_map(|record| record.measured).find(|measured| measured.stamp == stamp);
    let found = match same {
        Some(same) => same.found,
        None => tools.weak_point(&file)?,
    };
    let monster = death.area_level.and_then(|level| monster_damage(root.as_path(), level));
    let measured = Measured { stamp, build, level: character.level, modified, found, monster };
    let records = change(&root, &death.at, |record| record.measured = Some(measured))?;
    Ok(records.get(&death.at).cloned().unwrap_or_default())
}

/// Dano base de um monstro deste nível; nada quando os dados não trazem o nível.
fn monster_damage(root: &Path, level: u32) -> Option<f64> {
    level_in(&fs::read_to_string(root.join(MONSTERS)).ok()?, level)
}

fn level_in(text: &str, level: u32) -> Option<f64> {
    let table = text.split_once("data.monsterDamageTable = {")?.1.split_once('}')?.0;
    table.split(',').nth(usize::try_from(level).ok()?.checked_sub(1)?)?.trim().parse().ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;

    fn root(name: &str) -> Root {
        let dir = env::temp_dir().join(format!("exileway-deaths-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Root::new(dir)
    }

    #[test]
    fn a_typed_hit_stays_with_its_death_until_the_log_is_erased() {
        let root = root("recap");
        assert!(open(&root, None).unwrap().is_empty());
        let recap = |at: &str, fire: u32| Some(Recap { at: at.into(), value: json!({ "hit": { "Fire": fire } }) });
        open(&root, recap("2026/12/24 03:20:00", 10)).unwrap();
        open(&root, recap("2026/12/25 03:20:00", 20)).unwrap();
        let kept = open(&root, None).unwrap();
        assert_eq!(kept["2026/12/24 03:20:00"].recap.as_ref().unwrap()["hit"]["Fire"], 10);
        assert_eq!(kept.len(), 2);
        for day in 0..MOST {
            open(&root, recap(&format!("2027/{day:03}"), 1)).unwrap();
        }
        let kept = open(&root, None).unwrap();
        assert!(kept.len() == MOST && !kept.contains_key("2026/12/24 03:20:00"));
        forget(&root).unwrap();
        forget(&root).unwrap();
        assert!(open(&root, None).unwrap().is_empty());
    }

    #[test]
    fn a_damaged_file_is_not_replaced() {
        let root = root("damaged");
        let file = root.as_path().join(FILE);
        fs::write(&file, "{ half").unwrap();
        assert!(open(&root, Some(Recap { at: "x".into(), value: json!({}) })).is_err());
        assert_eq!(fs::read_to_string(&file).unwrap(), "{ half");
    }

    #[test]
    fn the_damage_of_a_level_that_the_data_does_not_have_is_not_invented() {
        let text = "data.monsterEvasionTable = { 1, 2, }\ndata.monsterDamageTable = { 9.16, 10.26, 11.39, }\n";
        assert_eq!([1, 3].map(|level| level_in(text, level)), [Some(9.16), Some(11.39)]);
        assert_eq!([0, 4, 5].map(|level| level_in(text, level)), [None; 3]);
        assert_eq!(level_in("", 1), None);
    }
}
