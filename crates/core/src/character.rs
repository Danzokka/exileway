use anyhow::{Context, Result};
use quick_xml::events::Event;
use quick_xml::Reader;
use serde::Serialize;
use std::collections::{BTreeMap, HashMap};
use std::path::Path;

#[derive(Debug, Clone, Serialize)]
pub struct Gem {
    pub name: String,
    pub level: u32,
    pub quality: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct Group {
    pub slot: Option<String>,
    pub gems: Vec<Gem>,
}

/// O que o PoB salvou do personagem: classe, nível, itens do set ativo e grupos de gemas.
#[derive(Debug, Clone, Serialize)]
pub struct Character {
    pub class: String,
    pub ascendancy: String,
    pub level: u32,
    pub league: Option<String>,
    pub nodes: Vec<u32>,
    pub main_group: usize,
    pub gear: BTreeMap<String, String>,
    pub groups: Vec<Group>,
}

impl Character {
    pub fn load(path: &Path) -> Result<Self> {
        let xml = std::fs::read_to_string(path).with_context(|| format!("lendo {}", path.display()))?;
        let mut reader = Reader::from_str(&xml);
        let (mut class, mut ascendancy, mut level, mut main_group) = (String::new(), String::new(), 1, 1);
        let (mut league, mut nodes) = (None, Vec::new());
        let mut items: HashMap<String, String> = HashMap::new();
        let mut slots: Vec<(String, String, String)> = Vec::new();
        let mut groups = Vec::new();
        let (mut active_set, mut set) = (String::from("1"), String::new());
        let mut item: Option<String> = None;
        let mut group: Option<Group> = None;
        loop {
            match reader.read_event()? {
                Event::Start(e) | Event::Empty(e) => {
                    let a = attrs(&e)?;
                    match e.name().into_inner() {
                        "Build" => {
                            class = a.get("className").cloned().unwrap_or_default();
                            ascendancy = a.get("ascendClassName").cloned().unwrap_or_default();
                            level = a.get("level").and_then(|v| v.parse().ok()).unwrap_or(1);
                            main_group = a.get("mainSocketGroup").and_then(|v| v.parse().ok()).unwrap_or(1);
                        }
                        "Import" => league = a.get("lastLeague").filter(|l| !l.is_empty()).cloned(),
                        "Spec" if nodes.is_empty() => {
                            nodes = a.get("nodes").into_iter().flat_map(|n| n.split(',')).filter_map(|n| n.parse().ok()).collect();
                        }
                        "Items" => active_set = a.get("activeItemSet").cloned().unwrap_or_else(|| "1".into()),
                        "Item" => item = a.get("id").cloned(),
                        "ItemSet" => set = a.get("id").cloned().unwrap_or_default(),
                        "Slot" if !set.is_empty() => {
                            if let (Some(name), Some(id)) = (a.get("name"), a.get("itemId")) {
                                slots.push((set.clone(), name.clone(), id.clone()));
                            }
                        }
                        "Skill" => group = Some(Group { slot: a.get("slot").cloned(), gems: Vec::new() }),
                        "Gem" => {
                            if let (Some(g), Some(name)) = (group.as_mut(), a.get("nameSpec").filter(|n| !n.is_empty())) {
                                g.gems.push(Gem {
                                    name: name.clone(),
                                    level: a.get("level").and_then(|v| v.parse().ok()).unwrap_or(1),
                                    quality: a.get("quality").and_then(|v| v.parse().ok()).unwrap_or(0),
                                });
                            }
                        }
                        _ => {}
                    }
                }
                Event::Text(t) => {
                    if let Some(id) = &item {
                        items.entry(id.clone()).or_default().push_str(&quick_xml::escape::unescape(&t)?);
                    }
                }
                Event::GeneralRef(r) => {
                    if let Some(id) = &item {
                        let entity = format!("&{};", &*r);
                        items.entry(id.clone()).or_default().push_str(&quick_xml::escape::unescape(&entity)?);
                    }
                }
                Event::End(e) => match e.name().into_inner() {
                    "Item" => item = None,
                    "ItemSet" => set.clear(),
                    "Skill" => groups.extend(group.take()),
                    _ => {}
                },
                Event::Eof => break,
                _ => {}
            }
        }
        let gear = slots
            .into_iter()
            .filter(|(s, _, id)| *s == active_set && id != "0")
            .filter_map(|(_, slot, id)| items.get(&id).map(|text| (slot, clean(text))))
            .collect();
        Ok(Character { class, ascendancy, level, league, nodes, main_group, gear, groups })
    }

    /// Só existe depois de conferir `groups`; quem carrega um build sem gemas não passa daqui.
    pub fn main(&self) -> &Group {
        &self.groups[self.main_group.saturating_sub(1).min(self.groups.len() - 1)]
    }
}

fn clean(text: &str) -> String {
    text.lines().map(str::trim).filter(|l| !l.is_empty()).collect::<Vec<_>>().join("\n")
}

fn attrs(e: &quick_xml::events::BytesStart) -> Result<HashMap<String, String>> {
    let mut out = HashMap::new();
    for a in e.attributes() {
        let a = a?;
        #[allow(deprecated)]
        let value = a.unescape_value()?.into_owned();
        out.insert(a.key.into_inner().to_string(), value);
    }
    Ok(out)
}

/// Linhas que o PoB aceita no PasteSocketGroup: "Nome nível/qualidade  1".
pub fn group_text(gems: &[Gem]) -> String {
    gems.iter().map(|g| format!("{} {}/{}  1", g.name, g.level, g.quality)).collect::<Vec<_>>().join("\n")
}
