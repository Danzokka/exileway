//! Notas de patch, trazidas pelo app ou coladas pela pessoa: quais nomes do personagem, dos builds guardados e dos desejos aparecem nelas.
//! O texto é de fora: aqui ele só é comparado, nunca obedecido.

use crate::library::Names;
use crate::patch_feed::{self, Feed, Problem};
use crate::root::{read_json, read_or_default, write_atomic};
use crate::wishlist::Thing;
use crate::{library, wishlist, Error, Result, Root, Settings};
use exileway_pob::Item;
use regex::Regex;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap};
use std::fs;
use std::path::Path;
use std::sync::{Mutex, PoisonError};

const FILE: &str = "patch-notes.json";
/// As notas coladas na lista; as trazidas têm o número da página.
const PASTED: &str = "pasted";
const VERSIONS: &str = "vendor/pob/src/GameVersions.lua";
pub(crate) const BASES: &str = "vendor/pob/src/Data/Bases";
pub(crate) const UNIQUES: [&str; 2] = ["vendor/pob/src/Data/Uniques", "vendor/pob/src/Data/Uniques/Special"];
const MAX_BYTES: usize = 1024 * 1024;
const MAX_LINK: usize = 500;
/// Só o começo traz o título com a versão; mais abaixo pode haver outras citadas.
const TITLE_LINES: usize = 30;
/// Linhas que um título leva junto, como "Changes to Spark:".
const HEADING_LINES: usize = 12;
/// As notícias do jogo na Steam, publicadas pela própria GGG.
const OFFICIAL: &str = "https://store.steampowered.com/news/app/2694490";
const OFFICIAL_SITES: [&str; 5] = [
    "https://www.pathofexile.com/",
    "https://pathofexile2.com/",
    "https://www.pathofexile2.com/",
    "https://store.steampowered.com/",
    "https://steamcommunity.com/",
];

/// O que a pessoa colou.
#[derive(Debug, Clone, Deserialize)]
pub struct Source {
    /// Texto das notas.
    pub text: String,
    /// Página de onde ele veio; vazio leva à lista oficial.
    #[serde(default)]
    pub link: String,
    /// Quando foi colado, em milissegundos desde 1970.
    pub at: u64,
}

/// O que a tela pede para mudar.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Change {
    /// Troca as notas coladas.
    Paste(Source),
    /// A pessoa viu as notas com este identificador.
    Read(String),
}

#[derive(Debug, Serialize, Deserialize)]
struct Notes {
    at: u64,
    version: Option<String>,
    link: String,
    text: String,
}

/// Como o Path of Building do app está em relação às notas.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum EngineState {
    /// É de um patch anterior.
    Behind,
    /// Os dados dele só dizem a versão grande, e as notas são de um ajuste dela ou não dizem a versão.
    Unsure,
    /// Já tem o patch.
    Ready,
}

/// Parte do resultado.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize)]
#[serde(rename_all = "snake_case")]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub enum Section {
    Skills,
    Items,
    Passives,
    /// O que só aparece num build guardado.
    Guides,
}

/// Onde a pessoa usa o que foi citado.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
#[expect(missing_docs, reason = "os nomes já dizem tudo")]
pub enum Owner {
    Character { name: String },
    Wish { id: String, name: String },
    Build { id: String, name: String },
}

/// Um nome da pessoa citado nas notas.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Point {
    /// Parte do resultado.
    pub section: Section,
    /// Nome em inglês, como o jogo escreve.
    pub name: String,
    /// Onde a pessoa o usa.
    pub used_in: Vec<Owner>,
    /// Trechos originais que o citam.
    pub passages: Vec<String>,
}

/// Um patch e o que ele toca.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct View {
    /// Identificador na lista.
    pub id: String,
    /// Título da página oficial; nada nas notas coladas.
    pub title: Option<String>,
    /// Se a pessoa já viu.
    pub read: bool,
    /// Quando saiu ou, nas notas coladas, quando foram coladas, em milissegundos desde 1970.
    pub at: u64,
    /// Versão escrita nelas.
    pub version: Option<String>,
    /// Página delas ou, sem uma, a lista oficial.
    pub link: String,
    /// Versão do jogo nos dados do Path of Building.
    pub engine: String,
    /// Como ele está em relação às notas.
    pub state: EngineState,
    /// O que toca a pessoa, por parte e nome.
    pub points: Vec<Point>,
}

/// Os patches guardados e como foi a última busca.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Board {
    /// A pessoa desligou a busca.
    pub off: bool,
    /// Última vez em que o site respondeu bem, em milissegundos desde 1970.
    pub checked: Option<u64>,
    /// O que deu errado na última busca.
    pub problem: Option<Problem>,
    /// Do mais novo para o mais antigo, com as notas coladas no fim.
    pub patches: Vec<View>,
}

/// Os patches guardados, comparados com o que a pessoa usa agora, depois da mudança quando a tela pede uma. Não usa a rede.
///
/// # Errors
///
/// Falha quando o texto está vazio ou é grande demais, o link não é de uma página oficial, faltam os dados do Path of
/// Building ou um arquivo não pode ser lido ou gravado; um arquivo ilegível fica como está.
pub fn open(root: &Root, change: Option<Change>) -> Result<Board> {
    static TURN: Mutex<()> = Mutex::new(());
    let _turn = TURN.lock().unwrap_or_else(PoisonError::into_inner);
    let file = root.data().join(FILE);
    let mut pasted: Option<Notes> = read_or_default(&file)?;
    match change {
        Some(Change::Paste(source)) => {
            let notes = accept(source)?;
            write_atomic(&file, json!(notes).to_string().as_bytes())?;
            pasted = Some(notes);
        }
        Some(Change::Read(id)) => patch_feed::mark_read(root, &id)?,
        None => {}
    }
    let feed = Feed::load(root)?;
    let mut board = Board { off: Settings::load(root).patch_notes_off, checked: feed.checked, problem: feed.problem, patches: Vec::new() };
    if feed.posts.is_empty() && pasted.is_none() {
        return Ok(board);
    }
    let (engine, matcher) = (engine_patch(root)?, Matcher::load(root)?);
    let view = |id: String, title: Option<String>, read: bool, Notes { at, version, link, text }: Notes| {
        let state = compare(version.as_deref(), &engine);
        View { id, title, read, at, link, state, points: matcher.points(&text), version, engine: engine.clone() }
    };
    board.patches = feed
        .posts
        .into_iter()
        .map(|post| {
            // O título da página já diz que é um patch, mesmo quando só traz o número.
            let version = version(&format!("Patch {}\n{}", post.title, post.text));
            let notes = Notes { at: post.at, version, link: post.link(), text: post.text };
            view(post.id.to_string(), Some(post.title), post.read, notes)
        })
        .chain(pasted.map(|notes| view(PASTED.into(), None, true, notes)))
        .collect();
    Ok(board)
}

fn accept(Source { text, link, at }: Source) -> Result<Notes> {
    let refused = |name, reason: &str| Err(Error::InvalidArgument { name, reason: reason.into() });
    let link = link.trim();
    if text.trim().is_empty() || text.len() > MAX_BYTES {
        return refused("text", "paste the text of the patch notes");
    }
    let official = OFFICIAL_SITES.iter().any(|site| link.starts_with(site));
    if !link.is_empty() && (!official || link.len() > MAX_LINK || link.contains(|c: char| c.is_whitespace() || c.is_control())) {
        return refused("link", "not an official page");
    }
    let link = if link.is_empty() { OFFICIAL } else { link };
    Ok(Notes { at, version: version(&text), link: link.into(), text })
}

fn version(text: &str) -> Option<String> {
    let title = Regex::new(r"(?i)\b(?:patch|update|version|hotfix)\b").expect("fixed pattern");
    let number = Regex::new(r"(?i)\b\d+\.\d+(?:\.\d+)?[a-z]?\b(?:\s+hotfix(?:\s+\d+)?)?").expect("fixed pattern");
    let mut lines = text.lines().filter(|l| !l.trim().is_empty()).take(TITLE_LINES).filter(|l| title.is_match(l));
    lines.find_map(|line| Some(number.find(line)?.as_str().to_string()))
}

/// A mesma versão que o motor informa em `catalog`, sem precisar abri-lo.
pub(crate) fn engine_patch(root: &Root) -> Result<String> {
    let path = root.as_path().join(VERSIONS);
    let text = fs::read_to_string(&path).map_err(Error::file(&path))?;
    let list = text.split_once("treeVersionList = {").and_then(|(_, rest)| rest.split_once('}')).map_or("", |(list, _)| list);
    Ok(list.split('"').rfind(|part| part.contains('_')).unwrap_or_default().replace('_', "."))
}

fn compare(notes: Option<&str>, engine: &str) -> EngineState {
    let big = |text: &str| {
        let mut parts = text.split('.').map(|part| part.chars().take_while(char::is_ascii_digit).collect::<String>().parse::<u32>());
        Some((parts.next()?.ok()?, parts.next()?.ok()?))
    };
    let Some((notes, (theirs, ours))) = notes.and_then(|notes| Some((notes, big(notes).zip(big(engine))?))) else {
        return EngineState::Unsure;
    };
    let whole = [format!("{}.{}", theirs.0, theirs.1), format!("{}.{}.0", theirs.0, theirs.1)];
    match theirs.cmp(&ours) {
        std::cmp::Ordering::Greater => EngineState::Behind,
        std::cmp::Ordering::Equal if !whole.iter().any(|w| w == notes) => EngineState::Unsure,
        _ => EngineState::Ready,
    }
}

/// Nomes procurados num texto. Vale sempre o mais longo: "Spark" não aparece dentro de outra skill que começa igual.
#[derive(Default)]
struct Finder(HashMap<String, Vec<String>>);

impl Finder {
    fn new(names: impl IntoIterator<Item = String>) -> Self {
        let mut found: HashMap<String, Vec<String>> = HashMap::new();
        for name in names.into_iter().flat_map(|name| [family(&name).to_string(), name]) {
            let known = found.entry(first_word(&name).into()).or_default();
            if !known.contains(&name) {
                known.push(name);
            }
        }
        found.remove("");
        found.values_mut().for_each(|names| names.sort_by_key(|name| std::cmp::Reverse(name.len())));
        Finder(found)
    }

    // shortcut: um nome igual a uma palavra comum no começo de uma frase conta; o trecho ao lado mostra. Trocar se incomodar.
    fn find(&self, line: &str) -> Vec<&str> {
        let line = line.replace(['’', '‘'], "'").replace('\u{a0}', " ");
        let (mut found, mut rest) = (Vec::new(), line.as_str());
        while let Some(start) = rest.find(char::is_alphanumeric) {
            rest = &rest[start..];
            let word = first_word(rest);
            let ends = |name: &&String| rest.strip_prefix(name.as_str()).is_some_and(|after| !after.starts_with(char::is_alphanumeric));
            let name = self.0.get(word).and_then(|names| names.iter().find(ends));
            found.extend(name.map(String::as_str));
            rest = &rest[name.map_or(word.len(), String::len)..];
        }
        found
    }
}

fn first_word(text: &str) -> &str {
    text.split(|c: char| !c.is_alphanumeric()).next().unwrap_or_default()
}

/// O suporte sem o grau: uma nota sobre "Heft" ou "Heft II" interessa a quem usa qualquer um deles.
fn family(name: &str) -> &str {
    name.rsplit_once(' ').filter(|(_, grade)| grade.chars().all(|c| "IVX".contains(c))).map_or(name, |(family, _)| family)
}

/// O que a pessoa usa, por nome sem o grau.
#[derive(Default)]
struct Mine(BTreeMap<String, (Section, String, Vec<Owner>)>);

impl Mine {
    fn add(&mut self, section: Section, name: &str, owner: &Owner) {
        if name.trim().is_empty() {
            return;
        }
        let (_, _, owners) = self.0.entry(family(name).into()).or_insert_with(|| (section, name.into(), Vec::new()));
        if !owners.contains(owner) {
            owners.push(owner.clone());
        }
    }

    fn add_item(&mut self, text: &str, known: &Finder, owner: &Owner) {
        let item = Item::parse(text);
        if item.is_unique() {
            self.add(Section::Items, &item.name, owner);
        }
        // Um item mágico traz os mods no nome da base.
        known.find(&item.base).into_iter().for_each(|base| self.add(Section::Items, base, owner));
        let runes = text.lines().filter_map(|line| line.trim().strip_prefix("Rune:")).map(str::trim);
        runes.filter(|rune| *rune != "None").for_each(|rune| self.add(Section::Items, rune, owner));
    }
}

/// As passivas pequenas têm nomes genéricos, como "Attack Damage".
fn notable(node: &Value) -> Option<&str> {
    node[3].as_str().filter(|_| matches!(node[2].as_str(), Some("notable" | "keystone")))
}

/// O que a pessoa usa e todos os nomes conhecidos, lidos uma vez para todos os patches.
struct Matcher {
    known: Finder,
    mine: Mine,
}

impl Matcher {
    fn load(root: &Root) -> Result<Self> {
        let (names, tree) = (Names::load(root)?, read_json::<Value>(&root.ui().join("tree.json"))?);
        let passive = |id: u32| notable(&tree["nodes"][id.to_string()]);
        let items = Finder::new(item_names(root)?);
        let mine = mine(root, &names, passive, &items)?;

        let passives = tree["nodes"].as_object().into_iter().flat_map(|nodes| nodes.values()).filter_map(notable);
        let vendored = names.gems.values().cloned().chain(passives.map(str::to_string)).chain(items.0.into_values().flatten());
        let known = Finder::new(vendored.chain(mine.0.values().map(|(_, name, _)| name.clone())));
        Ok(Matcher { known, mine })
    }

    fn points(&self, text: &str) -> Vec<Point> {
        let lines: Vec<&str> = text.lines().map(str::trim).collect();
        let mut passages: BTreeMap<&str, Vec<String>> = BTreeMap::new();
        for at in 0..lines.len() {
            for name in self.known.find(lines[at]).into_iter().map(family) {
                if let Some((name, _)) = self.mine.0.get_key_value(name) {
                    let (kept, passage) = (passages.entry(name).or_default(), passage(&lines, at, name));
                    if !kept.contains(&passage) {
                        kept.push(passage);
                    }
                }
            }
        }
        let point = |(family, passages): (&str, Vec<String>)| {
            let (section, name, used_in) = self.mine.0[family].clone();
            Point { section, name, used_in, passages }.placed()
        };
        let mut found: Vec<Point> = passages.into_iter().map(point).collect();
        found.sort_by_key(|p| p.section);
        found
    }
}

impl Point {
    /// O que nem o personagem nem os desejos usam vai para a parte dos guias.
    fn placed(mut self) -> Self {
        if self.used_in.iter().all(|owner| matches!(owner, Owner::Build { .. })) {
            self.section = Section::Guides;
        }
        self
    }

    /// O mesmo ponto só com os donos aceitos; nada quando não sobra nenhum.
    pub(crate) fn only(mut self, accepted: impl Fn(&Owner) -> bool) -> Option<Self> {
        self.used_in.retain(accepted);
        (!self.used_in.is_empty()).then(|| self.placed())
    }

    /// O trecho original de onde saiu a citação; nada quando ela não está nas notas.
    pub(crate) fn quoted(&self, quote: &str) -> Option<&str> {
        let plain = |text: &str| text.replace(['’', '‘'], "'").split_whitespace().collect::<Vec<_>>().join(" ");
        let quote = plain(quote);
        // Uma palavra solta estaria em qualquer trecho.
        let enough = quote.contains(' ');
        self.passages.iter().find(|passage| enough && plain(passage).contains(&quote)).map(String::as_str)
    }
}

/// A linha e, quando ela é um título, as que vêm embaixo.
fn passage(lines: &[&str], at: usize, name: &str) -> String {
    let is_title = |line: &str| line.ends_with(':');
    if !is_title(lines[at]) && family(lines[at]) != name {
        return lines[at].into();
    }
    let below = lines[at + 1..].iter().take_while(|line| !line.is_empty() && !is_title(line)).take(HEADING_LINES);
    [lines[at]].iter().chain(below).copied().collect::<Vec<_>>().join("\n")
}

fn mine<'a>(root: &Root, names: &Names, passive: impl Fn(u32) -> Option<&'a str>, items: &Finder) -> Result<Mine> {
    let mut mine = Mine::default();
    match root.active_build() {
        Err(Error::NoBuilds) => {}
        build => {
            let build = build?;
            let owner = Owner::Character { name: build.file_stem().unwrap_or_default().to_string_lossy().into() };
            let character = root.character(&build)?;
            character.groups.iter().flat_map(|g| &g.gems).for_each(|gem| mine.add(Section::Skills, &gem.name, &owner));
            character.gear.values().chain(character.jewels.values()).for_each(|text| mine.add_item(text, items, &owner));
            character.nodes.iter().filter_map(|id| passive(*id)).for_each(|name| mine.add(Section::Passives, name, &owner));
        }
    }
    for wish in wishlist::open(root, None)?.wishes.into_iter().filter(|w| w.bought.is_none()) {
        let owner = Owner::Wish { id: wish.id, name: wish.name };
        match &wish.thing {
            Thing::Item(piece) => mine.add_item(&piece.text, items, &owner),
            Thing::Named { name, .. } => mine.add(Section::Items, name, &owner),
            Thing::Change(change) => {
                let gems = change["swap"].as_array().into_iter().flatten().chain([&change["gem"]]);
                gems.filter_map(Value::as_str).for_each(|gem| mine.add(Section::Skills, gem, &owner));
                let nodes = change["nodes"].as_array().into_iter().flatten().filter_map(|id| passive(id.as_u64()?.try_into().ok()?));
                nodes.for_each(|name| mine.add(Section::Passives, name, &owner));
                let texts = change["items"].as_object().into_iter().flat_map(|items| items.values()).filter_map(Value::as_str);
                texts.for_each(|text| mine.add_item(text, items, &owner));
            }
        }
    }
    for build in library::list(root) {
        let owner = Owner::Build { id: build.plan.id.clone(), name: build.plan.title.clone() };
        for stage in &build.plan.stages {
            for (skill, supports) in names.skills(stage) {
                supports.iter().chain([&skill]).for_each(|gem| mine.add(Section::Skills, gem, &owner));
            }
            for slot in stage.plan["inventory_slots"].as_array().into_iter().flatten() {
                mine.add(Section::Items, slot["unique_name"].as_str().unwrap_or_default(), &owner);
                let base = slot["additional_text"].as_str().and_then(|text| text.lines().next()).unwrap_or_default();
                items.find(base).into_iter().for_each(|base| mine.add(Section::Items, base, &owner));
            }
            let nodes = stage.passives().into_iter().filter_map(|id| passive(*names.nodes.get(id)?));
            nodes.for_each(|name| mine.add(Section::Passives, name, &owner));
        }
    }
    Ok(mine)
}

/// Bases e únicos que o Path of Building conhece.
pub(crate) fn item_names(root: &Root) -> Result<Vec<String>> {
    let base = Regex::new(r#"(?m)^\tname = "([^"]+)""#).expect("fixed pattern");
    let unique = Regex::new(r"\[\[\r?\n([^\r\n]+)").expect("fixed pattern");
    let mut found = Vec::new();
    for (folder, pattern) in [(BASES, &base)].into_iter().chain(UNIQUES.map(|folder| (folder, &unique))) {
        for text in lua_texts(root.as_path(), folder)? {
            found.extend(pattern.captures_iter(&text).map(|found| found[1].trim().to_string()));
        }
    }
    Ok(found)
}

/// O texto de cada arquivo de dados de uma pasta do Path of Building.
pub(crate) fn lua_texts(root: &Path, folder: &str) -> Result<Vec<String>> {
    let folder = root.join(folder);
    let files = fs::read_dir(&folder).map_err(Error::file(&folder))?.flatten().map(|entry| entry.path());
    let files = files.filter(|file| file.extension().is_some_and(|kind| kind == "lua"));
    files.map(|file| fs::read_to_string(&file).map_err(Error::file(&file))).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_engine_is_only_ready_when_it_surely_has_the_patch() {
        let read = |text: &str| version(text);
        assert_eq!(read("Forum\nContent Update 9.1.0 - Test").as_deref(), Some("9.1.0"));
        assert_eq!(read("0.9.4c Patch Notes").as_deref(), Some("0.9.4c"));
        assert_eq!(read("9.1.0 Hotfix 5").as_deref(), Some("9.1.0 Hotfix 5"));
        assert_eq!(read("Spark now deals 1.5 more damage"), None);
        let states =
            [Some("1.1.0"), Some("2.0"), Some("1.0.1"), Some("1.0.0b"), Some("1.0.0 Hotfix 5"), None, Some("1.0.0"), Some("0.9.4c")];
        use EngineState::{Behind, Ready, Unsure};
        assert_eq!(states.map(|notes| compare(notes, "1.0")), [Behind, Behind, Unsure, Unsure, Unsure, Unsure, Ready, Ready]);
    }

    #[test]
    fn the_longest_known_name_wins() {
        let finder = Finder::new(["Spark", "Spark of Life", "Heft II", "Fool's Hat"].map(String::from));
        assert_eq!(finder.find("Spark’s damage, Sparkling, spark and Spark of Life."), ["Spark", "Spark of Life"]);
        assert_eq!(finder.find("Heft and Heft II, Fool’s Hat"), ["Heft", "Heft II", "Fool's Hat"]);
    }

    #[test]
    fn a_title_brings_what_is_below_it() {
        let lines = ["Changes to Spark:", "Now slower.", "Now louder.", "", "Other"];
        assert_eq!(passage(&lines, 0, "Spark"), "Changes to Spark:\nNow slower.\nNow louder.");
        assert_eq!(passage(&lines, 1, "Spark"), "Now slower.");
    }

    #[test]
    fn only_a_quote_of_the_notes_is_accepted() {
        let passages = vec!["Spark now deals\n10 to 20 damage.".to_string()];
        let point = Point { section: Section::Skills, name: "Spark".into(), used_in: Vec::new(), passages };
        assert!(point.quoted("Spark now  deals 10 to 20").is_some());
        assert!(["Spark now deals 10 to 90", "Spark", ""].iter().all(|quote| point.quoted(quote).is_none()));
    }

    #[test]
    fn only_official_pages_are_kept_as_the_link() {
        let source = |link: &str, text: &str| accept(Source { text: text.into(), link: link.into(), at: 1 });
        assert_eq!(source("", "x").unwrap().link, OFFICIAL);
        assert!(source("https://www.pathofexile.com/forum/view-thread/1", "x").is_ok());
        assert!(source("https://www.pathofexile.com.example.com/", "x").is_err() && source("javascript:run()", "x").is_err());
        assert!(source("", "  ").is_err());
    }
}
