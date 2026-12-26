//! Livro-caixa: as contagens de cada aba, os preços da hora de cada uma e a origem que a pessoa deu ao que entrou e saiu.

use crate::root::{read_or_default, write_atomic};
use crate::sales::Sale;
use crate::shop::Shop;
use crate::{Error, Result, Root};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;
use std::fs::OpenOptions;
use std::io::{ErrorKind, Write};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};

const FILE: &str = "ledger.json";
const EXPORT: &str = "exileway-ledger";

/// Uma aba contada inteira. Só quantidades: o preço fica em [`Ledger::prices`].
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Count {
    /// Hora da contagem, em milissegundos desde 1970.
    pub at: u64,
    /// A mesma aba repete o número de uma contagem para a outra.
    pub tab: u64,
    /// Liga do personagem em uso.
    pub league: String,
    /// Hora dos preços que valiam, em segundos desde 1970.
    pub priced: u64,
    /// Quantos havia de cada item.
    pub items: BTreeMap<String, u64>,
    /// Itens que podem ter estado na aba sem a leitura ter certeza.
    pub unread: Vec<String>,
}

/// De onde veio ou para onde foi.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub enum Category {
    Farm,
    Sale,
    Purchase,
    Craft,
    Other,
}

/// Um lançamento que a pessoa confirmou.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Entry {
    /// Identificador único.
    pub id: String,
    /// Hora da contagem que mostrou a diferença, em milissegundos desde 1970.
    pub at: u64,
    /// Liga em que aconteceu.
    pub league: String,
    /// Nome em inglês.
    pub item: String,
    /// Positivo quando entrou, negativo quando saiu.
    pub count: i64,
    /// Preço de cada um em divine naquela hora; nada quando não havia preço.
    pub divine: Option<f64>,
    /// Origem dada pela pessoa.
    pub category: Category,
}

/// Preço em divine por liga, hora da leitura e item.
type Prices = BTreeMap<String, BTreeMap<u64, BTreeMap<String, f64>>>;

/// Tudo o que foi guardado, do mais antigo para o mais novo.
#[derive(Debug, Default, PartialEq, Serialize, Deserialize)]
#[serde(default)]
pub struct Ledger {
    /// Contagens de abas.
    pub counts: Vec<Count>,
    /// Preços da hora das contagens.
    pub prices: Prices,
    /// Lançamentos confirmados.
    pub entries: Vec<Entry>,
    /// O que está ou esteve à venda.
    pub sales: Vec<Sale>,
    /// Última mudança nas vendas, em milissegundos desde 1970.
    pub sales_at: Option<u64>,
    /// A última leitura da loja da pessoa; nada antes da primeira.
    pub shop: Option<Shop>,
}

/// Uma mudança pedida pela tela.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum Change {
    /// Guarda uma contagem e os preços que a tela mostrava.
    Count {
        /// A contagem.
        count: Count,
        /// Preço de cada item em divine.
        prices: BTreeMap<String, f64>,
    },
    /// Tira uma contagem errada.
    DropCount {
        /// Hora da contagem.
        at: u64,
        /// Aba contada.
        tab: u64,
    },
    /// Guarda lançamentos; o que repete um identificador troca o antigo.
    Put {
        /// Os lançamentos.
        entries: Vec<Entry>,
    },
    /// Tira lançamentos.
    Drop {
        /// Identificadores deles.
        ids: Vec<String>,
    },
    /// Guarda uma venda, ou troca a que tem o mesmo identificador, junto com o lançamento dela.
    PutSale {
        /// A venda.
        sale: Box<Sale>,
    },
    /// Tira uma venda e o lançamento dela.
    DropSale {
        /// Identificador dela.
        id: String,
    },
}

impl Ledger {
    fn apply(&mut self, change: Change) {
        match change {
            Change::Count { count, prices } => {
                self.prices.entry(count.league.clone()).or_default().entry(count.priced).or_default().extend(prices);
                self.counts.push(count);
                self.counts.sort_by_key(|c| c.at);
            }
            Change::DropCount { at, tab } => self.counts.retain(|c| (c.at, c.tab) != (at, tab)),
            Change::Put { entries } => {
                self.entries.retain(|old| entries.iter().all(|new| new.id != old.id));
                self.entries.extend(entries);
                self.entries.sort_by_key(|e| e.at);
            }
            Change::Drop { ids } => self.entries.retain(|e| !ids.contains(&e.id)),
            Change::PutSale { sale } => self.correct_sale(*sale),
            Change::DropSale { id } => self.drop_sale(&id),
        }
    }
}

/// O livro-caixa, depois da mudança quando há uma.
///
/// # Errors
///
/// Falha quando o arquivo não pode ser lido ou gravado; um arquivo ilegível fica como está.
pub fn open(root: &Root, change: Option<Change>) -> Result<Ledger> {
    let Some(change) = change else {
        let _turn = turn();
        return read_or_default(&root.data().join(FILE));
    };
    edit(root, |ledger| ledger.apply(change)).map(|(ledger, ())| ledger)
}

/// Duas mudanças ao mesmo tempo não podem apagar uma à outra.
fn turn() -> MutexGuard<'static, ()> {
    static TURN: Mutex<()> = Mutex::new(());
    TURN.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Muda o livro-caixa e grava, numa vez só.
pub(crate) fn edit<T>(root: &Root, work: impl FnOnce(&mut Ledger) -> T) -> Result<(Ledger, T)> {
    let _turn = turn();
    let file = root.data().join(FILE);
    let mut ledger: Ledger = read_or_default(&file)?;
    let done = work(&mut ledger);
    // shortcut: o arquivo é regravado inteiro e nunca é podado; separar por liga se passar de alguns MB.
    write_atomic(&file, json!(ledger).to_string().as_bytes())?;
    Ok((ledger, done))
}

/// Grava a planilha na pasta, com um nome que ainda não existe, e devolve onde ficou.
///
/// # Errors
///
/// Falha quando a pasta não aceita o arquivo.
pub fn export(dir: &Path, text: &str) -> Result<PathBuf> {
    let mut copy = 1;
    loop {
        let name = if copy == 1 { format!("{EXPORT}.csv") } else { format!("{EXPORT} ({copy}).csv") };
        let path = dir.join(name);
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Err(e) if e.kind() == ErrorKind::AlreadyExists => copy += 1,
            opened => {
                opened.and_then(|mut file| file.write_all(text.as_bytes())).map_err(Error::file(&path))?;
                return Ok(path);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn root(name: &str) -> Root {
        let dir = std::env::temp_dir().join(format!("exileway-ledger-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Root::new(dir)
    }

    fn change(value: serde_json::Value) -> Option<Change> {
        Some(serde_json::from_value(value).unwrap())
    }

    fn count(at: u64, priced: u64, orbs: u64, price: f64) -> Option<Change> {
        let count =
            json!({ "at": at, "tab": 7, "league": "Test", "priced": priced, "items": { "Divine Orb": orbs, "Not Sold": 1 }, "unread": [] });
        change(json!({ "kind": "count", "count": count, "prices": { "Divine Orb": price } }))
    }

    #[test]
    fn counts_keep_quantities_apart_from_the_prices_of_each_hour() {
        let root = root("counts");
        open(&root, count(2000, 20, 5, 1.5)).unwrap();
        open(&root, count(1000, 10, 3, 1.0)).unwrap();
        // Outra aba contada com os mesmos preços não apaga os que já estavam lá.
        open(&root, change(json!({ "kind": "count", "count": { "at": 3000, "tab": 8, "league": "Test", "priced": 20, "items": { "Chaos Orb": 1 }, "unread": [] }, "prices": { "Chaos Orb": 0.1 } }))).unwrap();
        let kept = open(&root, None).unwrap();
        assert_eq!(
            kept.counts.iter().map(|c| (c.at, c.items.get("Divine Orb").copied())).collect::<Vec<_>>(),
            [(1000, Some(3)), (2000, Some(5)), (3000, None)]
        );
        assert_eq!(json!(kept.prices), json!({ "Test": { "10": { "Divine Orb": 1.0 }, "20": { "Chaos Orb": 0.1, "Divine Orb": 1.5 } } }));
        assert_eq!(open(&root, change(json!({ "kind": "drop_count", "at": 1000, "tab": 7 }))).unwrap().counts.len(), 2);
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn an_entry_can_change_category_leave_and_come_back() {
        let root = root("entries");
        let entry = |id: &str, category: &str| json!({ "id": id, "at": 5, "league": "Test", "item": "Divine Orb", "count": -3, "divine": null, "category": category });
        open(&root, change(json!({ "kind": "put", "entries": [entry("a", "farm"), entry("b", "craft")] }))).unwrap();
        let kept = open(&root, change(json!({ "kind": "put", "entries": [entry("a", "sale")] }))).unwrap();
        let mut found: Vec<_> = kept.entries.iter().map(|e| (e.id.as_str(), e.category)).collect();
        found.sort_by_key(|(id, _)| *id);
        assert_eq!(found, [("a", Category::Sale), ("b", Category::Craft)]);
        assert_eq!(open(&root, change(json!({ "kind": "drop", "ids": ["a"] }))).unwrap().entries.len(), 1);
        assert_eq!(open(&root, None).unwrap().entries[0].id, "b");
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_damaged_ledger_is_never_overwritten() {
        let root = root("damaged");
        let file = root.as_path().join(FILE);
        fs::write(&file, "{ half").unwrap();
        assert_eq!(open(&root, count(1, 1, 1, 1.0)).unwrap_err().code(), "file_invalid");
        assert_eq!(fs::read_to_string(&file).unwrap(), "{ half");
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn exporting_again_keeps_the_first_file() {
        let root = root("export");
        let (first, second) = (export(root.as_path(), "one").unwrap(), export(root.as_path(), "two").unwrap());
        assert_ne!(first, second);
        assert_eq!((fs::read_to_string(first).unwrap(), fs::read_to_string(second).unwrap()), ("one".into(), "two".into()));
        fs::remove_dir_all(root.as_path()).unwrap();
    }
}
