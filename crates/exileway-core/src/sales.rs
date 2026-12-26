//! O que a pessoa pôs à venda, digitado por ela ou achado na loja por [`crate::shop`]. O que foi vendido vira um lançamento
//! do livro-caixa, na mesma gravação.

use crate::ledger::{Category, Entry, Ledger};
use serde::{Deserialize, Serialize};
use std::num::NonZeroU32;
use std::time::{SystemTime, UNIX_EPOCH};

/// Quanto a pessoa pediu ou recebeu.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Price {
    /// Quantas moedas; o jogo só aceita número inteiro.
    pub count: NonZeroU32,
    /// Nome da moeda em inglês, o mesmo do Stash e do Mercado.
    pub currency: String,
}

/// Como a venda acabou.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum End {
    /// Vendido.
    Sold {
        /// Quando a pessoa marcou ou o app deu falta do item, em milissegundos desde 1970.
        at: u64,
        /// Quanto entrou.
        price: Price,
        /// Preço de cada moeda em divine naquela hora; nada quando não havia preço.
        divine: Option<f64>,
        /// O lançamento que já tinha este pagamento, vindo de uma contagem do stash. Sem ele, a venda cria o seu.
        /// Com [`ASK`], a venda espera a pessoa dizer.
        entry: Option<String>,
        /// Só na venda que o app concluiu: a última vez que ele viu o item na loja.
        #[serde(default, skip_serializing_if = "Option::is_none")]
        since: Option<u64>,
        /// A pessoa corrigiu a venda que o app concluiu, e ele não a desfaz mais.
        #[serde(default)]
        confirmed: bool,
    },
    /// Retirado da venda.
    Withdrawn {
        /// Quando a pessoa marcou, em milissegundos desde 1970.
        at: u64,
    },
}

/// No lugar do lançamento, quando o livro-caixa já tem uma venda que pode ser este pagamento.
pub const ASK: &str = "?";

/// A venda que o app desfez porque o item voltou à loja.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Returned {
    /// Quando o app tinha visto o item pela última vez, em milissegundos desde 1970.
    pub since: u64,
    /// Quando deu falta dele.
    pub until: u64,
    /// Quando ele voltou.
    pub at: u64,
}

/// O anúncio que o app acompanha na loja da pessoa.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Listing {
    /// Conta em que ele está.
    pub account: String,
    /// O que identifica o item, sem preço, lugar, data nem identificador do site.
    pub mark: String,
    /// Última leitura em que ele estava lá, em milissegundos desde 1970.
    pub seen: u64,
    /// Primeira leitura completa sem ele.
    #[serde(default)]
    pub missed: Option<u64>,
    /// A última venda que o app desfez.
    #[serde(default)]
    pub back: Option<Returned>,
}

/// Um item posto à venda. Nunca guarda quem comprou.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Sale {
    /// Identificador único.
    pub id: String,
    /// Quando foi posto à venda, em milissegundos desde 1970.
    pub at: u64,
    /// Liga do personagem em uso.
    pub league: String,
    /// Nome do item.
    pub name: String,
    /// Base, em inglês; vazia quando a pessoa só digitou o nome.
    pub base: String,
    /// Raridade, como o jogo copia; vazia quando a pessoa só digitou o nome.
    pub rarity: String,
    /// Texto copiado do jogo; vazio quando a pessoa só digitou o nome.
    pub text: String,
    /// Preço pedido.
    pub price: Price,
    /// Nada enquanto está à venda.
    pub end: Option<End>,
    /// Nada no item que só a pessoa anotou.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shop: Option<Listing>,
}

fn entry_id(sale: &str) -> String {
    format!("sale-{sale}")
}

impl Ledger {
    /// Guarda a venda que a tela mandou. O que o app sabe da loja é dele: a tela pode ter uma cópia de antes da última leitura.
    pub(crate) fn correct_sale(&mut self, mut sale: Sale) {
        if let (Some(shop), Some(known)) = (&mut sale.shop, self.sales.iter().find(|s| s.id == sale.id).and_then(|s| s.shop.as_ref())) {
            shop.clone_from(known);
        }
        self.put_sale(sale);
    }

    pub(crate) fn put_sale(&mut self, sale: Sale) {
        self.drop_sale(&sale.id);
        if let Some(End::Sold { at, price, divine, entry: None, .. }) = &sale.end {
            self.entries.push(Entry {
                id: entry_id(&sale.id),
                at: *at,
                league: sale.league.clone(),
                item: price.currency.clone(),
                count: price.count.get().into(),
                divine: *divine,
                category: Category::Sale,
            });
            self.entries.sort_by_key(|e| e.at);
        }
        self.sales.push(sale);
        self.sales.sort_by_key(|s| s.at);
    }

    pub(crate) fn drop_sale(&mut self, id: &str) {
        self.sales.retain(|s| s.id != id);
        self.entries.retain(|e| e.id != entry_id(id));
        self.sales_at = SystemTime::now().duration_since(UNIX_EPOCH).ok().map(|t| t.as_millis() as u64);
    }
}

#[cfg(test)]
mod tests {
    use crate::ledger::{open, Change, Ledger};
    use crate::Root;
    use serde_json::{json, Value};
    use std::fs;

    fn root(name: &str) -> Root {
        let dir = std::env::temp_dir().join(format!("exileway-sales-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Root::new(dir)
    }

    fn change(value: Value) -> Option<Change> {
        Some(serde_json::from_value(value).unwrap())
    }

    fn put(root: &Root, end: Value) -> Ledger {
        let sale = json!({ "id": "a", "at": 1, "league": "Test", "name": "Test Loop", "base": "", "rarity": "", "text": "",
            "price": { "count": 5, "currency": "Exalted Orb" }, "end": end });
        open(root, change(json!({ "kind": "put_sale", "sale": sale }))).unwrap()
    }

    fn sold(count: u32, entry: Option<&str>) -> Value {
        json!({ "sold": { "at": 9, "price": { "count": count, "currency": "Exalted Orb" }, "divine": 0.01, "entry": entry } })
    }

    fn money(ledger: &Ledger) -> Vec<(&str, i64)> {
        ledger.entries.iter().map(|e| (e.id.as_str(), e.count)).collect()
    }

    #[test]
    fn a_sale_enters_the_ledger_once_and_leaves_when_undone() {
        let root = root("once");
        let listed = put(&root, Value::Null);
        assert!(listed.entries.is_empty() && listed.sales_at.is_some());
        put(&root, sold(5, None));
        // Corrigir o preço troca o lançamento, não soma outro.
        assert_eq!(money(&put(&root, sold(4, None))), [("sale-a", 4)]);
        assert!(put(&root, Value::Null).entries.is_empty());
        put(&root, sold(5, None));
        assert!(put(&root, json!({ "withdrawn": { "at": 9 } })).entries.is_empty());
        put(&root, sold(5, None));
        let gone = open(&root, change(json!({ "kind": "drop_sale", "id": "a" }))).unwrap();
        assert!(gone.sales.is_empty() && gone.entries.is_empty());
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_payment_already_in_the_ledger_is_not_added_again() {
        let root = root("linked");
        // Um livro-caixa de antes das vendas continua valendo.
        let old = json!({ "counts": [], "prices": {}, "entries": [{ "id": "b", "at": 3, "league": "Test", "item": "Exalted Orb", "count": 8, "divine": 0.01, "category": "sale" }] });
        fs::write(root.as_path().join("ledger.json"), old.to_string()).unwrap();
        assert_eq!(money(&put(&root, sold(5, Some("b")))), [("b", 8)]);
        assert_eq!(money(&put(&root, Value::Null)), [("b", 8)]);
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_price_of_nothing_is_refused() {
        assert!(serde_json::from_value::<super::Price>(json!({ "count": 0, "currency": "Exalted Orb" })).is_err());
    }
}
