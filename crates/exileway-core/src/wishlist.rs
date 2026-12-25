//! O que a pessoa quer comprar ou fazer, com o motivo, o ganho de quando guardou e o preço que ela informou.

use crate::item_tags::{signature, Piece};
use crate::root::{read_json, write_atomic};
use crate::{Error, Result, Root};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::{Mutex, PoisonError};

const FILE: &str = "wishlist.json";

/// Tela de onde o desejo veio.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub enum Origin {
    Compare,
    Queue,
    Assistant,
    Guide,
}

/// O que a pessoa quer.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Thing {
    /// Um item com texto, que o motor mede no melhor espaço.
    Item(Piece),
    /// Uma mudança no formato dos cenários da tela, como a troca de um suporte.
    Change(Value),
    /// Um item que o guia só cita pelo nome, sem mods para medir.
    Named {
        /// Espaço do equipamento.
        slot: String,
        /// Nome em inglês.
        name: String,
    },
}

impl Thing {
    fn is_same(&self, other: &Thing) -> bool {
        match (self, other) {
            (Thing::Item(a), Thing::Item(b)) => signature(a).is_some_and(|a| Some(a) == signature(b)),
            _ => self == other,
        }
    }
}

/// Ganho em porcento do personagem.
#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct Gain {
    pub dps: f64,
    pub ehp: f64,
}

/// Quando a pessoa marcou como comprado ou feito, e com qual personagem.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct Bought {
    pub at: u64,
    pub build: String,
}

/// Um desejo guardado.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Wish {
    /// Identificador único.
    pub id: String,
    /// Quando foi guardado, em milissegundos desde 1970.
    pub at: u64,
    /// De onde veio.
    pub origin: Origin,
    /// O que é.
    pub thing: Thing,
    /// Nome na lista.
    pub name: String,
    /// Raridade do item, como o motor escreve; vazia no que não é item.
    #[serde(default)]
    pub rarity: String,
    /// Por que a pessoa quer.
    pub reason: String,
    /// Personagem em uso quando foi guardado.
    pub build: String,
    /// Skill principal dele naquela hora.
    pub skill: String,
    /// Ganho medido naquela hora; nada quando não dava para medir.
    pub gain: Option<Gain>,
    /// Preço em exalted informado pela pessoa.
    pub price: Option<f64>,
    /// Já comprado ou feito.
    pub bought: Option<Bought>,
}

/// Uma mudança pedida pela tela.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Change {
    /// Guarda um desejo, ou troca o que tem o mesmo identificador.
    Put {
        /// O desejo.
        wish: Box<Wish>,
    },
    /// Tira um desejo.
    Drop {
        /// Identificador dele.
        id: String,
    },
}

/// Resposta para a tela.
#[derive(Debug, Serialize)]
pub struct View {
    /// Na ordem em que foram guardados.
    pub wishes: Vec<Wish>,
    /// O desejo que ficou depois de guardar: o que já existia, quando é o mesmo item ou a mesma mudança.
    pub kept: Option<String>,
}

fn put(wishes: &mut Vec<Wish>, wish: Wish) -> Result<String> {
    if matches!(&wish.thing, Thing::Item(piece) if signature(piece).is_none()) {
        return Err(Error::InvalidArgument { name: "text", reason: "not a copied item".into() });
    }
    let id = wish.id.clone();
    if let Some(old) = wishes.iter_mut().find(|old| old.id == id) {
        *old = wish;
    } else if let Some(same) = wishes.iter().find(|old| old.thing.is_same(&wish.thing)) {
        return Ok(same.id.clone());
    } else {
        wishes.push(wish);
        wishes.sort_by_key(|w| w.at);
    }
    Ok(id)
}

/// A lista, depois da mudança quando há uma.
///
/// # Errors
///
/// Falha quando o texto do item não é um item ou o arquivo não pode ser lido ou gravado; um arquivo ilegível fica como está.
pub fn open(root: &Root, change: Option<Change>) -> Result<View> {
    // Duas mudanças ao mesmo tempo não podem apagar uma à outra.
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    let file = root.as_path().join(FILE);
    let mut wishes: Vec<Wish> = if file.exists() { read_json(&file)? } else { Vec::new() };
    let Some(change) = change else { return Ok(View { wishes, kept: None }) };
    let kept = match change {
        Change::Put { wish } => Some(put(&mut wishes, *wish)?),
        Change::Drop { id } => {
            wishes.retain(|w| w.id != id);
            None
        }
    };
    write_atomic(&file, json!(wishes).to_string().as_bytes())?;
    Ok(View { wishes, kept })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    const RING: &str = "Rarity: Rare\nTest Loop\nSapphire Ring\n--------\nItem Level: 80\n--------\n+15 to maximum Life";

    fn root(name: &str) -> Root {
        let dir = std::env::temp_dir().join(format!("exileway-wishlist-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Root::new(dir)
    }

    fn wish(id: &str, thing: Value) -> Value {
        json!({ "id": id, "at": id.len(), "origin": "compare", "thing": thing, "name": "Test", "reason": "", "build": "monk",
            "skill": "Ice Strike", "gain": { "dps": 1.5, "ehp": 0.0 }, "price": null, "bought": null })
    }

    fn ring(text: &str) -> Value {
        json!({ "item": { "text": text, "base": "Sapphire Ring" } })
    }

    fn save(root: &Root, wish: Value) -> Result<View> {
        open(root, Some(serde_json::from_value(json!({ "kind": "put", "wish": wish })).unwrap()))
    }

    #[test]
    fn a_repeated_wish_opens_the_one_that_exists() {
        let root = root("repeated");
        save(&root, wish("a", ring(RING))).unwrap();
        // A cópia detalhada do mesmo item, e a mesma troca vinda de outra tela.
        let again = save(&root, wish("bb", ring(&RING.replace("+15", "+15(10-19)")))).unwrap();
        assert_eq!((again.wishes.len(), again.kept.as_deref()), (1, Some("a")));
        save(&root, wish("ccc", json!({ "change": { "swap": ["Heft", "Clarity"] } }))).unwrap();
        assert_eq!(save(&root, wish("dddd", json!({ "change": { "swap": ["Heft", "Clarity"] } }))).unwrap().kept.as_deref(), Some("ccc"));
        assert_eq!(save(&root, wish("eeeee", ring(&RING.replace("+15", "+16")))).unwrap().wishes.len(), 3);
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_wish_can_change_leave_and_come_back() {
        let root = root("edit");
        save(&root, wish("a", ring(RING))).unwrap();
        let mut bought = wish("a", ring(RING));
        bought["price"] = json!(12.5);
        bought["bought"] = json!({ "at": 9, "build": "monk" });
        save(&root, bought.clone()).unwrap();
        let kept = open(&root, None).unwrap().wishes.remove(0);
        assert_eq!((kept.price, kept.bought.as_ref().map(|b| b.at)), (Some(12.5), Some(9)));
        assert!(open(&root, Some(Change::Drop { id: "a".into() })).unwrap().wishes.is_empty());
        assert_eq!(save(&root, bought).unwrap().wishes, [kept]);
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_damaged_file_and_a_text_that_is_not_an_item_change_nothing() {
        let root = root("damaged");
        let file = root.as_path().join(FILE);
        assert_eq!(save(&root, wish("a", ring("a password"))).unwrap_err().code(), "invalid_argument");
        assert!(!file.exists());
        fs::write(&file, "[{ half").unwrap();
        assert_eq!(save(&root, wish("a", ring(RING))).unwrap_err().code(), "file_invalid");
        assert_eq!(fs::read_to_string(&file).unwrap(), "[{ half");
        fs::remove_dir_all(root.as_path()).unwrap();
    }
}
