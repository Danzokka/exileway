//! Etiquetas e notas que a pessoa põe nos itens e nas pilhas do stash.

use crate::root::{read_json, write_atomic};
use crate::{Error, Result, Root};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::{BTreeMap, BTreeSet};
use std::sync::{Mutex, PoisonError};

const FILE: &str = "item-tags.json";
/// O jogo põe esta linha antes do nome quando o personagem não pode usar o item.
const UNUSABLE: &str = "You cannot use this item";

/// O que a pessoa pôs num item ou numa pilha. Vazia, quer dizer que ela já decidiu não pôr nada.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Mark {
    /// `keep`, `sell`, `other_character` ou o texto que a pessoa criou.
    pub tags: Vec<String>,
    /// Nota livre.
    pub note: String,
}

impl Mark {
    fn cleaned(self) -> Self {
        let mut tags: Vec<String> = Vec::new();
        for tag in self.tags.iter().map(|t| t.trim()).filter(|t| !t.is_empty()) {
            if !tags.iter().any(|t| t == tag) {
                tags.push(tag.into());
            }
        }
        Mark { tags, note: self.note.trim().into() }
    }

    fn is_empty(&self) -> bool {
        self.tags.is_empty() && self.note.is_empty()
    }
}

/// Um item copiado do jogo e a base que o motor reconheceu: num item mágico, o texto mistura a base com os mods.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Piece {
    /// Texto copiado.
    pub text: String,
    /// Base, em inglês.
    pub base: String,
}

/// O que identifica um item, já que o jogo não copia um número dele.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) struct Signature {
    base: String,
    level: String,
    rarity: String,
    mods: Vec<String>,
}

/// Um item com etiqueta.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Tagged {
    /// Nome do item quando ganhou a etiqueta.
    pub name: String,
    #[serde(flatten)]
    signature: Signature,
    #[serde(flatten)]
    mark: Mark,
}

impl Tagged {
    pub(crate) fn read(piece: &Piece) -> Option<Self> {
        let mut lines = piece.text.lines().map(str::trim).filter(|l| !l.is_empty() && !l.starts_with("---") && !l.starts_with(UNUSABLE));
        let rarity = lines.find_map(|line| line.strip_prefix("Rarity:"))?.trim().to_lowercase();
        let name = lines.next()?.to_string();
        let rest: Vec<&str> = lines.collect();
        let level_at = rest.iter().position(|line| line.starts_with("Item Level:"));
        let level = level_at.and_then(|at| rest[at].split_once(':')).map_or("", |(_, level)| level.trim()).to_string();
        let after = level_at.map_or(0, |at| at + 1);
        let mut mods: Vec<String> =
            rest[after..].iter().filter(|l| !l.starts_with("Note:")).map(|l| plain(l)).filter(|l| !l.is_empty()).collect();
        mods.sort();
        let signature = Signature { base: piece.base.clone(), level, rarity, mods };
        Some(Tagged { name, signature, mark: Mark::default() })
    }

    pub(crate) fn rarity(&self) -> &str {
        &self.signature.rarity
    }

    /// As linhas de mod, implícito, runa e estado, sem faixas nem cabeçalhos.
    pub(crate) fn lines(&self) -> &[String] {
        &self.signature.mods
    }

    /// Se é o mesmo item de antes; nada quando só a pessoa pode dizer.
    pub(crate) fn is_same(&self, old: &Self) -> Option<bool> {
        let named = old.signature.rarity == "rare" && old.name != old.signature.base;
        if named || self.signature != old.signature {
            // O nome de um raro é sorteado e não muda; um normal ou mágico não tem nada só dele.
            return if self.may_come_from(old) { named.then_some(true) } else { Some(false) };
        }
        Some(true)
    }

    /// Se este item pode ser o outro depois de um craft: a base e o nível não mudam, um raro ou único não troca de nome,
    /// e um item normal ou mágico fica com pelo menos metade dos mods.
    fn may_come_from(&self, old: &Self) -> bool {
        let (new_one, old_one) = (&self.signature, &old.signature);
        if (&new_one.base, &new_one.level) != (&old_one.base, &old_one.level) {
            return false;
        }
        if matches!(old_one.rarity.as_str(), "rare" | "unique") {
            return new_one.rarity == old_one.rarity && self.name == old.name;
        }
        let kinds: Vec<String> = new_one.mods.iter().map(|m| kind(m)).collect();
        let kept = old_one.mods.iter().filter(|m| kinds.contains(&kind(m))).count();
        new_one.rarity != "normal" && kept * 2 >= old_one.mods.len()
    }
}

/// A assinatura de um texto copiado; nada quando ele não é um item.
pub(crate) fn signature(piece: &Piece) -> Option<Signature> {
    Tagged::read(piece).map(|item| item.signature)
}

/// O mod sem o que só a cópia detalhada traz: o cabeçalho entre chaves, as faixas e a origem entre parênteses.
fn plain(line: &str) -> String {
    let (mut out, mut depth) = (String::new(), 0);
    for c in line.split(" — Unscalable").next().unwrap_or_default().chars() {
        match c {
            '{' | '(' => depth += 1,
            '}' | ')' if depth > 0 => depth -= 1,
            _ if depth == 0 => out.push(c),
            _ => {}
        }
    }
    out.trim().into()
}

/// O mod sem os números, que uma Divine Orb sorteia de novo.
pub(crate) fn kind(line: &str) -> String {
    line.chars().filter(|c| c.is_alphabetic()).collect()
}

/// O arquivo. As pilhas ficam pelo nome em inglês, o mesmo do Stash e do Mercado.
#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct Kept {
    items: Vec<Tagged>,
    piles: BTreeMap<String, Mark>,
}

/// Onde a etiqueta vai.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Target {
    /// Um item copiado.
    Item(Piece),
    /// Uma pilha, pelo nome em inglês.
    Pile(String),
}

/// Uma mudança pedida pela tela.
#[derive(Debug, Clone, Deserialize)]
pub struct Change {
    /// O item ou a pilha.
    pub target: Target,
    /// O que fica no lugar do que havia; nada esquece o item.
    pub mark: Option<Mark>,
}

/// O que se sabe de um item medido.
#[derive(Debug, Default, Serialize)]
pub struct Found {
    /// A etiqueta dele, quando não mudou desde que a ganhou.
    pub mark: Option<Mark>,
    /// Um item com etiqueta que pode ser este antes de um craft. Só a pessoa pode confirmar.
    pub like: Option<Tagged>,
}

/// Resposta para a tela.
#[derive(Debug, Serialize)]
pub struct View {
    /// Na ordem dos itens pedidos.
    pub items: Vec<Found>,
    /// Etiqueta de cada pilha, pelo nome.
    pub piles: BTreeMap<String, Mark>,
    /// Todas as etiquetas em uso.
    pub used: BTreeSet<String>,
}

impl Kept {
    fn apply(&mut self, Change { target, mark }: Change) -> Result<()> {
        let mark = mark.map(Mark::cleaned);
        match target {
            Target::Item(piece) => {
                let item = Tagged::read(&piece);
                let item = item.ok_or_else(|| Error::InvalidArgument { name: "text", reason: "not a copied item".into() })?;
                self.items.retain(|old| old.signature != item.signature);
                self.items.extend(mark.map(|mark| Tagged { mark, ..item }));
            }
            Target::Pile(name) => match mark.filter(|mark| !mark.is_empty()) {
                Some(mark) => drop(self.piles.insert(name, mark)),
                None => drop(self.piles.remove(&name)),
            },
        }
        Ok(())
    }

    fn find(&self, piece: &Piece) -> Found {
        let Some(item) = Tagged::read(piece) else { return Found::default() };
        if let Some(same) = self.items.iter().find(|old| old.signature == item.signature) {
            return Found { mark: Some(same.mark.clone()), like: None };
        }
        // O mais novo primeiro: depois de dois crafts, a etiqueta que vale é a da última versão.
        let like = self.items.iter().rev().find(|old| !old.mark.is_empty() && item.may_come_from(old));
        Found { mark: None, like: like.cloned() }
    }
}

/// As etiquetas dos itens pedidos e de todas as pilhas, depois da mudança quando há uma.
///
/// # Errors
///
/// Falha quando o texto da mudança não é um item ou o arquivo não pode ser lido ou gravado; um arquivo ilegível fica como está.
pub fn open(root: &Root, items: &[Piece], change: Option<Change>) -> Result<View> {
    // Duas mudanças ao mesmo tempo não podem apagar uma à outra.
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    let file = root.as_path().join(FILE);
    let mut kept: Kept = if file.exists() { read_json(&file)? } else { Kept::default() };
    if let Some(change) = change {
        kept.apply(change)?;
        write_atomic(&file, json!(kept).to_string().as_bytes())?;
    }
    let marks = kept.items.iter().map(|item| &item.mark).chain(kept.piles.values());
    let used = marks.flat_map(|mark| mark.tags.iter().cloned()).collect();
    Ok(View { items: items.iter().map(|piece| kept.find(piece)).collect(), used, piles: kept.piles })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    const BOOTS: &str = "Item Class: Boots\r\nRarity: Rare\r\nTest Track\r\nWrapped Sandals\r\n--------\r\nQuality: +10% (augmented)\r\n--------\r\nItem Level: 80\r\n--------\r\n+15 to maximum Life\r\n30% increased Movement Speed\r\n";

    fn root(name: &str) -> Root {
        let dir = std::env::temp_dir().join(format!("exileway-tags-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Root::new(dir)
    }

    fn boots(text: &str) -> Piece {
        Piece { text: text.into(), base: "Wrapped Sandals".into() }
    }

    fn put(root: &Root, target: Target, tags: &[&str]) {
        let mark = Mark { tags: tags.iter().map(|t| t.to_string()).collect(), note: String::new() };
        open(root, &[], Some(Change { target, mark: Some(mark) })).unwrap();
    }

    fn found(root: &Root, text: &str) -> (Option<Vec<String>>, Option<String>) {
        let found = open(root, &[boots(text)], None).unwrap().items.remove(0);
        (found.mark.map(|m| m.tags), found.like.map(|l| l.name))
    }

    #[test]
    fn the_same_item_copied_again_keeps_its_tag_and_so_does_an_identical_one() {
        let root = root("same");
        put(&root, Target::Item(boots(BOOTS)), &["keep", " keep ", ""]);
        let kept = (Some(vec!["keep".to_string()]), None);
        assert_eq!(found(&root, BOOTS), kept);
        let detailed = "Item Class: Boots\nRarity: Rare\nYou cannot use this item. Its stats will be ignored\n--------\nTest Track\nWrapped Sandals\n--------\nItem Level: 80\n--------\n{ Prefix Modifier \"Hale\" (Tier: 9) — Life }\n+15(10-19) to maximum Life\n{ Prefix Modifier \"Test\" (Tier: 1) — Speed }\n30% increased Movement Speed\n--------\nNote: ~price 1 exalted";
        assert_eq!(found(&root, detailed), kept);
        // Outro item, com nome próprio e tudo o mais igual: não há como separar os dois.
        assert_eq!(found(&root, &BOOTS.replace("Test Track", "Other Track")), kept);
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_crafted_item_is_only_offered_the_tag() {
        let root = root("craft");
        put(&root, Target::Item(boots(BOOTS)), &["sell"]);
        let crafted = BOOTS.replace("+15 to", "+90 to") + "+20% to Fire Resistance";
        assert_eq!(found(&root, &crafted), (None, Some("Test Track".into())));
        for other in [
            crafted.replace("Test Track", "Other Track"),
            crafted.replace("Level: 80", "Level: 81"),
            crafted.replace("Rarity: Rare", "Rarity: Unique"),
        ] {
            assert_eq!(found(&root, &other), (None, None), "{other}");
        }
        // "Não é" guarda uma etiqueta vazia, e o app não pergunta de novo.
        put(&root, Target::Item(boots(&crafted)), &[]);
        assert_eq!(found(&root, &crafted), (Some(vec![]), None));
        open(&root, &[], Some(Change { target: Target::Item(boots(&crafted)), mark: None })).unwrap();
        assert_eq!(found(&root, &crafted).1, Some("Test Track".into()));
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_magic_item_made_rare_is_recognized_by_its_mods() {
        let root = root("magic");
        let magic = "Rarity: Magic\nHale Wrapped Sandals\n--------\nItem Level: 80\n--------\n+15 to maximum Life";
        put(&root, Target::Item(boots(magic)), &["keep"]);
        assert_eq!(found(&root, BOOTS).1, Some("Hale Wrapped Sandals".into()));
        assert_eq!(found(&root, &BOOTS.replace("+15 to maximum Life", "+15 to maximum Mana")), (None, None));
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn piles_go_by_name() {
        let root = root("piles");
        let pile = || Target::Pile("Divine Orb".into());
        put(&root, pile(), &["keep", "para o monge"]);
        let view = open(&root, &[], None).unwrap();
        assert_eq!(view.piles["Divine Orb"].tags, ["keep", "para o monge"]);
        assert_eq!(view.used.len(), 2);
        put(&root, pile(), &[]);
        assert!(open(&root, &[], None).unwrap().piles.is_empty());
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_damaged_file_and_a_text_that_is_not_an_item_change_nothing() {
        let root = root("damaged");
        let change = |target| Some(Change { target, mark: Some(Mark::default()) });
        assert_eq!(open(&root, &[], change(Target::Item(boots("a password")))).unwrap_err().code(), "invalid_argument");
        let file = root.as_path().join(FILE);
        assert!(!file.exists());
        fs::write(&file, "{ half").unwrap();
        assert_eq!(open(&root, &[], change(Target::Pile("Divine Orb".into()))).unwrap_err().code(), "file_invalid");
        assert_eq!(fs::read_to_string(&file).unwrap(), "{ half");
        fs::remove_dir_all(root.as_path()).unwrap();
    }
}
