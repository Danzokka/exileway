//! O que uma leitura da loja muda nas vendas: o que chegou, o que saiu e o que voltou.

use super::SECOND_LOOK;
use crate::ledger::{Category, Ledger};
use crate::sales::{End, Listing, Price, Returned, Sale, ASK};
use exileway_trade::shop::Listed;
use serde::Serialize;
use std::cmp::Reverse;
use std::mem;

/// O que uma leitura viu.
#[derive(Debug, Clone)]
pub(super) struct Reading {
    pub(super) account: String,
    pub(super) league: String,
    /// Em milissegundos desde 1970.
    pub(super) at: u64,
    /// Só com todos os anúncios na mão a falta de um quer dizer alguma coisa.
    pub(super) complete: bool,
    pub(super) items: Vec<Listed>,
}

/// Uma venda que o app acabou de concluir.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Sold {
    /// Nome do item.
    pub name: String,
    /// Por quanto estava anunciado.
    pub price: Price,
}

fn shop_of(sale: &Sale) -> Option<&Listing> {
    sale.shop.as_ref()
}

fn missed(sale: &Sale) -> bool {
    shop_of(sale).is_some_and(|shop| shop.missed.is_some())
}

fn is_same(sale: &Sale, listed: &Listed) -> bool {
    shop_of(sale).is_some_and(|shop| shop.mark == listed.mark)
}

fn same_price(sale: &Sale, listed: &Listed) -> bool {
    listed.price == Some((sale.price.count, sale.price.currency.as_str()))
}

/// Se o que a pessoa digitou ou colou é este anúncio.
fn is_alike(sale: &Sale, listed: &Listed) -> bool {
    let same = |a: &str, b: &str| a.trim().to_lowercase() == b.trim().to_lowercase();
    let level = sale.text.lines().find_map(|line| line.trim().strip_prefix("Item Level:")?.trim().parse::<u64>().ok());
    same(&sale.name, &listed.name)
        && (sale.base.is_empty() || same(&sale.base, &listed.base))
        && level.is_none_or(|n| listed.level == Some(n))
}

fn is_open(sale: &Sale) -> bool {
    sale.end.is_none() && sale.shop.is_some()
}

/// A pessoa já deu o fim, e o site ainda mostra o anúncio: a decisão dela vale, e o anúncio não vira outro item.
fn is_lagging(sale: &Sale) -> bool {
    sale.end.is_some() && sale.shop.is_some() && !missed(sale)
}

fn is_guess(sale: &Sale) -> bool {
    missed(sale) && matches!(sale.end, Some(End::Sold { since: Some(_), confirmed: false, .. }))
}

fn is_withdrawn(sale: &Sale) -> bool {
    missed(sale) && matches!(sale.end, Some(End::Withdrawn { .. }))
}

fn is_typed(sale: &Sale) -> bool {
    sale.end.is_none() && sale.shop.is_none()
}

type Which = fn(&Sale) -> bool;
type Same = fn(&Sale, &Listed) -> bool;
/// Quem fica com cada anúncio, do par mais certo para o menos. Entre itens iguais, o preço diz qual deles ficou.
const PAIRS: [(Which, Same); 7] = [
    (is_open, |sale, listed| is_same(sale, listed) && same_price(sale, listed)),
    (is_open, is_same),
    (is_lagging, is_same),
    (is_guess, is_same),
    (is_withdrawn, is_same),
    (is_typed, |sale, listed| is_alike(sale, listed) && same_price(sale, listed)),
    (is_typed, is_alike),
];

fn ended_at(sale: &Sale) -> u64 {
    match sale.end {
        Some(End::Sold { at, .. } | End::Withdrawn { at }) => at,
        None => sale.at,
    }
}

impl Ledger {
    /// Junta a leitura com o que já se sabia. `divine` diz quanto a moeda vale agora.
    pub(super) fn compare(&mut self, reading: Reading, divine: impl Fn(&str) -> Option<f64>) -> Vec<Sold> {
        let Reading { account, league, at, complete, items } = reading;
        let mut sales = mem::take(&mut self.sales);
        let is_ours = |sale: &Sale| shop_of(sale).is_some_and(|shop| shop.account == account);
        // Do mais novo para o mais velho: quem volta desfaz a última venda, não a primeira.
        // O que era de outra conta também pode aparecer nesta, quando a pessoa troca o nome dela.
        let mut order: Vec<usize> = (0..sales.len()).filter(|i| sales[*i].league == league).collect();
        order.sort_by_key(|i| Reverse(ended_at(&sales[*i])));
        let followed: Vec<usize> = order.iter().copied().filter(|i| is_open(&sales[*i]) && is_ours(&sales[*i])).collect();

        let mut items: Vec<Option<Listed>> = items.into_iter().map(Some).collect();
        let mut pairs: Vec<Option<Listed>> = vec![None; sales.len()];
        for (which, same) in PAIRS {
            for &i in &order {
                if pairs[i].is_none() && which(&sales[i]) {
                    let found = items.iter_mut().find(|item| item.as_ref().is_some_and(|item| same(&sales[i], item)));
                    pairs[i] = found.and_then(Option::take);
                }
            }
        }
        // Tudo sumir de uma vez também é o que se vê quando o site falha calado ou a conta muda de nome.
        let vanished = followed.iter().all(|i| pairs[*i].is_none());

        let mut changed = Vec::new();
        let mut sold = Vec::new();
        for &i in &order {
            let sale = &mut sales[i];
            if let Some(listed) = pairs[i].take() {
                if meet(sale, listed, &account, at) {
                    changed.push(i);
                }
            } else if complete && is_ours(sale) {
                let was_open = is_open(sale);
                let Some(shop) = &mut sale.shop else { continue };
                let first = *shop.missed.get_or_insert(at);
                if was_open && (!vanished || at.saturating_sub(first) >= SECOND_LOOK) {
                    let since = shop.seen;
                    let entry = self.may_have(&sales, &league, &sales[i].price, since).then(|| ASK.into());
                    let sale = &mut sales[i];
                    let price = sale.price.clone();
                    sold.push(Sold { name: sale.name.clone(), price: price.clone() });
                    let divine = divine(&price.currency);
                    sale.end = Some(End::Sold { at: first, price, divine, entry, since: Some(since), confirmed: false });
                    changed.push(i);
                }
            }
        }
        let fresh = items.into_iter().flatten().enumerate().filter_map(|(n, listed)| {
            let shop = Some(Listing { account: account.clone(), mark: listed.mark, seen: at, missed: None, back: None });
            let price = priced(listed.price?);
            let Listed { name, base, rarity, .. } = Listed { mark: String::new(), price: None, ..listed };
            // Sem o id do site: ele pode mudar quando o item volta.
            let id = format!("{at}-{n}");
            Some(Sale {
                id,
                at: listed.at.map_or(at, |t| t.min(at)),
                league: league.clone(),
                name,
                base,
                rarity,
                text: String::new(),
                price,
                end: None,
                shop,
            })
        });
        let changed: Vec<Sale> = changed.into_iter().map(|i| sales[i].clone()).chain(fresh).collect();
        self.sales = sales;
        // `put_sale` põe e tira os lançamentos.
        changed.into_iter().for_each(|sale| self.put_sale(sale));
        sold
    }

    /// Se há uma venda lançada à mão desde então que ainda pode ser este pagamento: contar os dois somaria a mesma moeda duas vezes.
    fn may_have(&self, sales: &[Sale], league: &str, price: &Price, since: u64) -> bool {
        let count = i64::from(price.count.get());
        let taken = |id: &str| -> i64 {
            let paid = |sale: &Sale| match &sale.end {
                Some(End::Sold { price, entry: Some(entry), .. }) if entry == id => i64::from(price.count.get()),
                _ => 0,
            };
            sales.iter().map(paid).sum()
        };
        self.entries.iter().any(|e| {
            let by_hand = !e.id.starts_with("sale-") && e.category == Category::Sale && e.league == league;
            by_hand && e.at >= since && e.item == price.currency && e.count - taken(&e.id) >= count
        })
    }
}

fn priced((count, currency): (std::num::NonZeroU32, &str)) -> Price {
    Price { count, currency: currency.into() }
}

/// O anúncio está lá. Devolve se a venda mudou para a pessoa, e não só a hora em que foi vista.
fn meet(sale: &mut Sale, listed: Listed, account: &str, at: u64) -> bool {
    let (lagging, typed) = (is_lagging(sale), sale.shop.is_none());
    let shop = sale.shop.get_or_insert_with(|| Listing { account: account.into(), mark: listed.mark, seen: at, missed: None, back: None });
    if let Some(End::Sold { at: until, since: Some(since), confirmed: false, .. }) = sale.end {
        if !lagging {
            shop.back = Some(Returned { since, until, at });
        }
    }
    (shop.seen, shop.missed) = (at, None);
    shop.account = account.into();
    if lagging {
        return false;
    }
    let returned = sale.end.take().is_some();
    let price = listed.price.map(priced).filter(|price| *price != sale.price);
    let changed = returned || typed || price.is_some();
    sale.price = price.unwrap_or_else(|| sale.price.clone());
    if typed && sale.base.is_empty() && sale.rarity.is_empty() {
        (sale.base, sale.rarity) = (listed.base, listed.rarity);
    }
    changed
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ledger::Entry;
    use std::num::NonZeroU32;

    const MIN: u64 = 60_000;
    const ME: &str = "Example#0000";

    fn item(mark: &str, count: u32) -> Listed {
        Listed {
            mark: mark.into(),
            name: format!("Test {mark}"),
            base: "Gold Ring".into(),
            rarity: "Rare".into(),
            level: Some(68),
            price: NonZeroU32::new(count).map(|n| (n, "Exalted Orb")),
            at: Some(5),
        }
    }

    fn reading(at: u64, items: &[Listed]) -> Reading {
        Reading { account: ME.into(), league: "Test".into(), at: at * MIN, complete: true, items: items.to_vec() }
    }

    /// Lê e devolve o que foi concluído como vendido.
    fn read(ledger: &mut Ledger, reading: Reading) -> Vec<String> {
        let sold = ledger.compare(reading, |_| Some(0.01));
        sold.into_iter().map(|s| format!("{} {}", s.name, s.price.count)).collect()
    }

    fn at(ledger: &mut Ledger, minute: u64, items: &[Listed]) -> Vec<String> {
        read(ledger, reading(minute, items))
    }

    fn state(ledger: &Ledger) -> Vec<(String, u32, &'static str)> {
        let end = |s: &Sale| match s.end {
            None => "open",
            Some(End::Sold { .. }) => "sold",
            Some(End::Withdrawn { .. }) => "withdrawn",
        };
        let mut all: Vec<_> = ledger.sales.iter().map(|s| (s.name.clone(), s.price.count.get(), end(s))).collect();
        all.sort();
        all
    }

    fn row(mark: &str, count: u32, end: &'static str) -> (String, u32, &'static str) {
        (format!("Test {mark}"), count, end)
    }

    fn end(ledger: &mut Ledger, mark: &str, end: End) {
        let mut sale = ledger.sales.iter().find(|s| s.name == format!("Test {mark}")).unwrap().clone();
        sale.end = Some(end);
        ledger.correct_sale(sale);
    }

    fn typed(name: &str, count: u32) -> Sale {
        Sale {
            id: name.into(),
            at: 1,
            league: "Test".into(),
            name: name.into(),
            base: String::new(),
            rarity: String::new(),
            text: String::new(),
            price: Price { count: NonZeroU32::new(count).unwrap(), currency: "Exalted Orb".into() },
            end: None,
            shop: None,
        }
    }

    #[test]
    fn what_leaves_is_sold_and_what_comes_back_was_not() {
        let mut ledger = Ledger::default();
        assert!(at(&mut ledger, 0, &[item("a", 5), item("b", 8)]).is_empty());
        assert_eq!(at(&mut ledger, 15, &[item("b", 8)]), ["Test a 5"]);
        assert_eq!(state(&ledger), [row("a", 5, "sold"), row("b", 8, "open")]);
        assert!(matches!(
            ledger.sales.iter().find(|s| s.end.is_some()).unwrap().end,
            Some(End::Sold { at: 900_000, since: Some(0), confirmed: false, .. })
        ));
        assert_eq!(ledger.entries.iter().map(|e| (e.count, e.at, e.divine)).collect::<Vec<_>>(), [(5, 15 * MIN, Some(0.01))]);
        // Voltou depois de várias leituras, com outro preço.
        assert!(at(&mut ledger, 30, &[item("b", 8)]).is_empty());
        assert!(at(&mut ledger, 45, &[item("b", 8), item("a", 3)]).is_empty());
        assert_eq!(state(&ledger), [row("a", 3, "open"), row("b", 8, "open")]);
        assert!(ledger.entries.is_empty());
        let back = ledger.sales.iter().find(|s| s.name == "Test a").and_then(|s| s.shop.clone()).unwrap().back;
        assert_eq!(back, Some(Returned { since: 0, until: 15 * MIN, at: 45 * MIN }));
        // E agora vendeu mesmo.
        assert_eq!(at(&mut ledger, 60, &[item("b", 8)]), ["Test a 3"]);
        assert_eq!((ledger.sales.len(), ledger.entries.len()), (2, 1));
    }

    #[test]
    fn a_new_price_is_only_a_new_price() {
        let mut ledger = Ledger::default();
        at(&mut ledger, 0, &[item("a", 5), item("b", 8)]);
        assert!(at(&mut ledger, 15, &[item("a", 2), item("b", 8)]).is_empty());
        assert_eq!(state(&ledger), [row("a", 2, "open"), row("b", 8, "open")]);
        // Sem preço, o item continua lá; vale o último que se soube.
        assert!(at(&mut ledger, 30, &[item("a", 0), item("b", 8), item("c", 0)]).is_empty());
        assert_eq!(state(&ledger), [row("a", 2, "open"), row("b", 8, "open")]);
    }

    #[test]
    fn identical_items_are_counted() {
        let mut ledger = Ledger::default();
        at(&mut ledger, 0, &[item("a", 5), item("a", 9), item("a", 9)]);
        assert_eq!(ledger.sales.len(), 3);
        // Saiu o de 9: o preço diz qual dos iguais ficou.
        assert_eq!(at(&mut ledger, 15, &[item("a", 9), item("a", 5)]), ["Test a 9"]);
        assert_eq!(at(&mut ledger, 30, &[item("a", 5)]), ["Test a 9"]);
        at(&mut ledger, 45, &[item("a", 5), item("a", 9)]);
        assert_eq!(state(&ledger), [row("a", 5, "open"), row("a", 9, "open"), row("a", 9, "sold")]);
        assert_eq!(ledger.entries.len(), 1);
    }

    #[test]
    fn an_incomplete_reading_concludes_nothing_but_still_learns() {
        let mut ledger = Ledger::default();
        at(&mut ledger, 0, &[item("a", 5), item("b", 8)]);
        let partial = Reading { complete: false, ..reading(15, &[item("b", 7), item("c", 1)]) };
        assert!(read(&mut ledger, partial).is_empty());
        assert_eq!(state(&ledger), [row("a", 5, "open"), row("b", 7, "open"), row("c", 1, "open")]);
        // À venda desde quando o site viu o anúncio.
        assert_eq!(ledger.sales.iter().find(|s| s.name == "Test c").unwrap().at, 5);
        assert!(read(&mut ledger, Reading { complete: false, ..reading(30, &[]) }).is_empty());
        assert!(ledger.sales.iter().all(|s| s.shop.as_ref().unwrap().missed.is_none()));
        // A falta conta desde a última vez que o app viu o item.
        assert_eq!(at(&mut ledger, 45, &[item("b", 7), item("c", 1)]), ["Test a 5"]);
        assert!(ledger.sales.iter().any(|s| matches!(s.end, Some(End::Sold { since: Some(0), .. }))));
    }

    #[test]
    fn everything_gone_at_once_needs_a_second_reading() {
        let mut ledger = Ledger::default();
        at(&mut ledger, 0, &[item("a", 5), item("b", 8)]);
        assert!(at(&mut ledger, 15, &[]).is_empty());
        // Apertar Atualizar logo em seguida não é uma segunda opinião.
        assert!(at(&mut ledger, 17, &[]).is_empty());
        assert_eq!(at(&mut ledger, 30, &[]).len(), 2);
        // A janela acaba na primeira falta, não na confirmação.
        assert!(ledger.entries.iter().all(|e| e.at == 15 * MIN));

        let mut ledger = Ledger::default();
        at(&mut ledger, 0, &[item("a", 5), item("b", 8)]);
        at(&mut ledger, 15, &[]);
        assert_eq!(at(&mut ledger, 30, &[item("a", 5)]), ["Test b 8"]);
        assert_eq!(state(&ledger), [row("a", 5, "open"), row("b", 8, "sold")]);
    }

    #[test]
    fn another_league_or_account_never_sells_anything() {
        let mut ledger = Ledger::default();
        at(&mut ledger, 0, &[item("a", 5), item("b", 8)]);
        for other in [
            Reading { league: "Other".into(), ..reading(15, &[item("z", 1)]) },
            Reading { account: "Other#0000".into(), ..reading(20, &[item("z", 1)]) },
        ] {
            assert!(read(&mut ledger, other).is_empty());
        }
        assert_eq!(state(&ledger).iter().filter(|(_, _, end)| *end == "open").count(), 4);
        assert!(ledger.entries.is_empty());
        // A conta trocou de nome: tudo pareceu vendido, e volta quando a pessoa corrige o nome.
        at(&mut ledger, 30, &[]);
        assert_eq!(at(&mut ledger, 45, &[]).len(), 2);
        read(&mut ledger, Reading { account: "New#0000".into(), ..reading(60, &[item("a", 5), item("b", 8)]) });
        assert!(ledger.entries.is_empty() && ledger.sales.iter().all(|s| s.end.is_none()));
    }

    #[test]
    fn taken_off_by_the_player_stays_that_way() {
        let mut ledger = Ledger::default();
        at(&mut ledger, 0, &[item("a", 5), item("b", 8)]);
        at(&mut ledger, 15, &[item("b", 8)]);
        end(&mut ledger, "a", End::Withdrawn { at: 16 * MIN });
        assert!(ledger.entries.is_empty());
        assert!(at(&mut ledger, 30, &[item("b", 8)]).is_empty());
        assert_eq!(state(&ledger), [row("a", 5, "withdrawn"), row("b", 8, "open")]);
        // Marcado antes de o site perceber: o anúncio atrasado não o põe de volta nem cria outro.
        end(&mut ledger, "b", End::Withdrawn { at: 31 * MIN });
        at(&mut ledger, 45, &[item("b", 8)]);
        at(&mut ledger, 60, &[]);
        assert_eq!(state(&ledger), [row("a", 5, "withdrawn"), row("b", 8, "withdrawn")]);
        // De volta à loja, continua o mesmo item.
        at(&mut ledger, 75, &[item("a", 6)]);
        assert_eq!(state(&ledger), [row("a", 6, "open"), row("b", 8, "withdrawn")]);
    }

    #[test]
    fn a_sale_corrected_by_the_player_is_not_undone() {
        let mut ledger = Ledger::default();
        at(&mut ledger, 0, &[item("a", 5), item("b", 8)]);
        at(&mut ledger, 15, &[item("b", 8)]);
        let price = typed("x", 4).price;
        end(&mut ledger, "a", End::Sold { at: 15 * MIN, price, divine: None, entry: None, since: Some(0), confirmed: true });
        at(&mut ledger, 30, &[item("b", 8), item("a", 5)]);
        assert_eq!(state(&ledger), [row("a", 5, "open"), row("a", 5, "sold"), row("b", 8, "open")]);
        assert_eq!(ledger.entries.iter().map(|e| e.count).collect::<Vec<_>>(), [4]);
    }

    #[test]
    fn an_old_copy_of_the_screen_does_not_change_what_the_app_saw() {
        let mut ledger = Ledger::default();
        at(&mut ledger, 0, &[item("a", 5), item("b", 8)]);
        let old = ledger.sales[0].clone();
        at(&mut ledger, 15, &[item("a", 5), item("b", 8)]);
        ledger.correct_sale(old.clone());
        assert_eq!(ledger.sales.iter().find(|s| s.id == old.id).unwrap().shop.as_ref().unwrap().seen, 15 * MIN);
    }

    #[test]
    fn a_typed_item_becomes_the_listing_instead_of_a_second_one() {
        let mut ledger = Ledger::default();
        ledger.put_sale(typed("test A", 5));
        ledger.put_sale(typed("Other thing", 5));
        ledger.put_sale(Sale { text: "Item Level: 70".into(), ..typed("Test b", 5) });
        at(&mut ledger, 0, &[item("a", 6), item("b", 8)]);
        assert_eq!(
            state(&ledger),
            [("Other thing".into(), 5, "open"), row("b", 5, "open"), row("b", 8, "open"), ("test A".into(), 6, "open")]
        );
        // O que só a pessoa anotou não some com a leitura.
        assert_eq!(at(&mut ledger, 15, &[item("b", 8)]), ["test A 6"]);
        assert_eq!(state(&ledger).iter().filter(|(_, _, end)| *end == "open").count(), 3);
    }

    #[test]
    fn a_payment_told_by_hand_is_asked_about_instead_of_added() {
        let told = |minute: u64, count| Entry {
            id: "b".into(),
            at: minute * MIN,
            league: "Test".into(),
            item: "Exalted Orb".into(),
            count,
            divine: None,
            category: Category::Sale,
        };
        for (entry, total) in [(told(10, 5), 5), (told(10, 4), 9), (told(0, 5), 5)] {
            let mut ledger = Ledger { entries: vec![entry], ..Ledger::default() };
            at(&mut ledger, 0, &[item("a", 5), item("b", 8)]);
            at(&mut ledger, 15, &[item("b", 8)]);
            assert_eq!(ledger.entries.iter().map(|e| e.count).sum::<i64>(), total);
        }
        // De antes de o item ser visto pela última vez: não pode ser esta venda.
        let mut ledger = Ledger { entries: vec![told(10, 5)], ..Ledger::default() };
        at(&mut ledger, 12, &[item("a", 5), item("b", 8)]);
        at(&mut ledger, 27, &[item("b", 8)]);
        assert_eq!(ledger.entries.len(), 2);
    }
}
