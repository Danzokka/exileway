//! Os anúncios de uma conta como o site do trade os responde sem login: a pergunta, a resposta, o ritmo e o que identifica um item.
//! Nada aqui usa a rede; quem pergunta é `exileway_core::shop`.

use serde_json::{json, Value};
use std::num::NonZeroU32;

/// Quantos itens cabem em um pedido de detalhes.
pub const FETCH_SIZE: usize = 10;
/// Maior nome aceito; o do jogo nem chega perto.
const LONGEST_NAME: usize = 200;
/// Nome curto do site e nome em inglês das moedas aceitas como preço, conferidos em `/api/trade2/data/static` em 26/12/2026.
const COINS: [(&str, &str); 36] = [
    ("exalted", "Exalted Orb"),
    ("greater-exalted-orb", "Greater Exalted Orb"),
    ("perfect-exalted-orb", "Perfect Exalted Orb"),
    ("divine", "Divine Orb"),
    ("chaos", "Chaos Orb"),
    ("greater-chaos-orb", "Greater Chaos Orb"),
    ("perfect-chaos-orb", "Perfect Chaos Orb"),
    ("regal", "Regal Orb"),
    ("greater-regal-orb", "Greater Regal Orb"),
    ("perfect-regal-orb", "Perfect Regal Orb"),
    ("annul", "Orb of Annulment"),
    ("alch", "Orb of Alchemy"),
    ("vaal", "Vaal Orb"),
    ("chance", "Orb of Chance"),
    ("aug", "Orb of Augmentation"),
    ("greater-orb-of-augmentation", "Greater Orb of Augmentation"),
    ("perfect-orb-of-augmentation", "Perfect Orb of Augmentation"),
    ("transmute", "Orb of Transmutation"),
    ("greater-orb-of-transmutation", "Greater Orb of Transmutation"),
    ("perfect-orb-of-transmutation", "Perfect Orb of Transmutation"),
    ("mirror", "Mirror of Kalandra"),
    ("hinekoras-lock", "Hinekora's Lock"),
    ("fracturing-orb", "Fracturing Orb"),
    ("artificers", "Artificer's Orb"),
    ("cryptic-key", "Cryptic Key"),
    ("mark-of-silas", "Mark of Silas"),
    ("lesser-jewellers-orb", "Lesser Jeweller's Orb"),
    ("greater-jewellers-orb", "Greater Jeweller's Orb"),
    ("perfect-jewellers-orb", "Perfect Jeweller's Orb"),
    ("scrap", "Armourer's Scrap"),
    ("whetstone", "Blacksmith's Whetstone"),
    ("etcher", "Arcanist's Etcher"),
    ("bauble", "Glassblower's Bauble"),
    ("gcp", "Gemcutter's Prism"),
    ("wisdom", "Scroll of Wisdom"),
    ("regal-shard", "Regal Shard"),
];
/// O que muda o item e o site diz só com verdadeiro ou falso.
const FLAGS: [&str; 7] = ["corrupted", "duplicated", "sanctified", "desecrated", "fractured", "identified", "mirrored"];

/// Se o texto tem a forma de um nome de conta, `Nome#1234`: qualquer outro acharia zero anúncios sem dar erro.
pub fn is_account(name: &str) -> bool {
    let digits = |n: &str| n.len() >= 4 && n.bytes().all(|b| b.is_ascii_digit());
    name.len() <= 64
        && !name.chars().any(char::is_control)
        && name.rsplit_once('#').is_some_and(|(name, n)| !name.trim().is_empty() && !name.contains('#') && digits(n))
}

/// Faixa de preço de uma pergunta, em valor equivalente a exalted.
pub type Range = (Option<u32>, Option<u32>);

/// O corpo da pergunta pelos anúncios da conta.
pub fn account_search(account: &str, cheapest_first: bool, (min, max): Range) -> Value {
    let mut filters = json!({ "account": { "input": account } });
    if min.is_some() || max.is_some() {
        filters["price"] = json!({ "min": min, "max": max });
        if let Some(price) = filters["price"].as_object_mut() {
            price.retain(|_, limit| !limit.is_null());
        }
    }
    json!({
        "query": { "status": { "option": "any" }, "filters": { "trade_filters": { "filters": filters } } },
        "sort": { "price": if cheapest_first { "asc" } else { "desc" } },
    })
}

/// O que uma pergunta achou.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Found {
    /// Identificador da pergunta, para pedir os detalhes.
    pub query: String,
    /// Identificadores dos anúncios. Só servem para pedir os detalhes e não contar um duas vezes na mesma leitura: o item que
    /// volta à loja pode ganhar outro, então nada os guarda.
    pub ids: Vec<String>,
    /// Quantos existem, que pode ser mais do que veio.
    pub total: usize,
}

impl Found {
    /// Lê a resposta; nada quando ela não tem a forma esperada.
    pub fn read(answer: &Value) -> Option<Self> {
        let ids = answer["result"].as_array()?.iter().map(|id| id.as_str().filter(|id| is_id(id)).map(str::to_string));
        Some(Found { query: answer["id"].as_str()?.into(), ids: ids.collect::<Option<_>>()?, total: answer["total"].as_u64()? as usize })
    }
}

// Vai no endereço do próximo pedido.
fn is_id(id: &str) -> bool {
    (1..=128).contains(&id.len()) && id.bytes().all(|b| b.is_ascii_alphanumeric())
}

/// Um item anunciado.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Listed {
    /// O que identifica o item em si; veja [`mark`].
    pub mark: String,
    /// Nome, ou o tipo quando ele não tem um.
    pub name: String,
    /// Base em inglês; vazia quando o nome já é o tipo.
    pub base: String,
    /// Raridade em inglês.
    pub rarity: String,
    /// Nível do item.
    pub level: Option<u64>,
    /// Quantas moedas e o nome em inglês; nada sem preço, com preço quebrado ou em moeda desconhecida.
    pub price: Option<(NonZeroU32, &'static str)>,
    /// Quando o site viu o anúncio, em milissegundos desde 1970.
    pub at: Option<u64>,
}

/// O que veio no lugar de um identificador.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Detail {
    /// O anúncio.
    Listed(Listed),
    /// Saiu entre a pergunta e os detalhes, ou não deu para ler.
    Unread,
    /// É de outra conta: a resposta não serve.
    Foreign,
}

/// Lê um anúncio dos detalhes, que precisa ser desta conta.
pub fn read_detail(entry: &Value, account: &str) -> Detail {
    let (listing, item) = (&entry["listing"], &entry["item"]);
    let Some(owner) = listing["account"]["name"].as_str() else { return Detail::Unread };
    if owner.to_lowercase() != account.to_lowercase() {
        return Detail::Foreign;
    }
    let field = |key: &str| item[key].as_str().map(plain).filter(|text| text.len() <= LONGEST_NAME).unwrap_or_default();
    let (name, kind) = (field("name"), field("typeLine"));
    if entry["gone"] == true || kind.is_empty() {
        return Detail::Unread;
    }
    let (name, base) = if name.is_empty() { (kind, String::new()) } else { (name, kind) };
    let price = &listing["price"];
    let coin = COINS.iter().find(|(id, _)| price["currency"] == **id).map(|(_, name)| *name);
    // shortcut: preço quebrado (1.5 divine) fica como sem preço, porque o livro-caixa só guarda moedas inteiras; trocar se aparecer.
    let count = price["amount"].as_f64().filter(|n| n.fract() == 0.0 && *n <= f64::from(u32::MAX)).and_then(|n| NonZeroU32::new(n as u32));
    Detail::Listed(Listed {
        mark: mark(item),
        name,
        base,
        rarity: field("rarity"),
        level: item["ilvl"].as_u64(),
        price: count.zip(coin),
        at: listing["indexed"].as_str().and_then(milliseconds),
    })
}

/// A impressão digital do item: nome, tipo, raridade, nível, pilha, qualidade, encaixes, runas, estado e cada mod com os valores.
/// Preço, lugar no stash, identificador e data ficam de fora, porque mudam sem o item mudar.
/// Acrescentar ou tirar um campo daqui faz todo item já guardado parecer outro.
fn mark(item: &Value) -> String {
    let list = |key: &str| item[key].as_array().map(Vec::as_slice).unwrap_or_default();
    let field = |key: &str| item[key].as_str().map(plain).unwrap_or_default();
    // As outras propriedades são contas do jogo sobre estas, ou mudam sozinhas, como a carga de um frasco.
    let levels: Vec<String> = list("properties")
        .iter()
        .filter_map(|p| Some((plain(p["name"].as_str()?), &p["values"][0][0])))
        .filter(|(name, _)| name.starts_with("Quality") || name == "Level")
        .map(|(name, value)| format!("{name} {value}"))
        .collect();
    let mut mods: Vec<String> = item
        .as_object()
        .into_iter()
        .flatten()
        .filter(|(key, _)| key.ends_with("Mods"))
        .flat_map(|(key, lines)| lines.as_array().into_iter().flatten().map(move |line| (key, line)))
        .filter_map(|(key, line)| Some(format!("{key} {}", plain(line.as_str().or_else(|| line["description"].as_str())?))))
        .collect();
    // O site não promete a ordem.
    mods.sort_unstable();
    let mut runes: Vec<String> = list("socketedItems").iter().filter_map(|rune| rune["typeLine"].as_str().map(plain)).collect();
    runes.sort_unstable();
    let flags: Vec<&str> = FLAGS.into_iter().filter(|flag| item[*flag] == true).collect();
    json!([
        field("name"),
        field("typeLine"),
        field("baseType"),
        field("rarity"),
        item["ilvl"],
        item["stackSize"],
        levels,
        [list("sockets").len(), list("gemSockets").len()],
        runes,
        flags,
        mods
    ])
    .to_string()
}

/// O texto sem as marcas de ligação do jogo: `[Attack|Attacks]` vira `Attacks` e `[Cold]` vira `Cold`.
fn plain(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some((before, after)) = rest.split_once('[') {
        let Some((link, after)) = after.split_once(']') else { break };
        out.push_str(before);
        out.push_str(link.rsplit('|').next().unwrap_or(link));
        rest = after;
    }
    out.push_str(rest);
    out.trim().to_string()
}

/// `2026-12-15T14:12:13Z` em milissegundos desde 1970.
fn milliseconds(date: &str) -> Option<u64> {
    let parts: Vec<u64> = date.strip_suffix('Z')?.split(['-', 'T', ':']).map(|n| n.parse().ok()).collect::<Option<_>>()?;
    let [year, month @ 1..=12, day @ 1..=31, hour @ 0..=23, minute @ 0..=59, second @ 0..=60] = parts[..] else { return None };
    (1970..=9999).contains(&year).then_some(())?;
    // O ano começa em março, para o dia a mais do bissexto ficar no fim.
    let (y, m) = if month > 2 { (year, month - 3) } else { (year - 1, month + 9) };
    let days = y * 365 + y / 4 - y / 100 + y / 400 + (153 * m + 2) / 5 + day - 1 - 719_468;
    Some((((days * 24 + hour) * 60 + minute) * 60 + second) * 1000)
}

/// Quantos segundos esperar antes do próximo pedido igual, pelos cabeçalhos `X-Rate-Limit-Ip` e `X-Rate-Limit-Ip-State`.
/// O app usa só metade de cada limite: a outra fica para a pessoa, que usa o site na mesma rede.
pub fn pause(limits: &str, state: &str) -> Option<u64> {
    let triples = |text: &str| -> Option<Vec<[u64; 3]>> {
        text.split(',').map(|rule| rule.trim().split(':').map(|n| n.parse().ok()).collect::<Option<Vec<_>>>()?.try_into().ok()).collect()
    };
    let (limits, state) = (triples(limits)?, triples(state)?);
    let waits = limits.iter().zip(&state).map(|([most, period, _], [used, _, banned])| match banned {
        0 if used * 2 < *most => 0,
        0 => *period,
        banned => *banned,
    });
    (limits.len() == state.len()).then(|| waits.max()).flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    const ACCOUNT: &str = "Example#0000";

    fn entry() -> Value {
        json!({
            "id": "aa11",
            "listing": { "indexed": "2026-12-15T14:12:13Z", "stash": { "name": "~shop", "x": 1, "y": 11 },
                "price": { "type": "~b/o", "amount": 1, "currency": "exalted" }, "account": { "name": ACCOUNT, "online": null } },
            "item": { "id": "aa11", "name": "Test Knuckle", "typeLine": "Gold Ring", "baseType": "Gold Ring", "rarity": "Rare", "ilvl": 68,
                "identified": true, "note": "~b/o 1 exalted", "icon": "https://example.com/a.png",
                "properties": [{ "name": "[Quality]", "values": [["+20%", 1]] }, { "name": "Currently has {0} Charges", "values": [["7", 0]] }],
                "implicitMods": [{ "description": "14% increased [ItemRarity|Rarity of Items] found" }],
                "explicitMods": [{ "description": "Adds 7 to 16 [Physical|Physical] Damage to [Attack|Attacks]", "mods": [{ "tier": "P3" }] }, "+19 to maximum Life"],
                "sockets": [{ "group": 0 }], "socketedItems": [{ "typeLine": "Test Rune" }] }
        })
    }

    fn listed(change: impl FnOnce(&mut Value)) -> Listed {
        let mut entry = entry();
        change(&mut entry);
        match read_detail(&entry, "example#0000") {
            Detail::Listed(listed) => listed,
            other => panic!("{other:?}"),
        }
    }

    #[test]
    fn what_is_not_the_item_stays_out_of_the_mark() {
        let same = listed(|_| ());
        assert_eq!((same.name.as_str(), same.base.as_str(), same.level), ("Test Knuckle", "Gold Ring", Some(68)));
        assert_eq!((same.price, same.at), (Some((NonZeroU32::MIN, "Exalted Orb")), Some(1_797_343_933_000)));
        // De volta à loja: outro identificador, outro lugar, outra data e outro preço.
        let back = listed(|e| {
            e["id"] = json!("bb22");
            e["item"]["id"] = json!("bb22");
            e["item"]["note"] = json!("~b/o 9 divine");
            e["item"]["icon"] = json!("https://example.com/b.png");
            e["item"]["properties"][1]["values"][0][0] = json!("3");
            e["item"]["explicitMods"][0]["mods"][0]["tier"] = json!("P4");
            e["item"]["explicitMods"].as_array_mut().unwrap().reverse();
            e["listing"]["indexed"] = json!("2026-12-20T01:00:00Z");
            e["listing"]["stash"] = json!({ "name": "other", "x": 5, "y": 5 });
            e["listing"]["price"] = json!({ "amount": 9, "currency": "divine" });
        });
        assert_eq!(back.mark, same.mark);
        assert_eq!(back.price, NonZeroU32::new(9).map(|n| (n, "Divine Orb")));
        assert!(!["aa11", "~shop", "exalted", ACCOUNT, "2026"].iter().any(|text| same.mark.contains(text)), "{}", same.mark);
    }

    #[test]
    fn any_change_in_the_item_changes_the_mark() {
        let same = listed(|_| ()).mark;
        let changes: [fn(&mut Value); 10] = [
            |i| i["name"] = json!("Test Loop"),
            |i| i["typeLine"] = json!("Ruby Ring"),
            |i| i["rarity"] = json!("Unique"),
            |i| i["ilvl"] = json!(69),
            |i| i["stackSize"] = json!(10),
            |i| i["corrupted"] = json!(true),
            |i| i["properties"][0]["values"][0][0] = json!("+19%"),
            |i| i["explicitMods"][1] = json!("+20 to maximum Life"),
            |i| i["socketedItems"][0]["typeLine"] = json!("Other Rune"),
            |i| i["desecratedMods"] = json!(["+1 to Strength"]),
        ];
        for (n, change) in changes.into_iter().enumerate() {
            assert_ne!(listed(|e| change(&mut e["item"])).mark, same, "{n}");
        }
    }

    #[test]
    fn a_strange_price_is_no_price_and_another_account_is_refused() {
        for price in [
            json!(null),
            json!({ "amount": 1.5, "currency": "divine" }),
            json!({ "amount": 0, "currency": "divine" }),
            json!({ "amount": 2, "currency": "pebble" }),
        ] {
            assert_eq!(listed(|e| e["listing"]["price"] = price).price, None);
        }
        assert_eq!(read_detail(&entry(), "Other#0000"), Detail::Foreign);
        assert_eq!(read_detail(&Value::Null, ACCOUNT), Detail::Unread);
        let mut gone = entry();
        gone["gone"] = json!(true);
        assert_eq!(read_detail(&gone, ACCOUNT), Detail::Unread);
    }

    #[test]
    fn an_answer_with_another_shape_is_refused() {
        let good = json!({ "id": "q", "result": ["aa11"], "total": 1 });
        assert_eq!(Found::read(&good), Some(Found { query: "q".into(), ids: vec!["aa11".into()], total: 1 }));
        for bad in [
            json!({}),
            json!({ "error": { "code": 2 } }),
            json!({ "id": "q", "result": ["../x"], "total": 1 }),
            json!({ "id": "q", "result": [] }),
        ] {
            assert_eq!(Found::read(&bad), None, "{bad}");
        }
    }

    #[test]
    fn only_a_full_account_name_is_asked_for() {
        assert!(["Example#0000", "Nome com espaço#12345"].iter().all(|name| is_account(name)));
        assert!(!["", "Example", "#0000", "Example#12", "Example#abcd", "A#B#0000", "Ex\nample#0000"].iter().any(|name| is_account(name)));
        let body = account_search(ACCOUNT, false, (Some(5), None));
        assert_eq!(body["query"]["filters"]["trade_filters"]["filters"], json!({ "account": { "input": ACCOUNT }, "price": { "min": 5 } }));
        assert_eq!(
            account_search(ACCOUNT, true, (None, None))["query"]["filters"]["trade_filters"]["filters"],
            json!({ "account": { "input": ACCOUNT } })
        );
    }

    #[test]
    fn the_app_uses_half_of_the_limit_and_obeys_a_ban() {
        let limits = "5:10:60,15:60:300,30:300:1800";
        assert_eq!(pause(limits, "1:10:0,2:60:0,2:300:0"), Some(0));
        assert_eq!(pause(limits, "3:10:0,3:60:0,3:300:0"), Some(10));
        assert_eq!(pause(limits, "1:10:0,8:60:0,8:300:0"), Some(60));
        assert_eq!(pause(limits, "1:10:0,1:60:300,2:300:0"), Some(300));
        assert!([("", ""), (limits, "1:10:0"), ("a:b:c", "1:1:1")].iter().all(|(l, s)| pause(l, s).is_none()));
    }
}
