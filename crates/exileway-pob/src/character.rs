use crate::{Error, Result};
use quick_xml::escape::unescape;
use quick_xml::events::{BytesStart, Event};
use quick_xml::Reader;
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::fmt;
use std::io::ErrorKind;
use std::path::Path;
use std::thread::sleep;
use std::time::Duration;

type Attributes = HashMap<String, String>;

/// Escolhas de uma gema que mudam a conta sem mudar nome, nível ou qualidade.
const GEM_CHOICES: [&str; 8] =
    ["enabled", "enableGlobal1", "enableGlobal2", "count", "statSetIndex", "skillPart", "skillStageCount", "skillMinion"];
const SKILL_CHOICES: [&str; 4] = ["enabled", "set1", "set2", "mainActiveSkill"];

/// A gem socketed in the character.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Gem {
    /// Name as shown in the game.
    pub name: String,
    /// Gem level.
    pub level: u32,
    /// Gem quality, in percent.
    pub quality: u32,
}

/// Writes the line that Path of Building accepts when pasting a gem group.
impl fmt::Display for Gem {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} {}/{}  1", self.name, self.level, self.quality)
    }
}

/// A skill and its supports.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Group {
    /// Slot the group is socketed in, when Path of Building knows it.
    pub slot: Option<String>,
    /// The skill first, then its supports.
    pub gems: Vec<Gem>,
}

/// What Path of Building saved about a character.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize)]
pub struct Character {
    /// Base class.
    pub class: String,
    /// Ascendancy class.
    pub ascendancy: String,
    /// Character level.
    pub level: u32,
    /// League of the last import.
    pub league: Option<String>,
    /// Allocated passive nodes.
    pub nodes: Vec<u32>,
    /// Position of the main skill in `groups`, starting at 1 as in Path of Building.
    pub main_group: usize,
    /// Text of each equipped item by slot.
    pub gear: BTreeMap<String, String>,
    /// Gem groups.
    pub groups: Vec<Group>,
    /// Texto da jewel em cada encaixe da árvore em uso.
    pub jewels: BTreeMap<u32, String>,
    /// O resto que muda os números: opções do Config, gemas desligadas e atributos escolhidos na árvore.
    pub setup: BTreeSet<String>,
}

impl Character {
    /// Reads a build file.
    ///
    /// # Errors
    ///
    /// Fails when the file cannot be read, is cut in the middle or is not valid XML.
    pub fn load(path: &Path) -> Result<Self> {
        Self::from_xml(&read_build(path)?)
    }

    /// Reads the content of a build file.
    ///
    /// # Errors
    ///
    /// Fails when the text is not valid XML.
    pub fn from_xml(xml: &str) -> Result<Self> {
        let mut reader = Reader::from_str(xml);
        let mut parser = Parser::new();
        loop {
            match reader.read_event()? {
                Event::Start(e) => parser.open(e.name().into_inner(), &attributes(&e)?),
                // Um grupo de gemas vazio é salvo como `<Skill/>` e conta na posição da skill principal.
                Event::Empty(e) => {
                    parser.open(e.name().into_inner(), &attributes(&e)?);
                    parser.close(e.name().into_inner());
                }
                Event::Text(text) => parser.text(&unescape(&text).map_err(quick_xml::Error::from)?),
                Event::GeneralRef(name) => parser.text(&unescape(&format!("&{};", &*name)).map_err(quick_xml::Error::from)?),
                Event::End(e) => parser.close(e.name().into_inner()),
                Event::Eof => return Ok(parser.finish()),
                _ => {}
            }
        }
    }

    /// Gems of the main skill, never empty.
    ///
    /// # Errors
    ///
    /// Fails when the build has no gem in its main skill.
    pub fn main_gems(&self) -> Result<&[Gem]> {
        let last = self.groups.len().checked_sub(1).ok_or(Error::NoMainSkill)?;
        let gems = &self.groups[self.main_group.saturating_sub(1).min(last)].gems;
        if gems.is_empty() {
            Err(Error::NoMainSkill)
        } else {
            Ok(gems)
        }
    }
}

/// Quantas vezes um save pela metade é lido, e a espera entre elas.
const READS: u32 = 4;
const PAUSE: Duration = Duration::from_millis(50);

/// Se o texto vai até o fim. O motor não reclama de um build cortado e mede o que sobrou do anterior.
pub fn is_whole(xml: &str) -> bool {
    xml.trim_end().ends_with("</PathOfBuilding2>")
}

/// O texto de um build. Enquanto o Path of Building salva, o arquivo fica pela metade, então vale esperar um instante.
///
/// # Errors
///
/// Falha quando o arquivo não pode ser lido ou continua pela metade.
pub fn read_build(path: &Path) -> Result<String> {
    for _ in 0..READS {
        match std::fs::read_to_string(path) {
            Ok(xml) if is_whole(&xml) => return Ok(xml),
            // O corte pode cair no meio de uma letra acentuada.
            Err(source) if source.kind() != ErrorKind::InvalidData => return Err(Error::ReadBuild { path: path.into(), source }),
            _ => sleep(PAUSE),
        }
    }
    Err(Error::UnfinishedBuild { path: path.into() })
}

struct Parser {
    character: Character,
    items: HashMap<String, String>,
    slots: Vec<(String, String, String)>,
    active_set: String,
    /// Posição da árvore em uso entre as salvas e da que está sendo lida.
    active_spec: u32,
    spec: u32,
    active_skills: String,
    /// Skill set being read; old files have none.
    skills: Option<String>,
    set: String,
    item: Option<String>,
    group: Option<Group>,
    /// Se a árvore que está sendo lida é a que vale.
    in_tree: bool,
    sockets: Vec<(u32, String)>,
    tree_choices: BTreeSet<String>,
    skill_choices: Vec<String>,
    active_config: String,
    in_config: bool,
    config: Option<String>,
    custom_mods: Option<String>,
}

impl Parser {
    fn new() -> Self {
        Parser {
            character: Character { level: 1, main_group: 1, ..Character::default() },
            items: HashMap::new(),
            slots: Vec::new(),
            active_set: "1".into(),
            active_spec: 1,
            spec: 0,
            active_skills: "1".into(),
            skills: None,
            set: String::new(),
            item: None,
            group: None,
            in_tree: false,
            sockets: Vec::new(),
            tree_choices: BTreeSet::new(),
            skill_choices: Vec::new(),
            active_config: "1".into(),
            in_config: false,
            config: None,
            custom_mods: None,
        }
    }

    fn open(&mut self, tag: &str, a: &Attributes) {
        let reads_config = self.reads_config();
        let character = &mut self.character;
        match tag {
            "Build" => {
                character.class = a.get("className").cloned().unwrap_or_default();
                character.ascendancy = a.get("ascendClassName").cloned().unwrap_or_default();
                character.level = number(a, "level").unwrap_or(1);
                character.main_group = number(a, "mainSocketGroup").unwrap_or(1) as usize;
            }
            "Import" => character.league = a.get("lastLeague").filter(|l| !l.is_empty()).cloned(),
            "Tree" => self.active_spec = number(a, "activeSpec").unwrap_or(1),
            "Spec" => {
                self.spec += 1;
                // Um build pode guardar várias árvores; sem a marcada, vale a primeira.
                self.in_tree = self.spec == 1 || self.spec == self.active_spec;
                if !self.in_tree {
                    return;
                }
                self.sockets.clear();
                self.tree_choices.clear();
                character.nodes = a.get("nodes").into_iter().flat_map(|n| n.split(',')).filter_map(|n| n.parse().ok()).collect();
            }
            "Socket" if self.in_tree => {
                self.sockets.extend(number(a, "nodeId").zip(a.get("itemId").cloned()));
            }
            "AttributeOverride" | "VariantOverride" | "WeaponSet1" | "WeaponSet2" if self.in_tree => {
                let choices = a.iter().filter(|(_, value)| !value.is_empty()).map(|(key, value)| format!("{tag} {key}={value}"));
                self.tree_choices.extend(choices);
            }
            "Config" => {
                self.in_config = true;
                self.active_config = a.get("activeConfigSet").cloned().unwrap_or_else(|| "1".into());
            }
            "ConfigSet" => self.config = a.get("id").cloned(),
            "Input" if reads_config => {
                let value = ["number", "boolean", "string"].iter().find_map(|kind| a.get(*kind));
                character.setup.extend(a.get("name").zip(value).map(|(name, value)| format!("Config {name}={value}")));
            }
            "CustomModifierBlock" if a.get("enabled").is_none_or(|on| on == "true") => self.custom_mods = Some(String::new()),
            "Skills" => self.active_skills = a.get("activeSkillSet").cloned().unwrap_or_else(|| "1".into()),
            "SkillSet" => self.skills = a.get("id").cloned(),
            "Items" => self.active_set = a.get("activeItemSet").cloned().unwrap_or_else(|| "1".into()),
            "Item" => self.item = a.get("id").cloned(),
            "ItemSet" => self.set = a.get("id").cloned().unwrap_or_default(),
            "Slot" if !self.set.is_empty() => {
                if let (Some(name), Some(id)) = (a.get("name"), a.get("itemId")) {
                    self.slots.push((self.set.clone(), name.clone(), id.clone()));
                }
            }
            // A posição da skill principal não conta os grupos removidos.
            "Skill" if a.get("removed").is_some_and(|removed| removed == "true") => {
                self.group = None;
                self.skill_choices.clear();
            }
            "Skill" => {
                self.group = Some(Group { slot: a.get("slot").cloned(), gems: Vec::new() });
                self.skill_choices = choices(a, &SKILL_CHOICES);
            }
            "Gem" => {
                if let (Some(group), Some(name)) = (self.group.as_mut(), a.get("nameSpec").filter(|n| !n.is_empty())) {
                    let (level, quality) = (number(a, "level").unwrap_or(1), number(a, "quality").unwrap_or(0));
                    group.gems.push(Gem { name: name.clone(), level, quality });
                    self.skill_choices.extend(choices(a, &GEM_CHOICES).iter().map(|choice| format!("{name} {choice}")));
                }
            }
            _ => {}
        }
    }

    /// `Input` também existe fora do Config, e só o conjunto em uso conta.
    fn reads_config(&self) -> bool {
        self.in_config && self.config.as_ref().is_none_or(|set| *set == self.active_config)
    }

    fn text(&mut self, text: &str) {
        if let Some(id) = &self.item {
            self.items.entry(id.clone()).or_default().push_str(text);
        } else if let Some(mods) = &mut self.custom_mods {
            mods.push_str(text);
        }
    }

    fn close(&mut self, tag: &str) {
        match tag {
            "Item" => self.item = None,
            "ItemSet" => self.set.clear(),
            "SkillSet" => self.skills = None,
            "Config" => self.in_config = false,
            "ConfigSet" => self.config = None,
            "CustomModifierBlock" => {
                let mods = trim_lines(&self.custom_mods.take().unwrap_or_default());
                if !mods.is_empty() && self.reads_config() {
                    self.character.setup.insert(format!("Config mods={mods}"));
                }
            }
            "Skill" => {
                let group = self.group.take();
                if self.skills.as_ref().is_none_or(|set| *set == self.active_skills) {
                    let skill = group.as_ref().and_then(|g| g.gems.first()).map_or("", |gem| &gem.name).to_string();
                    self.character.setup.extend(self.skill_choices.drain(..).map(|choice| format!("Skill {skill}: {choice}")));
                    self.character.groups.extend(group);
                }
            }
            _ => {}
        }
    }

    fn finish(self) -> Character {
        let jewels = self.sockets.iter().filter_map(|(node, id)| Some((*node, trim_lines(self.items.get(id)?)))).collect();
        let mut character = self.character;
        character.setup.extend(self.tree_choices);
        let gear = self
            .slots
            .into_iter()
            .filter(|(set, _, id)| *set == self.active_set && id != "0")
            .filter_map(|(_, slot, id)| Some((slot, trim_lines(self.items.get(&id)?))))
            .collect();
        Character { gear, jewels, ..character }
    }
}

/// Só o que foge do padrão do Path of Building.
fn choices(a: &Attributes, keys: &[&str]) -> Vec<String> {
    let chosen = |key: &&&str| a.get(**key).is_some_and(|value| !matches!(value.as_str(), "true" | "1" | "nil"));
    keys.iter().filter(chosen).map(|key| format!("{key}={}", a[*key])).collect()
}

fn number(a: &Attributes, key: &str) -> Option<u32> {
    a.get(key)?.parse().ok()
}

fn trim_lines(text: &str) -> String {
    text.lines().map(str::trim).filter(|l| !l.is_empty()).collect::<Vec<_>>().join("\n")
}

fn attributes(e: &BytesStart<'_>) -> Result<Attributes> {
    let mut out = HashMap::new();
    for a in e.attributes() {
        let a = a.map_err(quick_xml::Error::from)?;
        #[allow(deprecated)]
        let value = a.unescape_value()?.into_owned();
        out.insert(a.key.into_inner().to_string(), value);
    }
    Ok(out)
}

/// Text that Path of Building accepts when pasting a gem group.
pub fn paste_format(gems: &[Gem]) -> String {
    gems.iter().map(Gem::to_string).collect::<Vec<_>>().join("\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn build_without_gems_is_an_error_not_a_panic() {
        let empty = Character::from_xml(r#"<PathOfBuilding2><Build level="3" className="Monk"/></PathOfBuilding2>"#).unwrap();
        assert_eq!((empty.class.as_str(), empty.level), ("Monk", 3));
        assert!(matches!(empty.main_gems(), Err(Error::NoMainSkill)));
        let bare = Character::from_xml(r#"<P><Skill slot="Boots"></Skill></P>"#).unwrap();
        assert!(matches!(bare.main_gems(), Err(Error::NoMainSkill)));
    }

    #[test]
    fn only_the_tree_and_the_skills_in_use_count() {
        let xml = r#"<PathOfBuilding2><Skills activeSkillSet="2">
            <SkillSet id="1"><Skill><Gem nameSpec="Spark"/></Skill></SkillSet><SkillSet id="2"><Skill><Gem nameSpec="Ice Nova"/></Skill></SkillSet>
            </Skills><Tree activeSpec="2"><Spec nodes="1,2"/><Spec nodes="3,4"/><Spec nodes="5"/></Tree></PathOfBuilding2>"#;
        let character = Character::from_xml(xml).unwrap();
        assert_eq!(character.nodes, [3, 4]);
        assert_eq!(character.groups.iter().map(|g| g.gems[0].name.as_str()).collect::<Vec<_>>(), ["Ice Nova"]);
    }

    #[test]
    fn what_changes_the_numbers_besides_items_and_gems_is_read() {
        let xml = r#"<PathOfBuilding2><Calcs><Input name="skill_number" number="1"/></Calcs>
            <Skills><SkillSet id="1"><Skill enabled="false" mainActiveSkill="1"><Gem nameSpec="Spark" enabled="true" count="2"/></Skill></SkillSet></Skills>
            <Tree activeSpec="2"><Spec nodes="1"><Sockets><Socket nodeId="9" itemId="1"/></Sockets></Spec>
            <Spec nodes="3"><Sockets><Socket nodeId="7" itemId="1"/></Sockets><Overrides><AttributeOverride strNodes="3" dexNodes=""/></Overrides></Spec></Tree>
            <Items><Item id="1">Rarity: MAGIC
            Ruby</Item></Items><Config activeConfigSet="2"><ConfigSet id="1"><Input name="old" boolean="true"/></ConfigSet>
            <ConfigSet id="2"><Input name="enemyIsBoss" string="Uber"/><Placeholder name="enemyLevel" number="82"/>
            <CustomModifierBlock enabled="true">+1 to Strength</CustomModifierBlock></ConfigSet></Config></PathOfBuilding2>"#;
        let character = Character::from_xml(xml).unwrap();
        assert_eq!(character.jewels, BTreeMap::from([(7, "Rarity: MAGIC\nRuby".to_string())]));
        let setup: Vec<&str> = character.setup.iter().map(String::as_str).collect();
        let expected = [
            "AttributeOverride strNodes=3",
            "Config enemyIsBoss=Uber",
            "Config mods=+1 to Strength",
            "Skill Spark: Spark count=2",
            "Skill Spark: enabled=false",
        ];
        assert_eq!(setup, expected);
    }

    #[test]
    fn only_the_groups_in_use_count() {
        let skill = |name: &str, extra: &str| format!(r#"<Skill {extra}><Gem nameSpec="{name}"/></Skill>"#);
        let (old, gone, main) = (skill("Old", ""), skill("Gone", r#"removed="true""#), skill("Spark", ""));
        let sets = format!(r#"<SkillSet id="1">{old}</SkillSet><SkillSet id="2">{gone}{main}</SkillSet>"#);
        let xml = format!(r#"<P><Build mainSocketGroup="1"/><Skills activeSkillSet="2">{sets}</Skills></P>"#);
        let character = Character::from_xml(&xml).unwrap();
        assert_eq!((character.groups.len(), character.main_gems().unwrap()[0].name.as_str()), (1, "Spark"));
    }

    #[test]
    fn an_empty_tag_ends_where_it_starts() {
        let xml = r#"<P><Build mainSocketGroup="2"/><Skills activeSkillSet="1"><SkillSet id="1"><Skill enabled="true"/>
            <Skill><Gem nameSpec="Spark"/></Skill><Skill><Gem nameSpec="Ice Nova"/></Skill></SkillSet><SkillSet id="2"/></Skills>
            <Items activeItemSet="2"><Item id="1">Rarity: MAGIC
            Ruby</Item><Item id="2"/><ItemSet id="1"><Slot name="Belt" itemId="1"/></ItemSet><ItemSet id="2"/><Slot name="Boots" itemId="1"/></Items>
            <Config activeConfigSet="2"><ConfigSet id="1"/><Input name="here" boolean="true"/><ConfigSet id="2"/></Config><Config/>
            <Calcs><Input name="skill_number" number="1"/></Calcs></P>"#;
        let character = Character::from_xml(xml).unwrap();
        assert_eq!((character.groups.len(), character.main_gems().unwrap()[0].name.as_str()), (3, "Spark"));
        assert!(character.gear.is_empty(), "{:?}", character.gear);
        assert_eq!(character.setup, BTreeSet::from(["Config here=true".to_string()]));
    }

    #[test]
    fn half_a_save_is_waited_for_and_then_refused() {
        let file = std::env::temp_dir().join(format!("exileway-half-{}.xml", std::process::id()));
        let whole = "<PathOfBuilding2><Build level=\"9\" className=\"Invocação\"/></PathOfBuilding2>";
        let cut = whole.find('ç').unwrap() + 1;
        for half in [&b""[..], &whole.as_bytes()[..cut]] {
            std::fs::write(&file, half).unwrap();
            assert!(matches!(Character::load(&file), Err(Error::UnfinishedBuild { .. })));
        }
        std::thread::scope(|scope| {
            scope.spawn(|| {
                sleep(PAUSE / 2);
                std::fs::write(&file, whole).unwrap();
            });
            assert_eq!(Character::load(&file).unwrap().level, 9);
        });
        std::fs::remove_file(&file).unwrap();
    }

    #[test]
    fn gems_use_the_paste_format() {
        let gems = [Gem { name: "Execute II".into(), level: 1, quality: 0 }];
        assert_eq!(paste_format(&gems), "Execute II 1/0  1");
    }
}
