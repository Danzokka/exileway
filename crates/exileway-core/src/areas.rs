//! Nome e tipo de cada área do jogo, lidos dos dados do Path of Building.

use serde::Serialize;
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

pub(crate) const FILE: &str = "vendor/pob/src/Data/WorldAreas.lua";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Kind {
    Map,
    Hideout,
    /// Cidade, campanha e o resto.
    Other,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub(crate) struct Place {
    pub(crate) name: String,
    pub(crate) kind: Kind,
}

impl Place {
    /// Área que o Path of Building ainda não conhece, como a de um patch novo.
    pub(crate) fn guess(id: &str) -> Self {
        let bare = id.strip_prefix("Map").unwrap_or(id).split('_').find(|part| !part.is_empty()).unwrap_or(id);
        let mut name = String::new();
        for letter in bare.chars() {
            if letter.is_uppercase() && name.ends_with(|last: char| last.is_lowercase()) {
                name.push(' ');
            }
            name.push(letter);
        }
        Place { name, kind: kind_of(id, id.starts_with("Map")) }
    }
}

/// O Path of Building não marca o hideout da pessoa como hideout; os `MapHideout` são mapas que liberam um.
fn kind_of(id: &str, is_map: bool) -> Kind {
    if is_map {
        Kind::Map
    } else if id.contains("Hideout") && !id.starts_with("Map") {
        Kind::Hideout
    } else {
        Kind::Other
    }
}

/// Sem o arquivo a lista fica vazia, e o nome sai do identificador.
pub(crate) fn load(file: &Path) -> BTreeMap<String, Place> {
    read(&fs::read_to_string(file).unwrap_or_default())
}

fn read(text: &str) -> BTreeMap<String, Place> {
    let blocks = text.split("worldAreas[\"").skip(1);
    let place = |block: &str| {
        let (id, body) = block.split_once("\"]")?;
        let name = body.lines().find_map(|line| line.trim().strip_prefix("baseName = \"")?.strip_suffix("\","))?;
        Some((id.to_string(), Place { name: name.into(), kind: kind_of(id, body.contains("isMap = true")) }))
    };
    blocks.filter_map(place).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn area(id: &str, name: &str, is_map: bool) -> String {
        format!("worldAreas[\"{id}\"] = {{\n\tname = \"{name} (Act 1)\",\n\tbaseName = \"{name}\",\n\tisMap = {is_map},\n\tisHideout = false,\n}}\n")
    }

    #[test]
    fn names_and_kinds_come_from_the_data_or_from_the_identifier() {
        let known = read(
            &[
                area("MapCabaret", "Seepage", true),
                area("PersonalHideout", "Your Hideout", false),
                area("G1_town", "Clearfell Encampment", false),
            ]
            .concat(),
        );
        let kinds: Vec<_> = known.values().map(|place| (place.name.as_str(), place.kind)).collect();
        assert_eq!(kinds, [("Clearfell Encampment", Kind::Other), ("Seepage", Kind::Map), ("Your Hideout", Kind::Hideout)]);
        let guess = |id| Some(Place::guess(id)).map(|place| (place.name, place.kind)).unwrap();
        assert_eq!(guess("MapNewPlace_NoBoss"), ("New Place".into(), Kind::Map));
        assert_eq!(guess("HideoutNew"), ("Hideout New".into(), Kind::Hideout));
        assert_eq!(guess("G9_1"), ("G9".into(), Kind::Other));
    }
}
