//! O build no formato público: só o que uma página pode mostrar, sem nada da pessoa. Aqui nada é enviado.
//!
//! O formato é montado campo a campo, nunca tirando partes do save, e todo texto dele é um que os dados do jogo têm.
//! Quem mostra o arquivo ainda precisa escapar os textos.

use crate::craft_guides::{refused, template, Known};
use crate::history::pinned_engine;
use crate::library::{GEMS, TREE};
use crate::patch_notes::{engine_patch, lua_texts, BASES, UNIQUES};
use crate::root::read_json;
use crate::{Error, Result, Tools};
use exileway_pob::{Character, Gem, Item};
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{BTreeMap, BTreeSet, HashSet};
use std::fs;
use std::path::Path;
use std::sync::OnceLock;

const VERSION: u32 = 1;
const MAX_BYTES: usize = 256 * 1024;
const MAX_NAME: usize = 60;
const MAX_MOD: usize = 200;
const MAX_NODES: usize = 500;
/// Vale para cada lista fora das passivas.
const MAX_LIST: usize = 100;
const MAX_LEVEL: u8 = 100;
const MAX_GEM_LEVEL: u8 = 60;
const MAX_QUALITY: u8 = 100;
const MAX_DEFENCE: u32 = 100_000;
/// Um telefone escrito como valor de um mod inventado viraria a vida do personagem.
const MAX_STAT: f64 = 1e10;
const STATS: [&str; 15] = [
    "CombinedDPS",
    "TotalEHP",
    "Life",
    "EnergyShield",
    "Mana",
    "Spirit",
    "Armour",
    "Evasion",
    "FireResist",
    "ColdResist",
    "LightningResist",
    "ChaosResist",
    "Str",
    "Dex",
    "Int",
];
const DEFENCES: [&str; 3] = ["Armour", "Evasion", "Energy Shield"];

/// O que uma página pública mostra de um build.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PublicBuild {
    /// Versão do formato; outra é recusada.
    pub version: u32,
    /// Motor que mediu os números.
    pub engine: EngineVersion,
    /// Classe, em inglês como todos os nomes.
    pub class: String,
    /// Ascendência, quando há uma.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ascendancy: Option<String>,
    /// Nível do personagem.
    pub level: u8,
    /// O que `CombinedDPS` conta.
    pub measure: Measure,
    /// Números medidos, com os nomes do Path of Building.
    pub stats: BTreeMap<String, f64>,
    /// Grupos de gemas.
    pub skills: Vec<Skill>,
    /// Passivas, pelos números da árvore da versão do jogo em `engine`.
    pub nodes: Vec<u16>,
    /// Itens equipados.
    pub items: Vec<Equipped>,
    /// Jewels da árvore.
    pub jewels: Vec<Jewel>,
    /// Quantos nomes, mods e passivas ficaram de fora porque os dados do jogo não os têm.
    pub left_out: u32,
}

/// De onde vieram os números.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct EngineVersion {
    /// Commit do Path of Building.
    pub pob: String,
    /// Versão do jogo nos dados dele.
    pub game: String,
    /// Versão do ExileWay, que tem a ponte com ele.
    pub app: String,
}

/// O que o número principal conta.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub enum Measure {
    Hit,
    Dot,
    Use,
    Totem,
    Minion,
    None,
}

/// Uma skill e os suportes dela.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Skill {
    /// Se é a skill medida.
    pub main: bool,
    /// A skill e depois os suportes.
    pub gems: Vec<PublicGem>,
}

/// Uma gema.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct PublicGem {
    pub name: String,
    pub level: u8,
    pub quality: u8,
}

/// Raridade de um item.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub enum Rarity {
    Normal,
    Magic,
    Rare,
    Unique,
}

/// Um item.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PublicItem {
    /// Raridade.
    pub rarity: Rarity,
    /// Só os únicos têm: o nome de um raro pode ter sido escrito pela pessoa, e nenhuma lista diz se foi.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// Base.
    pub base: String,
    /// Nível do item.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub item_level: Option<u8>,
    /// Qualidade, em porcentagem.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quality: Option<u8>,
    /// Defesas escritas no item.
    pub defence: BTreeMap<String, u32>,
    /// Mods implícitos.
    pub implicits: Vec<String>,
    /// Os outros mods.
    pub mods: Vec<String>,
}

/// Um item equipado.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct Equipped {
    pub slot: String,
    pub item: PublicItem,
}

/// Uma jewel e a passiva em que está.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub struct Jewel {
    pub node: u16,
    pub item: PublicItem,
}

/// Mede um build e devolve o formato público dele.
///
/// # Errors
///
/// Falha quando o build não pode ser lido ou medido, a classe não existe no jogo ou faltam os dados do Path of Building.
pub fn make(tools: &mut Tools, build: &Path) -> Result<PublicBuild> {
    let character = tools.root().character(build)?;
    let words = Words::load(tools.root().as_path(), Known::load(tools.root())?.mods)?;
    let engine = EngineVersion {
        pob: pinned_engine().trim_start_matches("POB=").into(),
        game: engine_patch(tools.root())?,
        app: env!("CARGO_PKG_VERSION").into(),
    };
    let measured = tools.measure(build, &build.file_stem().unwrap_or_default().to_string_lossy())?;
    // Passa pelo mesmo leitor de quem abre, para nunca sair um arquivo que ele recusa.
    read(&serde_json::json!(words.build(&character, &measured, engine)?).to_string())
}

/// Lê um build público que veio de fora, sem confiar nele.
///
/// Confere forma e tamanho, não se os nomes existem no jogo. Um campo que a versão não tem é ignorado.
///
/// # Errors
///
/// Falha quando o texto é grande demais, é de outra versão do formato ou tem um valor fora do esperado.
pub fn read(text: &str) -> Result<PublicBuild> {
    #[derive(Deserialize)]
    struct Header {
        version: u32,
    }
    let broken = |e: serde_json::Error| refused("build", e.to_string());
    if text.len() > MAX_BYTES {
        return Err(refused("build", "too long"));
    }
    if serde_json::from_str::<Header>(text).map_err(broken)?.version != VERSION {
        return Err(refused("version", "unknown version of the format"));
    }
    let mut build: PublicBuild = serde_json::from_str(text).map_err(broken)?;
    build.stats.retain(|key, _| STATS.contains(&key.as_str()));
    let items = build.items.iter_mut().map(|e| &mut e.item).chain(build.jewels.iter_mut().map(|j| &mut j.item));
    items.for_each(|item| item.defence.retain(|key, _| DEFENCES.contains(&key.as_str())));
    match build.problem() {
        Some(field) => Err(refused(field, "unexpected value")),
        None => Ok(build),
    }
}

impl PublicBuild {
    /// O primeiro campo que foge da forma esperada.
    fn problem(&self) -> Option<&'static str> {
        let names = || [&self.class].into_iter().chain(&self.ascendancy);
        let fits = [
            ("engine", is_engine(&self.engine)),
            ("class", names().all(|name| is_name(name))),
            ("level", (1..=MAX_LEVEL).contains(&self.level)),
            ("stats", self.stats.values().all(|n| n.abs() <= MAX_STAT)),
            ("skills", self.skills.len() <= MAX_LIST && self.skills.iter().all(Skill::fits)),
            ("nodes", self.nodes.len() <= MAX_NODES),
            ("items", self.items.len() <= MAX_LIST && self.items.iter().all(|e| is_slot(&e.slot) && e.item.fits())),
            ("jewels", self.jewels.len() <= MAX_LIST && self.jewels.iter().all(|j| j.item.fits())),
        ];
        fits.into_iter().find(|(_, fits)| !fits).map(|(field, _)| field)
    }
}

impl Skill {
    fn fits(&self) -> bool {
        (1..=MAX_LIST).contains(&self.gems.len()) && self.gems.iter().all(PublicGem::fits)
    }
}

impl PublicGem {
    fn fits(&self) -> bool {
        is_name(&self.name) && self.level <= MAX_GEM_LEVEL && self.quality <= MAX_QUALITY
    }
}

impl PublicItem {
    fn fits(&self) -> bool {
        let named = self.name.as_ref().is_none_or(|name| self.rarity == Rarity::Unique && is_name(name));
        let numbers = self.item_level.is_none_or(|n| n <= MAX_LEVEL) && self.quality.is_none_or(|n| n <= MAX_QUALITY);
        let lines = [&self.implicits, &self.mods].into_iter().all(|lines| lines.len() <= MAX_LIST && lines.iter().all(|l| is_mod(l)));
        named && is_name(&self.base) && numbers && lines && self.defence.values().all(|n| *n <= MAX_DEFENCE)
    }
}

fn matches(cell: &'static OnceLock<Regex>, pattern: &str, text: &str) -> bool {
    cell.get_or_init(|| Regex::new(pattern).expect("fixed pattern")).is_match(text)
}

fn is_name(text: &str) -> bool {
    static NAME: OnceLock<Regex> = OnceLock::new();
    text.len() <= MAX_NAME && !has_long_number(text) && matches(&NAME, r"^\p{Latin}[\p{Latin}0-9 ',:-]*$", text)
}

/// Um ponto só vale num número ou no fim de uma frase no meio da linha: um endereço de site não passa.
fn is_mod(text: &str) -> bool {
    static MOD: OnceLock<Regex> = OnceLock::new();
    text.len() <= MAX_MOD && !has_long_number(text) && matches(&MOD, r"^(?:[\p{Latin}0-9 '+%#(),:-]|\.[0-9 ])+$", text)
}

/// Nenhum valor do jogo passa de seis algarismos, e um telefone passa.
fn has_long_number(text: &str) -> bool {
    text.split(|c: char| !c.is_ascii_digit()).any(|digits| digits.len() > 6)
}

fn is_slot(text: &str) -> bool {
    static SLOT: OnceLock<Regex> = OnceLock::new();
    let slots = "Weapon [12](?: Swap| Set 3)?|Helmet|Body Armour|Gloves|Boots|Amulet|Belt|Ring [123]|Charm [123]|Flask [12]\
        |Arm [12]|Leg [12]|Prospero's Coin [12]";
    matches(&SLOT, &format!("^(?:{slots})(?: Jewel Socket [1-9])?$"), text)
}

fn is_engine(engine: &EngineVersion) -> bool {
    static COMMIT: OnceLock<Regex> = OnceLock::new();
    static NUMBER: OnceLock<Regex> = OnceLock::new();
    let number = |text| matches(&NUMBER, r"^[0-9]{1,4}(?:\.[0-9]{1,4}){1,2}$", text);
    matches(&COMMIT, "^[0-9a-f]{40}$", &engine.pob) && number(&engine.game) && number(&engine.app)
}

/// Os textos que os dados do jogo têm: só eles entram no formato.
#[derive(Default)]
struct Words {
    classes: HashSet<String>,
    nodes: HashSet<u32>,
    gems: HashSet<String>,
    bases: HashSet<String>,
    uniques: HashSet<String>,
    /// Sem os valores, como [`template`] devolve.
    mods: HashSet<String>,
}

impl Words {
    fn load(root: &Path, mods: HashSet<String>) -> Result<Self> {
        let read = |file: &str| {
            let path = root.join(file);
            fs::read_to_string(&path).map_err(Error::file(&path))
        };
        let all = |pattern: &str, text: &str| -> Vec<String> {
            let pattern = Regex::new(pattern).expect("fixed pattern");
            pattern.captures_iter(text).map(|found| found[1].to_string()).collect()
        };
        let tree = read(TREE)?;
        let classes = tree.split_once("\tclasses={").and_then(|(_, rest)| rest.split_once("\n\t}")).map_or("", |(classes, _)| classes);
        let known = read_json::<Value>(&root.join("ui/tree.json"))?;
        let nodes = known["nodes"].as_object().into_iter().flat_map(|nodes| nodes.keys()).filter_map(|id| id.parse().ok()).collect();
        // "Spectre: {0}" recebe o nome do monstro, que fica de fora.
        let gems = all(r#"\bname = "([^"]+)""#, &read(GEMS)?).iter().map(|name| name.trim_end_matches(": {0}").into()).collect();
        let mut words = Words { classes: all(r#"\bname="([^"]+)""#, classes).into_iter().collect(), nodes, gems, mods, ..Words::default() };
        let tags = Regex::new(r"\{[^}]*\}").expect("fixed pattern");
        for text in lua_texts(root, BASES)? {
            words.bases.extend(all(r#"(?m)^\tname = "([^"]+)""#, &text));
            let implicits = all(r#"\bimplicit = "([^"]+)""#, &text);
            words.mods.extend(implicits.iter().flat_map(|lines| lines.split("\\n")).map(|line| template(&tags.replace_all(line, ""))));
        }
        for folder in UNIQUES {
            for text in lua_texts(root, folder)? {
                for unique in all(r"(?s)\[\[\r?\n(.*?)\]\]", &text) {
                    let mut lines = unique.lines();
                    words.uniques.extend(lines.next().map(|name| name.trim().to_string()));
                    words.mods.extend(lines.skip(1).map(|line| template(&tags.replace_all(line, ""))));
                }
            }
        }
        Ok(words)
    }

    fn build(&self, character: &Character, measured: &Value, engine: EngineVersion) -> Result<PublicBuild> {
        let mut left_out = 0;
        let class = self.classes.get(&character.class).cloned().ok_or(Error::NotABuild)?;
        let level = u8::try_from(character.level).map_err(|_| Error::NotABuild)?;
        let skills = character.groups.iter().enumerate().filter_map(|(i, group)| {
            let (skill, supports) = group.gems.split_first()?;
            let gems = kept(&mut left_out, [self.gem(skill)]).into_iter().chain(kept(&mut left_out, supports.iter().map(|g| self.gem(g))));
            let gems: Vec<PublicGem> = gems.collect();
            // Sem a skill, os suportes não dizem nada.
            (self.gem(skill).is_some()).then_some(Skill { main: i + 1 == character.main_group, gems })
        });
        let skills = skills.collect();
        let nodes: BTreeSet<u32> = character.nodes.iter().copied().collect();
        let nodes = kept(&mut left_out, nodes.into_iter().map(|id| self.node(id)));
        let gear: Vec<_> = character
            .gear
            .iter()
            .map(|(slot, text)| {
                let item = self.item(text, &mut left_out).filter(|_| is_slot(slot))?;
                Some(Equipped { slot: slot.clone(), item })
            })
            .collect();
        let items = kept(&mut left_out, gear);
        let sockets: Vec<_> = character
            .jewels
            .iter()
            .map(|(node, text)| Some(Jewel { node: self.node(*node)?, item: self.item(text, &mut left_out)? }))
            .collect();
        let jewels = kept(&mut left_out, sockets);
        let stat = |key: &str| Some((key.to_string(), (measured[key].as_f64()? * 10.0).round() / 10.0));
        Ok(PublicBuild {
            version: VERSION,
            engine,
            class,
            ascendancy: self.classes.get(&character.ascendancy).cloned(),
            level,
            measure: Measure::deserialize(&measured["measure"]).unwrap_or(Measure::None),
            stats: STATS.into_iter().filter_map(stat).filter(|(_, n)| n.abs() <= MAX_STAT).collect(),
            skills,
            nodes,
            items,
            jewels,
            left_out,
        })
    }

    fn node(&self, id: u32) -> Option<u16> {
        self.nodes.get(&id).and_then(|id| u16::try_from(*id).ok())
    }

    fn gem(&self, gem: &Gem) -> Option<PublicGem> {
        let kind = gem.name.split_once(": ").map_or(gem.name.as_str(), |(kind, _)| kind);
        let name = self.gems.get(&gem.name).or_else(|| self.gems.get(kind))?.clone();
        let gem = PublicGem { name, level: gem.level.try_into().ok()?, quality: gem.quality.try_into().ok()? };
        gem.fits().then_some(gem)
    }

    fn item(&self, text: &str, left_out: &mut u32) -> Option<PublicItem> {
        let mut item = Item::parse(text);
        // O Path of Building escreve outras linhas antes desta, e elas não são mods.
        if let Some((head, lines)) = text.split_once("\nImplicits:") {
            let lines = Item::parse(&format!("Rarity: NORMAL\n-\nImplicits:{lines}"));
            item = Item { implicits: lines.implicits, mods: lines.mods, ..Item::parse(head) };
        }
        let rarity = Rarity::deserialize(Value::from(item.rarity.to_lowercase())).ok()?;
        // Um item mágico traz os mods no nome da base.
        let base = self.bases.iter().filter(|base| item.base.contains(base.as_str())).max_by_key(|base| base.len())?.clone();
        let mut lines = |lines: Vec<String>| {
            let known = |line: String| (is_mod(&line) && self.mods.contains(&template(&line))).then_some(line);
            kept(left_out, lines.into_iter().map(known))
        };
        let (implicits, mods) = (lines(item.implicits), lines(item.mods));
        let number = |text: Option<String>, most: u8| {
            let digits = text?.trim_start_matches('+').split(|c: char| !c.is_ascii_digit()).next()?.parse().ok()?;
            (digits <= most).then_some(digits)
        };
        let defence = item.defence.into_iter().filter_map(|(key, value)| Some((key, value.parse().ok().filter(|n| *n <= MAX_DEFENCE)?)));
        Some(PublicItem {
            rarity,
            name: self.uniques.get(&item.name).filter(|_| rarity == Rarity::Unique).cloned(),
            base,
            item_level: number(item.item_level, MAX_LEVEL),
            quality: number(item.quality, MAX_QUALITY),
            defence: defence.collect(),
            implicits,
            mods,
        })
    }
}

/// O que foi reconhecido, contando o resto.
fn kept<T>(left_out: &mut u32, found: impl IntoIterator<Item = Option<T>>) -> Vec<T> {
    let counted = found.into_iter().inspect(|one| *left_out += u32::from(one.is_none()));
    counted.flatten().collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn sample() -> Value {
        json!({
            "version": 1, "engine": { "pob": "a".repeat(40), "game": "1.0", "app": "0.2.2" },
            "class": "Monk", "ascendancy": "Invoker", "level": 90, "measure": "hit",
            "stats": { "CombinedDPS": 1234.5, "FireResist": -60.0 },
            "skills": [{ "main": true, "gems": [{ "name": "Ice Strike", "level": 20, "quality": 20 }] }],
            "nodes": [4, 65535],
            "items": [{ "slot": "Ring 1", "item": {
                "rarity": "unique", "name": "Andvarius", "base": "Gold Ring", "item_level": 80, "defence": {},
                "implicits": ["(6-15)% increased Rarity of Items found"], "mods": ["Regenerate 1.5 Life per second"],
            } }],
            "jewels": [{ "node": 7, "item": { "rarity": "rare", "base": "Ruby", "defence": { "Armour": 5 }, "implicits": [], "mods": [] } }],
            "left_out": 0,
        })
    }

    #[test]
    fn what_is_written_is_read_back() {
        let build = read(&sample().to_string()).unwrap();
        assert_eq!(read(&json!(build).to_string()).unwrap(), build);
        assert_eq!(json!(build), sample());
    }

    #[test]
    fn unknown_fields_are_ignored() {
        let mut odd = sample();
        odd["author"] = json!("Someone");
        odd["stats"]["Secret"] = json!(1);
        odd["jewels"][0]["item"]["defence"]["<b>"] = json!(1);
        odd["items"][0]["item"]["note"] = json!("hi");
        assert_eq!(read(&odd.to_string()).unwrap(), read(&sample().to_string()).unwrap());
    }

    #[test]
    fn hostile_files_are_refused() {
        let gem = json!({ "name": "Spark", "level": 1, "quality": 0 });
        let cases = [
            ("/version", json!(2)),
            ("/version", json!("1")),
            ("/engine/pob", json!("../../etc")),
            ("/engine/game", json!("1.0<script>")),
            ("/class", json!("<img src=x onerror=alert(1)>")),
            ("/class", json!("../../secret")),
            ("/class", json!("")),
            ("/class", json!("a".repeat(MAX_NAME + 1))),
            ("/ascendancy", json!("C:\\Users")),
            ("/level", json!(0)),
            ("/level", json!(101)),
            ("/level", json!(-1)),
            ("/measure", json!("free text")),
            ("/stats/CombinedDPS", json!(1e300)),
            ("/stats/CombinedDPS", json!("1")),
            ("/skills/0/gems", json!([])),
            ("/skills/0/gems", json!(vec![gem.clone(); MAX_LIST + 1])),
            ("/skills/0/gems/0/name", json!("Spark\n")),
            ("/skills/0/gems/0/level", json!(200)),
            ("/nodes", json!(vec![1; MAX_NODES + 1])),
            ("/nodes/0", json!(65536)),
            ("/items/0/slot", json!("Ring 1/..")),
            ("/items/0/item/rarity", json!("mine")),
            ("/items/0/item/base", json!("&lt;b")),
            ("/items/0/item/item_level", json!(101)),
            ("/items/0/item/mods/0", json!("visit evil.example")),
            ("/items/0/item/mods/0", json!("https://evil.example")),
            ("/items/0/item/mods/0", json!("me@evil.example")),
            ("/items/0/item/mods/0", json!("+5511999990000 to maximum Life")),
            ("/items/0/item/mods/0", json!("\u{202e}efiL")),
            ("/items/0/item/mods/0", json!("a".repeat(MAX_MOD + 1))),
            ("/jewels/0/item/name", json!("Any Name")),
            ("/jewels/0/item/defence/Armour", json!(MAX_DEFENCE + 1)),
        ];
        for (at, value) in cases {
            let mut bad = sample();
            match bad.pointer_mut(at) {
                Some(place) => *place = value.clone(),
                None => bad["jewels"][0]["item"]["name"] = value.clone(),
            }
            assert!(read(&bad.to_string()).is_err(), "{at}: {value}");
        }
        let huge = sample().to_string() + &" ".repeat(MAX_BYTES);
        for bad in ["", "null", "[]", "{}", r#"{"version":1}"#, &"[".repeat(100_000), &huge] {
            assert!(read(bad).is_err());
        }
    }

    #[test]
    fn only_words_of_the_game_go_in() {
        let set = |words: &[&str]| words.iter().map(|word| word.to_string()).collect::<HashSet<String>>();
        let words = Words {
            classes: set(&["Monk"]),
            nodes: HashSet::from([4]),
            gems: set(&["Spark", "Spectre", "Heft"]),
            bases: set(&["Ring", "Gold Ring"]),
            uniques: set(&["Andvarius"]),
            mods: set(&["+# to maximum life"]),
        };
        let gem = |name: &str| Gem { name: name.into(), level: 1, quality: 0 };
        let mut left_out = 0;
        let item = "Rarity: MAGIC\nZefirino's Gold Ring of Quaresma\nCharm Slots: 1\nQuality: +20%\nImplicits: 1\n{rune}+5 to maximum Life\n+6 to maximum Life\nZefirino was here";
        let magic = words.item(item, &mut left_out).unwrap();
        assert_eq!((magic.base.as_str(), &magic.name, magic.quality, left_out), ("Gold Ring", &None, Some(20), 1));
        assert_eq!((magic.implicits, magic.mods), (vec!["+5 to maximum Life".into()], vec!["+6 to maximum Life".into()]));
        let unique = |name: &str| words.item(&format!("Rarity: UNIQUE\n{name}\nGold Ring\nImplicits: 0"), &mut 0).unwrap().name;
        assert_eq!((unique("Andvarius").as_deref(), unique("Zefirino")), (Some("Andvarius"), None));
        assert!(words.item("Rarity: RARE\nZefirino\nQuaresma\nImplicits: 0", &mut 0).is_none());
        assert_eq!(words.gem(&gem("Spectre: Zefirino")).unwrap().name, "Spectre");
        assert!(words.gem(&gem("Zefirino")).is_none());

        let group = |gems: &[&str]| exileway_pob::Group { slot: None, gems: gems.iter().map(|name| gem(name)).collect() };
        let character = Character {
            class: "Monk".into(),
            ascendancy: "Zefirino".into(),
            level: 9,
            nodes: vec![4, 4, 9],
            main_group: 2,
            groups: vec![group(&["Zefirino", "Heft"]), group(&["Spark", "Heft", "Quaresma"])],
            ..Character::default()
        };
        let engine = EngineVersion { pob: String::new(), game: String::new(), app: String::new() };
        let build = words.build(&character, &json!({ "Life": 10.04, "skill": "Zefirino" }), engine.clone()).unwrap();
        assert_eq!((build.ascendancy, build.nodes, build.left_out), (None, vec![4], 3));
        assert_eq!(build.stats, BTreeMap::from([("Life".into(), 10.0)]));
        assert_eq!((build.skills.len(), build.skills[0].main, build.skills[0].gems.len()), (1, true, 2));
        let nobody = Character { class: "Zefirino".into(), ..character };
        assert!(words.build(&nobody, &json!({}), engine).is_err());
    }
}
