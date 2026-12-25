//! Os estados de cada item durante o craft: o que cada passo mudou, a moeda que explica a mudança e o custo.

use super::pin::invalid;
use crate::item_tags::{kind, Piece, Tagged};
use crate::prices::{self, Prices};
use crate::root::{read_json, write_atomic};
use crate::{Result, Root};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::sync::{Mutex, PoisonError};
use std::time::{SystemTime, UNIX_EPOCH};

const FILE: &str = "craft-history.json";
/// Itens lidos uma vez só que ficam guardados à espera da segunda leitura.
const LOOSE: usize = 50;
/// Itens parecidos que o cartão mostra ao perguntar qual é.
const ASKED: usize = 3;
const MOST_USES: u32 = 999;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct Essence {
    name: String,
    swaps: bool,
}

/// Um mod explícito, como o motor o reconheceu.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
struct Held {
    line: String,
    origin: Option<String>,
    name: Option<String>,
    tier: Option<u64>,
    /// As essências que dão este mod.
    essences: Vec<Essence>,
}

/// O item numa leitura.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct State {
    item: Tagged,
    /// O texto copiado, que o motor mede de novo ao lado da leitura seguinte.
    text: String,
    mods: Vec<Held>,
    runes: Vec<String>,
    sockets: u64,
}

impl State {
    fn read(text: &str, advice: &Value) -> Result<Self> {
        #[derive(Deserialize)]
        struct Measured {
            base: String,
            mods: Vec<Held>,
            #[serde(default)]
            socketed: Vec<String>,
            #[serde(default)]
            sockets: u64,
        }
        let Measured { base, mods, socketed, sockets } = Measured::deserialize(advice).map_err(|e| invalid("item", &e.to_string()))?;
        let item = Tagged::read(&Piece { text: text.into(), base }).ok_or_else(|| invalid("text", "not a copied item"))?;
        Ok(State { item, text: text.into(), mods, runes: socketed, sockets })
    }

    /// Implícito, runa e estado: o que o item mostra além dos mods explícitos.
    fn others(&self) -> Vec<String> {
        let mut lines = self.item.lines().to_vec();
        for held in &self.mods {
            if let Some(at) = lines.iter().position(|line| kind(line) == kind(&held.line)) {
                lines.remove(at);
            }
        }
        lines
    }
}

/// O que há de diferente entre duas listas de linhas.
struct Delta<'a, T> {
    gone: Vec<&'a T>,
    came: Vec<&'a T>,
    /// Mesma linha com outro número.
    changed: Vec<(&'a T, &'a T)>,
    same: Vec<(&'a T, &'a T)>,
}

impl<'a, T> Delta<'a, T> {
    fn of(before: &'a [T], after: &'a [T], line: impl Fn(&T) -> &str) -> Self {
        let (mut gone, mut came): (Vec<&T>, Vec<&T>) = (before.iter().collect(), Vec::new());
        let (mut changed, mut same) = (Vec::new(), Vec::new());
        // As linhas idênticas primeiro: um item pode ter duas do mesmo tipo.
        for new in after {
            match gone.iter().position(|old| line(old) == line(new)) {
                Some(at) => same.push((gone.remove(at), new)),
                None => came.push(new),
            }
        }
        came.retain(|new| {
            let at = gone.iter().position(|old| kind(line(old)) == kind(line(new)));
            changed.extend(at.map(|at| (gone.remove(at), *new)));
            at.is_none()
        });
        Delta { gone, came, changed, same }
    }

    fn is_empty(&self) -> bool {
        self.gone.is_empty() && self.came.is_empty() && self.changed.is_empty()
    }
}

/// O que um passo mudou, para a tela.
#[derive(Debug, Serialize)]
struct Diff {
    gone: Vec<String>,
    came: Vec<String>,
    changed: Vec<[String; 2]>,
    /// Os mods que uma Fracturing Orb prendeu.
    fractured: Vec<String>,
    /// Raridade antes e depois, quando mudou.
    rarity: Option<[String; 2]>,
    /// Soquetes antes e depois, quando mudaram.
    sockets: Option<[u64; 2]>,
}

impl Diff {
    fn of(before: &State, after: &State) -> Self {
        let mods = Delta::of(&before.mods, &after.mods, |m| &m.line);
        let (old, new) = (before.others(), after.others());
        let others = Delta::of(&old, &new, |l| l);
        let all = |mods: &[&Held], others: &[&String]| mods.iter().map(|m| &m.line).chain(others.iter().copied()).cloned().collect();
        let pairs = mods.changed.iter().map(|(a, b)| [a.line.clone(), b.line.clone()]);
        let (was, is) = (before.item.rarity(), after.item.rarity());
        Diff {
            gone: all(&mods.gone, &others.gone),
            came: all(&mods.came, &others.came),
            changed: pairs.chain(others.changed.iter().map(|(a, b)| [a.to_string(), b.to_string()])).collect(),
            fractured: fractured(&mods),
            rarity: (was != is).then(|| [was.into(), is.into()]),
            sockets: (before.sockets != after.sockets).then_some([before.sockets, after.sockets]),
        }
    }

    fn is_empty(&self) -> bool {
        let lines = [&self.gone, &self.came, &self.fractured];
        lines.iter().all(|l| l.is_empty()) && self.changed.is_empty() && self.rarity.is_none() && self.sockets.is_none()
    }
}

fn fractured(mods: &Delta<'_, Held>) -> Vec<String> {
    let is_fixed = |m: &Held| m.origin.as_deref() == Some("fractured");
    mods.same.iter().filter(|(old, new)| !is_fixed(old) && is_fixed(new)).map(|(_, new)| new.line.clone()).collect()
}

/// Quantos mods são estas linhas: um mod de duas linhas repete o nome.
fn count<'a>(mods: impl Iterator<Item = &'a Held>) -> usize {
    mods.map(|m| m.name.as_ref().unwrap_or(&m.line)).collect::<BTreeSet<_>>().len()
}

/// As moedas que, usadas uma vez e sozinhas, levam de um estado ao outro. Vazia quando nenhuma explica tudo.
fn explain(before: &State, after: &State) -> Vec<String> {
    let mods = Delta::of(&before.mods, &after.mods, |m| &m.line);
    let runes = Delta::of(&before.runes, &after.runes, |r| r);
    let (old, new) = (before.others(), after.others());
    let others = Delta::of(&old, &new, |l| l);
    let (was, is) = (before.item.rarity(), after.item.rarity());
    let one = |name: &str| vec![name.to_string()];
    let graded = |name: &str| ["", "Greater ", "Perfect "].map(|grade| format!("{grade}{name}")).to_vec();
    let essences = |mods: &[&Held], swaps: bool| {
        let names = mods.iter().flat_map(|m| &m.essences).filter(|e| e.swaps == swaps).map(|e| e.name.clone());
        names.collect::<BTreeSet<_>>()
    };
    let (gone, came) = (count(mods.gone.iter().copied()), count(mods.came.iter().copied()));
    let changed = count(mods.changed.iter().map(|(_, new)| *new));

    if others.came.iter().any(|line| *line == "Corrupted") {
        return if was == is && gone == came && runes.is_empty() { one("Vaal Orb") } else { Vec::new() };
    }
    if !runes.is_empty() || before.sockets != after.sockets {
        let placed: Vec<_> = runes.came.iter().copied().chain(runes.changed.iter().map(|(_, new)| *new)).collect();
        return match placed[..] {
            _ if !mods.is_empty() || was != is => Vec::new(),
            [rune] if before.sockets == after.sockets => one(rune),
            [] if runes.is_empty() && others.is_empty() && after.sockets == before.sockets + 1 => one("Artificer's Orb"),
            _ => Vec::new(),
        };
    }
    let fixed = fractured(&mods).len();
    if fixed > 0 {
        return if fixed == 1 && mods.is_empty() { one("Fracturing Orb") } else { Vec::new() };
    }
    // Um mod profanado vem de um osso, que o item não diz qual foi.
    let desecrated = mods.came.iter().chain(mods.changed.iter().map(|(_, new)| new)).any(|m| m.origin.as_deref() == Some("desecrated"));
    if desecrated || !others.gone.is_empty() || !others.came.is_empty() {
        return Vec::new();
    }
    match (was, is, gone, came, changed) {
        ("normal", "magic", 0, 1, 0) => graded("Orb of Transmutation"),
        ("normal", "rare", 0, 4, 0) => one("Orb of Alchemy"),
        ("magic", "magic", 0, 1, 0) => graded("Orb of Augmentation"),
        ("magic", "rare", 0, 1, 0) => graded("Regal Orb").into_iter().chain(essences(&mods.came, false)).collect(),
        ("rare", "rare", 0, 1, 0) => graded("Exalted Orb"),
        ("magic", "magic", 1, 0, 0) | ("rare", "rare", 1, 0, 0) => one("Orb of Annulment"),
        ("rare", "rare", 1, 1, 0) => graded("Chaos Orb").into_iter().chain(essences(&mods.came, true)).collect(),
        (_, _, 0, 0, _) if was == is => {
            let same_tier = mods.changed.iter().all(|(a, b)| a.tier == b.tier || a.tier.is_none() || b.tier.is_none());
            let mut names = if same_tier { one("Divine Orb") } else { Vec::new() };
            // Um mod só pode ter saído e voltado com outro número.
            if is == "rare" && changed == 1 && others.is_empty() {
                let new: Vec<_> = mods.changed.iter().map(|(_, new)| *new).collect();
                names.extend(graded("Chaos Orb").into_iter().chain(essences(&new, true)));
            }
            names
        }
        _ => Vec::new(),
    }
}

/// Uma moeda e quanto ela custava.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Coin {
    name: String,
    count: u32,
    /// Preço de cada uma em divine; nada quando não havia preço.
    divine: Option<f64>,
    /// Hora do preço, em segundos desde 1970.
    priced: Option<u64>,
}

impl Coin {
    fn new(name: String, prices: Option<&Prices>) -> Self {
        let found = prices.and_then(|p| Some((*p.divine.get(&name)?, p.at)));
        let (divine, priced) = found.unzip();
        Coin { name, count: 1, divine, priced }
    }
}

/// A diferença que o motor mediu entre as duas versões do item, no personagem de agora.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Effect {
    /// Em porcentagem do DPS de hoje.
    dps: f64,
    /// Em porcentagem da vida efetiva de hoje.
    ehp: f64,
    /// Nível exigido antes e depois.
    level: [u64; 2],
}

impl Effect {
    /// Lê a resposta de `rate_items` para as duas versões, a antiga primeiro.
    fn read(rated: &Value) -> Option<Self> {
        let at = |index: usize| rated["items"].as_array()?.iter().find(|i| i["index"] == index && i["error"].is_null());
        let (old, new) = (at(0)?, at(1)?);
        let part =
            |key: &str| Some((new["delta"][key].as_f64()? - old["delta"][key].as_f64()?) / new["now"][key].as_f64()?.max(1.0) * 100.0);
        Some(Effect { dps: part("CombinedDPS")?, ehp: part("TotalEHP")?, level: [old["level"].as_u64()?, new["level"].as_u64()?] })
    }
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct Step {
    /// Hora da leitura, em milissegundos desde 1970.
    at: u64,
    after: State,
    effect: Option<Effect>,
    /// O que explica a mudança sozinho, com o preço da hora.
    options: Vec<Coin>,
    /// O que foi gasto; vazia enquanto não se sabe.
    used: Vec<Coin>,
    /// Se a moeda veio da mudança, e não da pessoa.
    guessed: bool,
}

/// Um item e os passos dele.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Track {
    /// Hora da primeira leitura, em milissegundos desde 1970.
    id: u64,
    league: Option<String>,
    start: State,
    steps: Vec<Step>,
}

impl Track {
    fn last(&self) -> &State {
        self.steps.last().map_or(&self.start, |s| &s.after)
    }

    fn at(&self) -> u64 {
        self.steps.last().map_or(self.id, |s| s.at)
    }

    fn read(&mut self, at: u64, now: State, prices: Option<&Prices>, measure: impl FnOnce([&str; 2]) -> Option<Value>) {
        if Diff::of(self.last(), &now).is_empty() {
            // Qualidade nova, por exemplo: não é um passo, mas a próxima medição parte daqui.
            *self.steps.last_mut().map_or(&mut self.start, |s| &mut s.after) = now;
            return;
        }
        let options: Vec<Coin> = explain(self.last(), &now).into_iter().map(|name| Coin::new(name, prices)).collect();
        let effect = measure([&self.last().text, &now.text]).as_ref().and_then(Effect::read);
        let guessed = options.len() == 1;
        self.steps.push(Step { at, after: now, effect, used: if guessed { options.clone() } else { Vec::new() }, options, guessed });
    }
}

/// Uma mudança pedida pelo cartão ou pela tela.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Change {
    /// O item lido é este.
    Link(u64),
    /// O item lido não é nenhum dos parecidos.
    New,
    /// As moedas que a pessoa usou num passo.
    Use {
        /// O item.
        id: u64,
        /// Hora do passo.
        at: u64,
        /// Nome em inglês e quantas.
        coins: Vec<(String, u32)>,
    },
    /// Daqui em diante é outro item, que passa a ter como identificador a hora do passo.
    Split {
        /// O item.
        id: u64,
        /// Hora do primeiro passo do outro.
        at: u64,
    },
    /// Apaga um item.
    Drop(u64),
    /// Põe de volta o que o Desfazer guardou, sem perder o que foi lido depois.
    Restore {
        /// O item como era.
        track: Box<Track>,
        /// O outro item, quando os dois tinham sido separados.
        from: Option<u64>,
    },
}

/// Um item parecido com o que foi lido.
#[derive(Debug, Serialize)]
struct Candidate {
    id: u64,
    at: u64,
    item: Tagged,
}

#[derive(Debug, Serialize)]
struct Shown {
    #[serde(flatten)]
    track: Track,
    /// O que cada passo mudou, na mesma ordem.
    diffs: Vec<Diff>,
}

impl Shown {
    fn new(track: Track) -> Self {
        let before = std::iter::once(&track.start).chain(track.steps.iter().map(|s| &s.after));
        let diffs = before.zip(&track.steps).map(|(before, step)| Diff::of(before, &step.after)).collect();
        Shown { track, diffs }
    }
}

/// Resposta para o cartão e para a tela.
#[derive(Debug, Default, Serialize)]
pub struct View {
    /// Quando só a pessoa pode dizer qual é o item lido.
    ask: Vec<Candidate>,
    /// O item lido.
    track: Option<Shown>,
    /// Sem leitura, todos os que têm algum passo, do mais novo para o mais antigo.
    items: Vec<Shown>,
}

/// Do que foi lido há mais tempo para o mais novo.
#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct Kept {
    items: Vec<Track>,
}

/// Onde está o item lido.
enum Found {
    At(usize),
    Ask(Vec<Candidate>),
}

impl Kept {
    fn position(&self, id: u64) -> Option<usize> {
        self.items.iter().position(|t| t.id == id)
    }

    fn find(&self, item: &Tagged) -> Found {
        if let Some(at) = self.items.iter().rposition(|t| t.last().item == *item) {
            return Found::At(at);
        }
        let newest = || self.items.iter().enumerate().rev();
        let like = |sure| newest().filter(move |(_, t)| item.is_same(&t.last().item) == sure);
        // Dois itens separados pela pessoa têm o mesmo nome, e aí só ela sabe qual é.
        if let (Some((at, _)), 1) = (like(Some(true)).next(), like(Some(true)).count()) {
            return Found::At(at);
        }
        let all = like(Some(true)).chain(like(None)).take(ASKED);
        Found::Ask(all.map(|(_, t)| Candidate { id: t.id, at: t.at(), item: t.last().item.clone() }).collect())
    }

    /// Guarda um item novo e devolve onde ele ficou.
    fn start(&mut self, id: u64, league: Option<String>, start: State) -> usize {
        self.items.push(Track { id, league, start, steps: Vec::new() });
        let extra = self.items.iter().filter(|t| t.steps.is_empty()).count().saturating_sub(LOOSE);
        let mut left = extra;
        self.items.retain(|t| {
            !t.steps.is_empty() || left == 0 || {
                left -= 1;
                false
            }
        });
        self.items.len() - 1
    }

    fn apply(&mut self, root: &Root, change: Change) {
        match change {
            Change::Use { id, at, coins } => {
                let Some(track) = self.items.iter_mut().find(|t| t.id == id) else { return };
                let Some(step) = track.steps.iter_mut().find(|s| s.at == at) else { return };
                let known = |name: &str| step.options.iter().chain(&step.used).find(|c| c.name == name).cloned();
                // Só uma moeda que não estava no passo precisa do preço de agora, e a data dele vai junto.
                let prices = track.league.as_deref().filter(|_| coins.iter().any(|(name, _)| known(name).is_none()));
                let prices = prices.and_then(|league| prices::load(root, league));
                let coin = |(name, count): (String, u32)| {
                    let coin = known(&name).unwrap_or_else(|| Coin::new(name, prices.as_ref()));
                    Coin { count: count.clamp(1, MOST_USES), ..coin }
                };
                let used = coins.into_iter().map(coin).collect();
                (step.used, step.guessed) = (used, false);
            }
            Change::Split { id, at } => {
                let Some(track) = self.items.iter_mut().find(|t| t.id == id) else { return };
                let Some(first) = track.steps.iter().position(|s| s.at == at) else { return };
                let mut steps = track.steps.split_off(first);
                let start = steps.remove(0).after;
                let league = track.league.clone();
                self.items.push(Track { id: at, league, start, steps });
            }
            Change::Drop(id) => self.items.retain(|t| t.id != id),
            Change::Restore { mut track, from } => {
                let is_part = |t: &Track| t.id == track.id || Some(t.id) == from;
                let (parts, rest): (Vec<_>, Vec<_>) = std::mem::take(&mut self.items).into_iter().partition(is_part);
                self.items = rest;
                for step in parts.into_iter().flat_map(|t| t.steps) {
                    if track.steps.iter().all(|s| s.at != step.at) {
                        track.steps.push(step);
                    }
                }
                track.steps.sort_by_key(|s| s.at);
                self.items.push(*track);
            }
            // Os dois pedem uma leitura, e `open` os resolve.
            Change::Link(_) | Change::New => {}
        }
    }
}

/// A sequência do item lido ou, sem leitura, todas; depois da mudança quando há uma. `read` traz o texto copiado e a resposta
/// de `craft_route` para ele. `measure` mede dois textos no espaço dado, como `rate_items`.
///
/// # Errors
///
/// Falha quando o texto não é um item ou o arquivo não pode ser lido ou gravado; um arquivo ilegível fica como está.
pub fn open(
    root: &Root,
    read: Option<(&str, &Value)>,
    change: Option<Change>,
    measure: impl FnOnce([&str; 2], &str) -> Option<Value>,
) -> Result<View> {
    // Um aperto e um clique ao mesmo tempo não podem apagar um ao outro.
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    let file = root.as_path().join(FILE);
    let mut kept: Kept = if file.exists() { read_json(&file)? } else { Kept::default() };
    let read = read.map(|(text, advice)| Ok::<_, crate::Error>((State::read(text, advice)?, advice))).transpose()?;

    let clock = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |t| t.as_millis() as u64);
    // A hora identifica o item e o passo, então não pode repetir.
    let at = kept.items.iter().map(|t| t.at() + 1).fold(clock, u64::max);
    let mut changed = change.is_some();
    let (linked, is_new) = match change {
        Some(Change::Link(id)) => (kept.position(id), false),
        Some(Change::New) => (None, true),
        Some(change) => {
            kept.apply(root, change);
            (None, false)
        }
        None => (None, false),
    };

    let mut view = View::default();
    if let Some((now, advice)) = read {
        let league = advice["prices"]["league"].as_str();
        let found = match linked {
            Some(at) => Found::At(at),
            None if is_new => Found::Ask(Vec::new()),
            None => kept.find(&now.item),
        };
        let found = match found {
            Found::Ask(like) if !like.is_empty() => {
                view.ask = like;
                None
            }
            Found::Ask(_) => {
                changed = true;
                Some(kept.start(at, league.map(Into::into), now))
            }
            Found::At(place) => {
                let mut track = kept.items.remove(place);
                if *track.last() != now {
                    changed = true;
                    track.league = league.map(Into::into).or(track.league);
                    // `craft_route` acabou de ler os preços desta liga, então aqui eles vêm do arquivo.
                    let prices = league.and_then(|league| prices::load(root, league));
                    let slot = advice["slot"].as_str().unwrap_or_default();
                    track.read(at, now, prices.as_ref(), |texts| measure(texts, slot));
                }
                kept.items.push(track);
                Some(kept.items.len() - 1)
            }
        };
        view.track = found.map(|place| Shown::new(kept.items[place].clone()));
    }
    if changed {
        // shortcut: o arquivo é regravado inteiro e só perde os itens de uma leitura; separar por item se passar de alguns MB.
        write_atomic(&file, json!(kept).to_string().as_bytes())?;
    }
    if view.track.is_none() && view.ask.is_empty() {
        view.items = kept.items.into_iter().rev().filter(|t| !t.steps.is_empty()).map(Shown::new).collect();
    }
    Ok(view)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;
    use std::fs;

    const BASE: &str = "Wrapped Sandals";
    const LIFE: &str = "+15 to maximum Life";
    const SPEED: &str = "30% increased Movement Speed";
    const FIRE: &str = "+20% to Fire Resistance";
    const COLD: &str = "+9% to Cold Resistance";

    fn root(name: &str) -> Root {
        let dir = std::env::temp_dir().join(format!("exileway-sequence-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(dir.join("cache")).unwrap();
        let divine = HashMap::from([("Greater Exalted Orb".to_string(), 0.5), ("Orb of Annulment".to_string(), 0.25)]);
        let at = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs();
        let prices = Prices { league: "Test".into(), at, exalted: 300.0, divine, ..Prices::default() };
        fs::write(dir.join("cache/prices.json"), json!(prices).to_string()).unwrap();
        Root::new(dir)
    }

    /// Um item copiado e a resposta do motor para ele.
    fn item(rarity: &str, name: &str, mods: &[&str]) -> (String, Value) {
        let text = format!("Rarity: {rarity}\n{name}\n{BASE}\n--------\nItem Level: 80\n--------\n{}", mods.join("\n"));
        let mods: Vec<Value> = mods.iter().map(|line| json!({ "line": line, "affix": "Prefix", "keeps": null })).collect();
        (text, json!({ "base": BASE, "slot": "Boots", "mods": mods, "sockets": 1, "socketed": [], "prices": { "league": "Test" } }))
    }

    fn state((text, advice): &(String, Value)) -> State {
        State::read(text, advice).unwrap()
    }

    fn explained(before: &(String, Value), after: &(String, Value)) -> Vec<String> {
        explain(&state(before), &state(after))
    }

    /// O motor de mentira: a versão nova vale 5% a mais de DPS e pede 5 níveis a mais.
    fn rated(_: [&str; 2], slot: &str) -> Option<Value> {
        assert_eq!(slot, "Boots");
        let one = |index: u64, dps: f64, level: u64| json!({ "index": index, "level": level, "delta": { "CombinedDPS": dps, "TotalEHP": 0 }, "now": { "CombinedDPS": 200, "TotalEHP": 100 } });
        Some(json!({ "items": [one(1, 30.0, 65), one(0, 20.0, 60)] }))
    }

    fn see(root: &Root, item: Option<&(String, Value)>, change: Option<Value>) -> Value {
        let change = change.map(|c| serde_json::from_value(c).unwrap());
        json!(open(root, item.map(|(text, advice)| (text.as_str(), advice)), change, rated).unwrap())
    }

    #[test]
    fn a_diff_says_what_left_came_and_changed() {
        let before = item("Rare", "Test Track", &[LIFE, SPEED, "+5 to maximum Life", FIRE]);
        let after = item("Rare", "Test Track", &["+5 to maximum Life", "+90 to maximum Life", SPEED, COLD]);
        let diff = Diff::of(&state(&before), &state(&after));
        assert_eq!((diff.gone, diff.came), (vec![FIRE.to_string()], vec![COLD.to_string()]));
        assert_eq!(diff.changed, [[LIFE.to_string(), "+90 to maximum Life".to_string()]], "a outra linha de vida não mudou");
        assert!(Diff::of(&state(&before), &state(&before)).is_empty());
    }

    #[test]
    fn one_currency_is_deduced_only_when_it_is_the_only_one() {
        let rare = |mods: &[&str]| item("Rare", "Test Track", mods);
        let magic = |mods: &[&str]| item("Magic", "Hale Wrapped Sandals", mods);
        let normal = item("Normal", BASE, &[]);
        assert_eq!(explained(&rare(&[LIFE, SPEED]), &rare(&[LIFE])), ["Orb of Annulment"]);
        assert_eq!(explained(&normal, &rare(&[LIFE, SPEED, FIRE, COLD])), ["Orb of Alchemy"]);
        assert_eq!(explained(&rare(&[LIFE, FIRE]), &rare(&["+16 to maximum Life", "+21% to Fire Resistance"])), ["Divine Orb"]);

        assert_eq!(explained(&normal, &magic(&[LIFE])).len(), 3, "três graus da mesma moeda");
        assert_eq!(explained(&rare(&[LIFE]), &rare(&[LIFE, SPEED])), ["Exalted Orb", "Greater Exalted Orb", "Perfect Exalted Orb"]);
        assert_eq!(explained(&rare(&[LIFE]), &rare(&["+16 to maximum Life"])).len(), 4, "Divine ou Chaos");
        let mut essence = rare(&[SPEED]);
        essence.1["mods"][0]["essences"] =
            json!([{ "name": "Perfect Essence of Haste", "swaps": true }, { "name": "Essence of Haste", "swaps": false }]);
        assert_eq!(explained(&rare(&[LIFE]), &essence).last().unwrap(), "Perfect Essence of Haste");
        assert_eq!(explained(&magic(&[]), &essence).last().unwrap(), "Essence of Haste");
    }

    #[test]
    fn several_currencies_are_never_told_as_one() {
        let rare = |mods: &[&str]| item("Rare", "Test Track", mods);
        let none = Vec::<String>::new();
        assert_eq!(explained(&rare(&[LIFE]), &rare(&[LIFE, SPEED, FIRE])), none);
        assert_eq!(explained(&item("Normal", BASE, &[]), &rare(&[LIFE, SPEED])), none);
        assert_eq!(explained(&rare(&[LIFE, SPEED]), &rare(&["+16 to maximum Life", SPEED, COLD])), none);
        let mut bone = rare(&[LIFE, SPEED]);
        bone.1["mods"][1]["origin"] = json!("desecrated");
        assert_eq!(explained(&rare(&[LIFE]), &bone), none, "um osso, e não uma Exalted Orb");
        // As duas linhas de um mod só contam uma vez.
        let mut hybrid = rare(&[LIFE, SPEED, FIRE]);
        for i in [1, 2] {
            hybrid.1["mods"][i]["name"] = json!("Test's");
        }
        assert_eq!(explained(&rare(&[LIFE]), &hybrid).len(), 3);
    }

    #[test]
    fn runes_sockets_corruption_and_fracture_have_their_own_currency() {
        let plain = item("Rare", "Test Track", &[LIFE, SPEED]);
        let mut rune = plain.clone();
        rune.0.push_str("\n+12% to Fire Resistance (rune)");
        rune.1["socketed"] = json!(["Body Rune"]);
        assert_eq!(explained(&plain, &rune), ["Body Rune"]);
        let mut socket = plain.clone();
        socket.1["sockets"] = json!(2);
        assert_eq!(explained(&plain, &socket), ["Artificer's Orb"]);
        let mut fixed = plain.clone();
        fixed.1["mods"][0]["origin"] = json!("fractured");
        assert_eq!(explained(&plain, &fixed), ["Fracturing Orb"]);
        let mut corrupted = item("Rare", "Test Track", &[LIFE, COLD]);
        corrupted.0.push_str("\n--------\nCorrupted");
        assert_eq!(explained(&plain, &corrupted), ["Vaal Orb"]);
    }

    #[test]
    fn each_reading_that_changed_is_a_step_with_the_price_of_that_day() {
        let root = root("steps");
        let first = item("Rare", "Test Track", &[LIFE, SPEED]);
        assert_eq!(see(&root, Some(&first), None)["track"]["steps"], json!([]));
        assert_eq!(see(&root, None, None)["items"], json!([]), "uma leitura só não é um craft");
        let view = see(&root, Some(&item("Rare", "Test Track", &[LIFE])), None);
        let step = &view["track"]["steps"][0];
        assert_eq!(
            (&step["used"][0]["name"], &step["used"][0]["divine"], &step["guessed"]),
            (&json!("Orb of Annulment"), &json!(0.25), &json!(true))
        );
        assert_eq!(step["effect"], json!({ "dps": 5.0, "ehp": 0.0, "level": [60, 65] }));
        let same = see(&root, Some(&item("Rare", "Test Track", &[LIFE])), None);
        assert_eq!(same["track"]["steps"].as_array().unwrap().len(), 1, "ler de novo sem mudança não é um passo");

        let view = see(&root, Some(&item("Rare", "Test Track", &[LIFE, FIRE])), None);
        let (id, at) = (&view["track"]["id"], &view["track"]["steps"][1]["at"]);
        assert_eq!((&view["track"]["steps"][1]["used"], &view["track"]["steps"][1]["options"][1]["divine"]), (&json!([]), &json!(0.5)));
        // O preço da hora fica com o passo, mesmo quando ele muda depois.
        let file = root.as_path().join("cache/prices.json");
        fs::write(&file, fs::read_to_string(&file).unwrap().replace("0.5", "9.0")).unwrap();
        let coins = json!({ "use": { "id": id, "at": at, "coins": [["Greater Exalted Orb", 2], ["Not Sold", 1]] } });
        let used = see(&root, None, Some(coins))["items"][0]["steps"][1]["used"].clone();
        assert_eq!((&used[0]["count"], &used[0]["divine"], &used[1]["divine"]), (&json!(2), &json!(0.5), &Value::Null));
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn in_doubt_the_person_says_which_item_it_is() {
        let root = root("doubt");
        let normal = item("Normal", BASE, &[]);
        let id = see(&root, Some(&normal), None)["track"]["id"].clone();
        let magic = item("Magic", "Hale Wrapped Sandals", &[LIFE]);
        let view = see(&root, Some(&magic), None);
        assert_eq!((&view["ask"][0]["id"], &view["track"]), (&id, &Value::Null));
        assert_eq!(see(&root, Some(&magic), Some(json!({ "link": id })))["track"]["diffs"][0]["rarity"], json!(["normal", "magic"]));

        let other = item("Magic", "Hale Wrapped Sandals of Ice", &[LIFE, COLD]);
        let view = see(&root, Some(&other), Some(json!("new")));
        assert_eq!((&view["ask"], &view["track"]["steps"]), (&json!([]), &json!([])));
        assert_eq!(see(&root, Some(&other), None)["ask"], json!([]), "não pergunta de novo");
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_wrong_link_is_split_and_undone_without_losing_later_steps() {
        let root = root("split");
        see(&root, Some(&item("Rare", "Test Track", &[LIFE, SPEED])), None);
        let old = see(&root, Some(&item("Rare", "Test Track", &[LIFE])), None)["track"].clone();
        let at = &old["steps"][0]["at"];
        let split = see(&root, Some(&item("Rare", "Test Track", &[LIFE])), Some(json!({ "split": { "id": old["id"], "at": at } })));
        assert_eq!((&split["track"]["id"], &split["track"]["steps"]), (at, &json!([])));

        // Com dois itens de mesmo nome, só a pessoa sabe qual foi craftado.
        let next = item("Rare", "Test Track", &[LIFE, FIRE]);
        assert_eq!(see(&root, Some(&next), None)["ask"].as_array().unwrap().len(), 2);
        see(&root, Some(&next), Some(json!({ "link": at })));
        let back = see(&root, None, Some(json!({ "restore": { "track": old, "from": at } })));
        assert_eq!((back["items"].as_array().unwrap().len(), back["items"][0]["steps"].as_array().unwrap().len()), (1, 2));

        let gone = see(&root, None, Some(json!({ "drop": old["id"] })));
        assert_eq!(gone["items"], json!([]));
        assert_eq!(see(&root, None, Some(json!({ "restore": { "track": back["items"][0], "from": null } })))["items"], back["items"]);
        fs::remove_dir_all(root.as_path()).unwrap();
    }

    #[test]
    fn a_damaged_file_stays_and_readings_without_a_craft_do_not_pile_up() {
        let root = root("file");
        for i in 0..LOOSE + 5 {
            see(&root, Some(&item("Rare", &format!("Track {i}"), &[LIFE])), None);
        }
        let file = root.as_path().join(FILE);
        assert_eq!(read_json::<Kept>(&file).unwrap().items.len(), LOOSE);
        fs::write(&file, "{ half").unwrap();
        let (text, advice) = item("Rare", "Test Track", &[LIFE]);
        assert_eq!(open(&root, Some((&text, &advice)), None, rated).unwrap_err().code(), "file_invalid");
        assert_eq!(fs::read_to_string(&file).unwrap(), "{ half");
        fs::remove_dir_all(root.as_path()).unwrap();
    }
}
