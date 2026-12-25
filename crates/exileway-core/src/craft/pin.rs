//! A rota de craft que a pessoa fixou e em que passo o item dela está.

use super::{Action, Cost, Measured, Mod, Route, Step, EXPENDABLE, MATTERS};
use crate::item_tags::{kind, Piece, Tagged};
use crate::root::{read_json, write_atomic};
use crate::{prices, Error, Result, Root};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::sync::{Mutex, PoisonError};

const FILE: &str = "pinned-route.json";

/// Moeda em que a pessoa escreveu o preço.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Unit {
    /// Divine Orb.
    Divine,
    /// Exalted Orb.
    Exalted,
}

/// O que a pessoa informou para comparar a rota com comprar.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Budget {
    /// Quantas tentativas ela quer pagar.
    pub attempts: u32,
    /// Preço do item pronto e a moeda dele.
    pub price: Option<(f64, Unit)>,
}

/// A rota fixada e o item dela.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Pinned {
    item: Tagged,
    route: Route,
    /// Mods do item quando a rota foi fixada.
    mods: Vec<String>,
    /// Os que não podem sair.
    good: Vec<String>,
    free_sockets: u64,
    budget: Budget,
    /// Itens parecidos que a pessoa disse que são outros.
    #[serde(default)]
    refused: Vec<Tagged>,
}

/// Uma mudança pedida pelo cartão.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Change {
    /// Fixa uma das rotas do item, no lugar da que havia.
    Pin {
        /// Posição em `routes`.
        route: usize,
        /// O que já foi informado no cartão.
        budget: Budget,
    },
    /// A pessoa confirmou que é o item da rota.
    Same,
    /// A pessoa disse que é outro item.
    Other,
    /// Tentativas e preço do item pronto.
    Budget(Budget),
    /// Põe de volta o que o Desfazer guardou; nada solta a rota.
    Restore(Option<Box<Pinned>>),
}

/// Se o item medido é o da rota.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Match {
    Same,
    Maybe,
    Other,
}

/// Por que a rota não serve mais.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
enum Left {
    Corrupted,
    /// Um mod bom saiu.
    Lost,
    /// A próxima moeda não entra neste item.
    Blocked,
    /// As vagas acabaram e nada do que entrou ajuda.
    Missed,
}

/// Onde o item está na rota.
#[derive(Debug, Serialize)]
struct Progress {
    /// A rota com o preço de agora e só o que falta pagar.
    route: Route,
    done: Vec<bool>,
    /// O próximo passo; nada quando a rota terminou.
    at: Option<usize>,
    left: Option<Left>,
    lost: Vec<String>,
}

/// Resposta para o cartão.
#[derive(Debug, Serialize)]
pub struct View {
    pinned: Option<Pinned>,
    #[serde(rename = "match")]
    matches: Option<Match>,
    progress: Option<Progress>,
}

impl Pinned {
    fn new(item: Tagged, now: &Measured, route: Route, budget: Budget) -> Self {
        let lines = |mods: &mut dyn Iterator<Item = &Mod>| mods.map(|m| m.line.clone()).collect();
        Pinned {
            item,
            route,
            mods: lines(&mut now.mods.iter()),
            // O que o motor não mediu entra no aviso, mas não basta para dizer que o item saiu da rota.
            good: lines(&mut now.mods.iter().filter(|m| m.keeps.is_some() && m.holds() > EXPENDABLE)),
            free_sockets: now.free_sockets,
            budget,
            refused: Vec::new(),
        }
    }

    fn matches(&self, item: &Tagged) -> Match {
        match item.is_same(&self.item) {
            Some(true) => Match::Same,
            None if self.refused.iter().all(|other| item.is_same(other) != Some(true)) => Match::Maybe,
            _ => Match::Other,
        }
    }

    fn progress(&self, now: &Measured) -> Progress {
        let has = |line: &str| now.mods.iter().any(|m| kind(&m.line) == kind(line));
        // Um mod da essência pode ter duas linhas, e o item copiado as separa.
        let came = |step: &Step| step.aims.iter().any(|a| a.line.lines().all(has));
        let is_new = |m: &Mod| self.mods.iter().all(|old| kind(old) != kind(&m.line));
        let helped = now.mods.iter().any(|m| is_new(m) && m.keeps.is_some() && m.holds() > MATTERS);
        let is_rare = now.rarity == "RARE";
        let mut route = self.route.clone();
        let is_done = |step: &Step| match step.action {
            Action::Rune => now.free_sockets < self.free_sockets,
            Action::Transmute => now.rarity != "NORMAL",
            Action::Augment => is_rare || now.filled() >= 2,
            Action::Regal | Action::Essence => is_rare,
            Action::Exalt => is_rare && now.room(step.side) == 0,
            Action::Swap => came(step),
            Action::Chaos => helped,
        };
        let done: Vec<bool> = route.steps.iter().map(is_done).collect();
        let at = done.iter().position(|done| !done);
        let lost: Vec<String> = self.good.iter().filter(|line| !has(line)).cloned().collect();
        // A essência não entra quando o item já tem o mod dela, e quem virou raro sem o mod usou outra moeda.
        let blocked = route.steps.iter().any(|s| s.action == Action::Essence && came(s) != is_rare);
        let adds = route.steps.iter().any(|s| !s.certain && s.action != Action::Chaos);
        let left = match () {
            () if now.corrupted && at.is_some() => Some(Left::Corrupted),
            () if !lost.is_empty() => Some(Left::Lost),
            () if blocked => Some(Left::Blocked),
            () if at.is_none() && adds && !helped => Some(Left::Missed),
            () => None,
        };
        for step in route.steps.iter_mut().filter(|s| s.action == Action::Exalt && is_rare) {
            step.times = now.room(step.side);
        }
        Progress { route, done, at, left, lost }
    }
}

impl Progress {
    /// Troca os preços do dia em que a rota foi fixada pelos de agora e conta só os passos que faltam.
    fn priced(mut self, prices: Option<&prices::Prices>) -> Self {
        let price = |name: &str| prices.and_then(|p| p.divine.get(name).copied());
        for step in &mut self.route.steps {
            let omen = step.omen.as_deref().map_or(Some(0.0), price);
            step.price = price(&step.currency).zip(omen).map(|(a, b)| a + b);
        }
        let missing: Vec<_> = self.route.steps.iter().zip(&self.done).filter(|(_, done)| !**done).map(|(s, _)| s.clone()).collect();
        self.route.cost = Cost::of(&missing);
        self.route.lucky = missing.iter().any(|s| !s.certain);
        self
    }
}

pub(super) fn invalid(name: &'static str, reason: &str) -> Error {
    Error::InvalidArgument { name, reason: reason.into() }
}

/// Onde o item copiado está na rota fixada, depois da mudança quando há uma. `advice` é a resposta de `craft_route` para ele.
///
/// # Errors
///
/// Falha quando o texto não é um item ou o arquivo não pode ser lido ou gravado; um arquivo ilegível fica como está.
pub fn open(root: &Root, text: &str, advice: &Value, change: Option<Change>) -> Result<View> {
    // Um aperto e um clique ao mesmo tempo não podem apagar um ao outro.
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    let file = root.as_path().join(FILE);
    let mut pinned: Option<Pinned> = if file.exists() { read_json(&file)? } else { None };
    let now = Measured::deserialize(advice).map_err(|e| invalid("item", &e.to_string()))?;
    let base = advice["base"].as_str().unwrap_or_default().to_string();
    let item = Tagged::read(&Piece { text: text.into(), base }).ok_or_else(|| invalid("text", "not a copied item"))?;

    let mut changed = change.is_some();
    match (change, &mut pinned) {
        (Some(Change::Pin { route, budget }), _) => {
            let route = Route::deserialize(&advice["routes"][route]).map_err(|e| invalid("route", &e.to_string()))?;
            pinned = Some(Pinned::new(item.clone(), &now, route, budget));
        }
        (Some(Change::Restore(old)), _) => pinned = old.map(|old| *old),
        (Some(Change::Same), Some(pinned)) => pinned.item = item.clone(),
        (Some(Change::Other), Some(pinned)) => pinned.refused.push(item.clone()),
        (Some(Change::Budget(budget)), Some(pinned)) => pinned.budget = budget,
        _ => changed = false,
    }
    let matches = pinned.as_ref().map(|p| p.matches(&item));
    if let Some(pinned) = pinned.as_mut().filter(|p| matches == Some(Match::Same) && p.item != item) {
        // O próximo aperto compara com esta versão do item.
        pinned.item = item;
        changed = true;
    }
    if changed {
        write_atomic(&file, json!(pinned).to_string().as_bytes())?;
    }
    let same = pinned.as_ref().filter(|_| matches == Some(Match::Same));
    let progress = same.map(|p| {
        // `craft_route` acabou de ler os preços desta liga, então aqui eles vêm do arquivo.
        let prices = advice["prices"]["league"].as_str().and_then(|league| prices::load(root, league));
        p.progress(&now).priced(prices.as_ref())
    });
    Ok(View { pinned, matches, progress })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::craft::advise;
    use std::fs;

    const BASE: &str = "Wrapped Sandals";

    fn root(name: &str) -> Root {
        let dir = std::env::temp_dir().join(format!("exileway-pin-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        Root::new(dir)
    }

    /// Um item copiado e a medição dele: cada mod é a linha, o lado e quanto ele segura.
    fn item(rarity: &str, name: &str, mods: &[(&str, &str, f64)]) -> (String, Value) {
        let lines: String = mods.iter().map(|(line, ..)| format!("{line}\n")).collect();
        let text = format!("Rarity: {rarity}\n{name}\n{BASE}\n--------\nItem Level: 80\n--------\n{lines}");
        let of = |side: &str| mods.iter().filter(|(_, affix, _)| *affix == side).count();
        let addition = |line: &str, affix: &str| json!({ "line": line, "affix": affix, "gain": { "dps": 8.0, "ehp": 0 } });
        let measured = json!({
            "rarity": rarity.to_uppercase(), "level": 80, "base": BASE, "corrupted": false, "now": { "dps": 0, "ehp": 0 }, "limit": 3,
            "mods": mods.iter().map(|(line, affix, dps)| json!({ "line": line, "affix": affix, "keeps": { "dps": dps, "ehp": 0 } })).collect::<Vec<_>>(),
            "count": { "Prefix": of("Prefix"), "Suffix": of("Suffix") }, "free_sockets": 0, "essences": [], "runes": [],
            "additions": [addition("8% increased Speed", "Suffix"), addition("20 to Damage", "Prefix")],
        });
        (text, advise(&measured, None))
    }

    fn see(root: &Root, (text, advice): &(String, Value), change: Option<Value>) -> Value {
        let change = change.map(|c| serde_json::from_value(c).unwrap());
        json!(open(root, text, advice, change).unwrap())
    }

    fn pin() -> Option<Value> {
        Some(json!({ "pin": { "route": 0, "budget": { "attempts": 5, "price": [2.5, "divine"] } } }))
    }

    #[test]
    fn a_magic_item_is_followed_after_the_person_confirms_it() {
        let root = root("magic");
        let essence =
            json!([{ "name": "Essence of Haste", "line": "8% increased Speed\nLight", "affix": "Suffix", "gain": { "dps": 7, "ehp": 0 } }]);
        let mut rolled = item("Magic", "Test", &[("8% increased Speed", "Suffix", 5.0), ("Light", "Suffix", 5.0)]).1;
        rolled["essences"] = essence;
        rolled["additions"] = json!([]);
        let now = Measured::deserialize(&rolled).unwrap();
        let route = Route::deserialize(&advise(&rolled, None)["routes"][0]).unwrap();
        let tagged = Tagged::read(&Piece { text: item("Magic", "Test", &[]).0, base: BASE.into() }).unwrap();
        let pinned = Pinned::new(tagged, &now, route, Budget { attempts: 1, price: None });
        assert_eq!(pinned.progress(&now).left, Some(Left::Blocked), "o item já tem o mod da essência");

        let life = ("+15 to maximum Life", "Prefix", 5.0);
        assert_eq!(see(&root, &item("Magic", "Hale Wrapped Sandals", &[life]), None)["pinned"], Value::Null);
        let view = see(&root, &item("Magic", "Hale Wrapped Sandals", &[life]), pin());
        assert_eq!(
            (&view["match"], &view["progress"]["at"], &view["pinned"]["budget"]["attempts"]),
            (&json!("same"), &json!(0), &json!(5))
        );

        let next = item("Magic", "Hale Wrapped Sandals of Skill", &[life, ("8% increased Speed", "Suffix", 8.0)]);
        assert_eq!(see(&root, &next, None)["match"], "maybe");
        let view = see(&root, &next, Some(json!("same")));
        assert_eq!(
            (&view["match"], &view["progress"]["at"], &view["progress"]["done"]),
            (&json!("same"), &json!(1), &json!([true, false, false]))
        );

        // Outro parecido, recusado, não é perguntado de novo.
        let other =
            item("Magic", "Hale Wrapped Sandals of Ice", &[life, ("8% increased Speed", "Suffix", 8.0), ("+9 to Cold", "Suffix", 0.0)]);
        assert_eq!(see(&root, &other, None)["match"], "maybe");
        assert_eq!(see(&root, &other, Some(json!("other")))["match"], "other");
        assert_eq!(see(&root, &other, None)["match"], "other");
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_rare_item_is_known_by_its_name() {
        let root = root("rare");
        let mods = [("+15 to maximum Life", "Prefix", 5.0), ("30% increased Rarity", "Prefix", 5.0), ("+9 to Mana", "Prefix", 5.0)];
        see(&root, &item("Rare", "Test Track", &mods), pin());
        assert_eq!(see(&root, &item("Rare", "Other Track", &mods), None)["match"], "other");
        let hit = [&mods[..], &[("8% increased Speed", "Suffix", 8.0)]].concat();
        let view = see(&root, &item("Rare", "Test Track", &hit), None);
        assert_eq!(
            (&view["match"], &view["progress"]["at"], &view["progress"]["route"]["steps"][0]["times"]),
            (&json!("same"), &json!(0), &json!(2))
        );
        let full = [&hit[..], &[("+1 to Rage", "Suffix", 0.0), ("+2 to Light", "Suffix", 0.0)]].concat();
        let view = see(&root, &item("Rare", "Test Track", &full), None);
        assert_eq!((&view["progress"]["at"], &view["progress"]["left"]), (&Value::Null, &Value::Null));
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn an_item_that_left_the_route_says_why() {
        let root = root("left");
        let good = [("+15 to maximum Life", "Prefix", 5.0), ("30% increased Rarity", "Prefix", 5.0), ("+9 to Mana", "Prefix", 5.0)];
        let see_left = |mods: &[(&str, &str, f64)], corrupted: bool| {
            let mut now = item("Rare", "Test Track", mods);
            now.1["corrupted"] = json!(corrupted);
            see(&root, &now, None)["progress"].clone()
        };
        see(&root, &item("Rare", "Test Track", &good), pin());
        assert_eq!(see_left(&good, true)["left"], "corrupted");
        let junk = [&good[..], &[("+1 to Rage", "Suffix", 0.0), ("+2 to Light", "Suffix", 0.0), ("+3 to Thorns", "Suffix", 0.0)]].concat();
        assert_eq!(see_left(&junk, false)["left"], "missed");

        // Cheio, com um mod sem valor: a Chaos Orb pode levar um bom.
        let mut full = junk.clone();
        full[3] = ("8% increased Attack", "Suffix", 6.0);
        see(&root, &item("Rare", "Test Track", &full), pin());
        let mut again = full.clone();
        again[4] = ("+7 to Ice", "Suffix", 0.0);
        assert_eq!((&see_left(&again, false)["at"], &see_left(&again, false)["left"]), (&json!(0), &Value::Null), "outra tentativa");
        again[4] = ("8% increased Speed", "Suffix", 8.0);
        assert_eq!((&see_left(&again, false)["at"], &see_left(&again, false)["left"]), (&Value::Null, &Value::Null), "acertou");
        full[3] = ("+7 to Ice", "Suffix", 0.0);
        let lost = see_left(&full, false);
        assert_eq!((&lost["left"], &lost["lost"]), (&json!("lost"), &json!(["8% increased Attack"])));
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn releasing_can_be_undone_and_a_damaged_file_stays() {
        let root = root("file");
        let track = item("Rare", "Test Track", &[("+15 to maximum Life", "Prefix", 5.0)]);
        let old = see(&root, &track, pin())["pinned"].clone();
        assert_eq!(see(&root, &track, Some(json!({ "restore": null })))["pinned"], Value::Null);
        assert_eq!(see(&root, &track, Some(json!({ "restore": old })))["pinned"], old);
        let price = json!({ "budget": { "attempts": 9, "price": [30.0, "exalted"] } });
        assert_eq!(see(&root, &track, Some(price))["pinned"]["budget"], json!({ "attempts": 9, "price": [30.0, "exalted"] }));

        let file = root.as_path().join(FILE);
        fs::write(&file, "{ half").unwrap();
        let change = serde_json::from_value(pin().unwrap()).unwrap();
        assert_eq!(open(&root, &track.0, &track.1, Some(change)).unwrap_err().code(), "file_invalid");
        assert_eq!(fs::read_to_string(&file).unwrap(), "{ half");
        fs::remove_dir_all(root.as_path()).unwrap();
    }
}
