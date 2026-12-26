//! Uma leitura inteira da loja: que perguntas fazer até ver todos os anúncios, sem saber como elas chegam ao site.

use super::Stop;
use exileway_trade::shop::{account_search, read_detail, Detail, Found, Listed, Range, FETCH_SIZE};
use serde_json::Value;
use std::collections::HashSet;

/// Acima disto, ler tudo passaria da parte do limite do site que o app se permite, e a leitura fica parcial.
const MOST: usize = 500;
/// Onde cortar a loja em faixas de preço, em exalted, quando ela não cabe numa resposta.
const CUTS: [u32; 6] = [1, 5, 20, 100, 500, 2500];

/// Um pedido ao site.
#[derive(Debug)]
pub(super) enum Call<'a> {
    Search(Value),
    Details { query: &'a str, ids: &'a [String] },
}

/// O que uma leitura viu.
#[derive(Debug, Default)]
pub(super) struct Gathered {
    pub(super) items: Vec<Listed>,
    /// Quantos anúncios o site diz que existem.
    pub(super) total: usize,
    /// Só uma leitura de todos os anúncios pode dizer que um saiu.
    pub(super) complete: bool,
    /// Por que parou antes do fim.
    pub(super) stop: Option<Stop>,
}

pub(super) fn gather(account: &str, ask: &mut dyn FnMut(Call<'_>) -> Result<Value, Stop>) -> Gathered {
    let mut got = Gathered::default();
    let (mut pages, mut known) = (Vec::new(), HashSet::new());
    got.stop = search_all(account, ask, &mut got.total, &mut pages, &mut known).err();
    let whole = known.len() >= got.total;
    for (query, ids) in &pages {
        for ids in ids.chunks(FETCH_SIZE) {
            if got.stop.is_some() {
                return got;
            }
            match ask(Call::Details { query, ids }).map(|answer| answer["result"].as_array().cloned()) {
                Ok(Some(entries)) => {
                    for entry in &entries {
                        match read_detail(entry, account) {
                            Detail::Listed(listed) => got.items.push(listed),
                            Detail::Unread => {}
                            // O filtro da conta não valeu: nada do que veio é confiável.
                            Detail::Foreign => return Gathered { stop: Some(Stop::Strange), ..Gathered::default() },
                        }
                    }
                }
                Ok(None) => got.stop = Some(Stop::Strange),
                Err(stop) => got.stop = Some(stop),
            }
        }
    }
    got.complete = got.stop.is_none() && whole && got.items.len() == known.len();
    got
}

/// Pergunta até conhecer todos os anúncios: do mais barato, do mais caro e, se ainda faltar, uma faixa de preço por vez.
fn search_all(
    account: &str,
    ask: &mut dyn FnMut(Call<'_>) -> Result<Value, Stop>,
    total: &mut usize,
    pages: &mut Vec<(String, Vec<String>)>,
    known: &mut HashSet<String>,
) -> Result<(), Stop> {
    let mut search = |cheapest_first, range: Range, known: &mut HashSet<String>| {
        let found = Found::read(&ask(Call::Search(account_search(account, cheapest_first, range)))?).ok_or(Stop::Strange)?;
        let more = found.total > found.ids.len();
        pages.push((found.query, found.ids.into_iter().filter(|id| known.insert(id.clone())).collect()));
        Ok((found.total, more))
    };
    *total = search(true, (None, None), known)?.0;
    if known.len() < *total {
        search(false, (None, None), known)?;
    }
    if *total > MOST {
        return Ok(());
    }
    let starts = [None].into_iter().chain(CUTS.map(Some));
    for range in starts.zip(CUTS.map(Some).into_iter().chain([None])) {
        if known.len() >= *total {
            break;
        }
        let (_, more) = search(true, range, known)?;
        if more && known.len() < *total {
            search(false, range, known)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const ACCOUNT: &str = "Example#0000";

    /// Um site de mentira com um anúncio por preço, que devolve no máximo `page` por pergunta.
    struct Site {
        prices: Vec<u32>,
        page: usize,
        calls: usize,
        fail_at: Option<(usize, Stop)>,
        lost: Option<String>,
        owner: &'static str,
    }

    impl Site {
        fn new(prices: impl IntoIterator<Item = u32>, page: usize) -> Self {
            Site { prices: prices.into_iter().collect(), page, calls: 0, fail_at: None, lost: None, owner: ACCOUNT }
        }

        fn ask(&mut self, call: Call<'_>) -> Result<Value, Stop> {
            self.calls += 1;
            if let Some((_, stop)) = self.fail_at.filter(|(at, _)| *at == self.calls) {
                return Err(stop);
            }
            Ok(match call {
                Call::Search(body) => {
                    let limit = &body["query"]["filters"]["trade_filters"]["filters"]["price"];
                    let (min, max) = (limit["min"].as_u64().unwrap_or(0), limit["max"].as_u64().unwrap_or(u64::MAX));
                    let mut fits: Vec<(u32, usize)> =
                        self.prices.iter().copied().zip(0..).filter(|(p, _)| (min..=max).contains(&u64::from(*p))).collect();
                    fits.sort_unstable();
                    if body["sort"]["price"] == "desc" {
                        fits.reverse();
                    }
                    let ids: Vec<String> = fits.iter().take(self.page).map(|(_, n)| format!("id{n}")).collect();
                    json!({ "id": "q", "result": ids, "total": fits.len() })
                }
                Call::Details { ids, .. } => {
                    assert!(ids.len() <= FETCH_SIZE);
                    let entry = |id: &String| json!({ "listing": { "account": { "name": self.owner } }, "item": { "typeLine": id, "rarity": "Normal" } });
                    let entries: Vec<Value> =
                        ids.iter().map(|id| if self.lost.as_ref() == Some(id) { Value::Null } else { entry(id) }).collect();
                    json!({ "result": entries })
                }
            })
        }

        fn read(&mut self) -> Gathered {
            gather(ACCOUNT, &mut |call| self.ask(call))
        }
    }

    #[test]
    fn a_small_shop_takes_one_question() {
        let mut site = Site::new([1, 1, 5], 50);
        let got = site.read();
        assert!(got.complete && got.items.len() == 3 && site.calls == 2);
        let empty = Site::new([], 50).read();
        assert!(empty.complete && empty.total == 0 && empty.stop.is_none());
    }

    #[test]
    fn a_big_shop_is_read_in_parts_or_told_to_be_partial() {
        let got = Site::new(1..=80, 50).read();
        assert!(got.complete && got.items.len() == 80);
        // Precisa das faixas de preço, e cada anúncio entra uma vez só.
        let got = Site::new((0..200).map(|n| [1, 3, 10, 50, 200, 1000, 9000][n % 7]), 50).read();
        assert_eq!((got.complete, got.items.len()), (true, 200));
        // Preço igual em tudo: nenhuma faixa separa.
        let got = Site::new([7; 200], 50).read();
        assert!(!got.complete && got.stop.is_none() && got.total == 200 && got.items.len() < 200);
        let mut huge = Site::new([1; 10_000], 50);
        assert!(!huge.read().complete && huge.calls < 15);
    }

    #[test]
    fn a_reading_cut_short_is_never_complete() {
        for at in 1..=3 {
            let mut site = Site::new(1..=20, 50);
            site.fail_at = Some((at, Stop::Offline));
            let got = site.read();
            assert_eq!((got.complete, got.stop, site.calls), (false, Some(Stop::Offline), at));
        }
        let mut site = Site::new([1, 2], 50);
        site.lost = Some("id1".into());
        let got = site.read();
        assert_eq!((got.complete, got.items.len(), got.stop), (false, 1, None));
    }

    #[test]
    fn items_of_another_account_are_thrown_away() {
        let mut site = Site::new([1, 2], 50);
        site.owner = "Other#0000";
        let got = site.read();
        assert!(got.items.is_empty() && !got.complete && got.stop == Some(Stop::Strange));
        let got = gather(ACCOUNT, &mut |_| Ok(json!({ "error": { "code": 2 } })));
        assert!(!got.complete && got.stop == Some(Stop::Strange));
    }
}
