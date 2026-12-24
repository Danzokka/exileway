use crate::{Error, Result};
use quick_xml::escape::unescape;
use quick_xml::events::{BytesStart, Event};
use quick_xml::Reader;
use serde::Serialize;
use std::collections::{BTreeMap, HashMap};
use std::fmt;
use std::path::Path;

type Attributes = HashMap<String, String>;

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
}

impl Character {
    /// Reads a build file.
    ///
    /// # Errors
    ///
    /// Fails when the file cannot be read or is not valid XML.
    pub fn load(path: &Path) -> Result<Self> {
        let xml = std::fs::read_to_string(path).map_err(|source| Error::ReadBuild { path: path.into(), source })?;
        Self::from_xml(&xml)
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
                Event::Start(e) | Event::Empty(e) => parser.open(e.name().into_inner(), &attributes(&e)?),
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

struct Parser {
    character: Character,
    items: HashMap<String, String>,
    slots: Vec<(String, String, String)>,
    active_set: String,
    set: String,
    item: Option<String>,
    group: Option<Group>,
}

impl Parser {
    fn new() -> Self {
        Parser {
            character: Character { level: 1, main_group: 1, ..Character::default() },
            items: HashMap::new(),
            slots: Vec::new(),
            active_set: "1".into(),
            set: String::new(),
            item: None,
            group: None,
        }
    }

    fn open(&mut self, tag: &str, a: &Attributes) {
        let character = &mut self.character;
        match tag {
            "Build" => {
                character.class = a.get("className").cloned().unwrap_or_default();
                character.ascendancy = a.get("ascendClassName").cloned().unwrap_or_default();
                character.level = number(a, "level").unwrap_or(1);
                character.main_group = number(a, "mainSocketGroup").unwrap_or(1) as usize;
            }
            "Import" => character.league = a.get("lastLeague").filter(|l| !l.is_empty()).cloned(),
            "Spec" if character.nodes.is_empty() => {
                character.nodes = a.get("nodes").into_iter().flat_map(|n| n.split(',')).filter_map(|n| n.parse().ok()).collect();
            }
            "Items" => self.active_set = a.get("activeItemSet").cloned().unwrap_or_else(|| "1".into()),
            "Item" => self.item = a.get("id").cloned(),
            "ItemSet" => self.set = a.get("id").cloned().unwrap_or_default(),
            "Slot" if !self.set.is_empty() => {
                if let (Some(name), Some(id)) = (a.get("name"), a.get("itemId")) {
                    self.slots.push((self.set.clone(), name.clone(), id.clone()));
                }
            }
            "Skill" => self.group = Some(Group { slot: a.get("slot").cloned(), gems: Vec::new() }),
            "Gem" => {
                if let (Some(group), Some(name)) = (self.group.as_mut(), a.get("nameSpec").filter(|n| !n.is_empty())) {
                    let (level, quality) = (number(a, "level").unwrap_or(1), number(a, "quality").unwrap_or(0));
                    group.gems.push(Gem { name: name.clone(), level, quality });
                }
            }
            _ => {}
        }
    }

    fn text(&mut self, text: &str) {
        if let Some(id) = &self.item {
            self.items.entry(id.clone()).or_default().push_str(text);
        }
    }

    fn close(&mut self, tag: &str) {
        match tag {
            "Item" => self.item = None,
            "ItemSet" => self.set.clear(),
            "Skill" => self.character.groups.extend(self.group.take()),
            _ => {}
        }
    }

    fn finish(self) -> Character {
        let gear = self
            .slots
            .into_iter()
            .filter(|(set, _, id)| *set == self.active_set && id != "0")
            .filter_map(|(_, slot, id)| Some((slot, trim_lines(self.items.get(&id)?))))
            .collect();
        Character { gear, ..self.character }
    }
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
    fn gems_use_the_paste_format() {
        let gems = [Gem { name: "Execute II".into(), level: 1, quality: 0 }];
        assert_eq!(paste_format(&gems), "Execute II 1/0  1");
    }
}
