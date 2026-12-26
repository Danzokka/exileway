//! O stash de agora, para a tela, o terminal e o assistente lerem o mesmo dado.
//!
//! Não repete o livro-caixa: lá ficam as leituras de abas que já passaram, com liga e hora, e dá para tirar uma sem mexer no
//! stash. Daqui saem as pilhas somadas à mão ou pelo atalho, que não são de aba nenhuma, e o que cada aba tem hoje, para a
//! próxima leitura dela trocar só a parte dela.

use crate::root::{read_or_default, write_atomic};
use crate::{Error, Result, Root};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;
use std::fs::{self, OpenOptions};
use std::io::ErrorKind;
use std::sync::{Mutex, PoisonError};

const FILE: &str = "stash.json";

/// Quantos há de cada item, pelo nome em inglês.
type Piles = BTreeMap<String, u64>;

/// Quanto o stash valia num dia.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Day {
    /// Dia no computador da pessoa, como `2026-12-25`.
    pub day: String,
    /// Valor em divine.
    pub worth: f64,
}

/// O que a pessoa contou.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Stash {
    /// Última contagem ou ajuste, em milissegundos desde 1970; nada no que foi contado antes de o app guardar a hora.
    pub at: Option<u64>,
    /// Tudo somado.
    pub piles: Piles,
    /// A última leitura de cada aba.
    pub tabs: Vec<Piles>,
    /// Um valor por dia.
    pub log: Vec<Day>,
}

/// O stash guardado, depois de trocado quando `new` vem. Só responde a uma troca depois de reler o arquivo do disco.
///
/// # Errors
///
/// Falha quando o arquivo não pode ser lido ou gravado; um arquivo ilegível fica como está.
pub fn open(root: &Root, new: Option<Stash>) -> Result<Stash> {
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    let file = root.as_path().join(FILE);
    let kept: Stash = read_or_default(&file)?;
    let Some(new) = new else { return Ok(kept) };
    let bytes = json!(new).to_string().into_bytes();
    write_atomic(&file, &bytes)?;
    // A tela apaga a cópia antiga com esta resposta, então ela só sai com o arquivo inteiro no disco.
    OpenOptions::new().write(true).open(&file).and_then(|f| f.sync_all()).map_err(Error::file(&file))?;
    if fs::read(&file).map_err(Error::file(&file))? != bytes {
        return Err(Error::file(&file)(ErrorKind::InvalidData.into()));
    }
    Ok(new)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn root(name: &str) -> Root {
        let dir = std::env::temp_dir().join(format!("exileway-stash-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Root::new(dir)
    }

    fn counted(orbs: u64) -> Stash {
        // Como a tela manda o que já estava contado, sem a hora.
        serde_json::from_value(json!({
            "at": null, "piles": { "Divine Orb": orbs, "Chaos Orb": 7 }, "tabs": [{ "Chaos Orb": 7 }], "log": [{ "day": "2026-12-01", "worth": 0.1 }],
        }))
        .unwrap()
    }

    #[test]
    fn what_was_counted_moves_and_moving_again_changes_nothing() {
        let root = root("move");
        assert_eq!(open(&root, None).unwrap(), Stash::default());
        assert!(!root.as_path().join(FILE).exists());
        for _ in 0..2 {
            open(&root, Some(counted(3))).unwrap();
            assert_eq!(open(&root, None).unwrap(), counted(3));
        }
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_damaged_stash_is_never_overwritten() {
        let root = root("damaged");
        let file = root.as_path().join(FILE);
        fs::write(&file, "{ half").unwrap();
        assert_eq!(open(&root, None).unwrap_err().code(), "file_invalid");
        assert_eq!(open(&root, Some(counted(3))).unwrap_err().code(), "file_invalid");
        assert_eq!(fs::read_to_string(&file).unwrap(), "{ half");
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    #[cfg(unix)]
    fn a_failed_write_keeps_the_file_and_says_so() {
        use std::os::unix::fs::PermissionsExt;
        let root = root("failed");
        open(&root, Some(counted(3))).unwrap();
        // Uma pasta só de leitura não aceita o arquivo novo.
        let lock = |on: bool| fs::set_permissions(root.as_path(), fs::Permissions::from_mode(if on { 0o500 } else { 0o700 })).unwrap();
        lock(true);
        assert_eq!(open(&root, Some(counted(9))).unwrap_err().code(), "file_failed");
        lock(false);
        assert_eq!(open(&root, None).unwrap(), counted(3));
        fs::remove_dir_all(root.as_path()).unwrap();
    }
}
