//! O que a pessoa já pegou em cada área, por personagem, e as notas dela sobre mapas e tablets.

use crate::areas::{self, Kind};
use crate::root::{read_json, write_atomic};
use crate::{Error, Result, Root};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Mutex, PoisonError};

const FILE: &str = "area-guide.json";

/// Uma nota da pessoa, com o conjunto de tablets quando há um.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Note {
    /// Identificador único.
    pub id: String,
    /// Mapa ou objetivo.
    pub name: String,
    /// O que ela escreveu.
    #[serde(default)]
    pub text: String,
    /// Tablets do conjunto, na ordem em que foram escritos.
    #[serde(default)]
    pub tablets: Vec<String>,
}

/// O que fica no arquivo.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Saved {
    /// Recompensas já pegas por cada build.
    pub done: BTreeMap<String, BTreeSet<String>>,
    /// Na ordem em que foram criadas.
    pub notes: Vec<Note>,
}

/// Uma mudança pedida pela tela ou pelo cartão.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Change {
    /// Marca ou desmarca uma recompensa como feita.
    Mark {
        /// Personagem que a pegou.
        build: String,
        /// Identificador da recompensa.
        id: String,
        /// Falso desfaz.
        done: bool,
    },
    /// Guarda uma nota, ou troca a que tem o mesmo identificador.
    PutNote {
        /// A nota.
        note: Note,
    },
    /// Tira uma nota.
    DropNote {
        /// Identificador dela.
        id: String,
    },
}

/// O que está guardado, depois da mudança quando há uma.
///
/// # Errors
///
/// Falha quando a nota não tem nome ou o arquivo não pode ser lido ou gravado; um arquivo ilegível fica como está.
pub fn open(root: &Root, change: Option<Change>) -> Result<Saved> {
    // O cartão e a tela podem mudar o arquivo ao mesmo tempo.
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    let file = root.as_path().join(FILE);
    let mut saved: Saved = if file.exists() { read_json(&file)? } else { Saved::default() };
    match change {
        None => return Ok(saved),
        Some(Change::Mark { build, id, done }) => {
            let taken = saved.done.entry(build).or_default();
            if done {
                taken.insert(id);
            } else {
                taken.remove(&id);
            }
        }
        Some(Change::PutNote { note }) => {
            if note.name.trim().is_empty() {
                return Err(Error::InvalidArgument { name: "name", reason: "a note needs a name".into() });
            }
            match saved.notes.iter_mut().find(|old| old.id == note.id) {
                Some(old) => *old = note,
                None => saved.notes.push(note),
            }
        }
        Some(Change::DropNote { id }) => saved.notes.retain(|note| note.id != id),
    }
    write_atomic(&file, json!(saved).to_string().as_bytes())?;
    Ok(saved)
}

/// Nome de cada área do jogo pelo identificador que o log usa, sem os hideouts.
pub fn names(root: &Root) -> BTreeMap<String, String> {
    let places = areas::load(&root.as_path().join(areas::FILE));
    places
        .into_iter()
        .filter(|(_, place)| place.kind != Kind::Hideout && !place.name.is_empty())
        .map(|(id, place)| (id, place.name))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn root(name: &str) -> Root {
        let dir = std::env::temp_dir().join(format!("exileway-area-guide-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Root::new(dir)
    }

    fn ask(root: &Root, change: serde_json::Value) -> Result<Saved> {
        open(root, Some(serde_json::from_value(change).unwrap()))
    }

    #[test]
    fn a_reward_is_done_for_one_character_and_can_come_back() {
        let root = root("done");
        let mark = |build: &str, done: bool| ask(&root, json!({ "kind": "mark", "build": build, "id": "beira", "done": done })).unwrap();
        mark("monk", true);
        let saved = open(&root, None).unwrap();
        assert!(saved.done["monk"].contains("beira") && !saved.done.contains_key("witch"));
        mark("witch", true);
        let saved = mark("monk", false);
        assert!(saved.done["monk"].is_empty() && saved.done["witch"].contains("beira"));
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_note_changes_leaves_and_comes_back() {
        let root = root("notes");
        let note =
            |text: &str| json!({ "kind": "put_note", "note": { "id": "1", "name": "Seepage", "text": text, "tablets": ["Breach"] } });
        ask(&root, note("old")).unwrap();
        let saved = ask(&root, note("new")).unwrap();
        assert_eq!((saved.notes.len(), saved.notes[0].text.as_str()), (1, "new"));
        assert!(ask(&root, json!({ "kind": "drop_note", "id": "1" })).unwrap().notes.is_empty());
        assert_eq!(ask(&root, note("new")).unwrap(), saved);
        assert_eq!(ask(&root, json!({ "kind": "put_note", "note": { "id": "2", "name": " " } })).unwrap_err().code(), "invalid_argument");
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_damaged_file_stays_as_it_is() {
        let root = root("damaged");
        let file = root.as_path().join(FILE);
        fs::write(&file, "{ half").unwrap();
        assert_eq!(ask(&root, json!({ "kind": "drop_note", "id": "1" })).unwrap_err().code(), "file_invalid");
        assert_eq!(fs::read_to_string(&file).unwrap(), "{ half");
        fs::remove_dir_all(root.as_path()).unwrap();
    }
}
