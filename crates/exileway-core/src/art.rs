//! Icons of gems and items, downloaded once from poe2db.

use crate::root::write_atomic;
use exileway_trade::percent_encode;
use regex::Regex;
use serde_json::{json, Map, Value};
use std::collections::BTreeSet;
use std::fs;
use std::path::Path;
use std::time::Duration;

const PAGES: &str = "https://poe2db.tw/us/";
const CDN: &str = "https://cdn.poe2db.tw/image/";

/// Icons that the screens need.
#[derive(Debug, Default, Clone)]
pub struct Wanted {
    /// Gem names.
    pub gems: BTreeSet<String>,
    /// Name on the screen and its page on poe2db.
    pub items: BTreeSet<(String, String)>,
}

/// File of each icon by name, downloading what is missing; without network the icon is just left out.
pub fn resolve(ui: &Path, wanted: &Wanted) -> Value {
    let agent = ureq::Agent::new_with_config(
        ureq::Agent::config_builder().timeout_global(Some(Duration::from_secs(20))).user_agent("Mozilla/5.0").build(),
    );
    let folder = |kind: &str, names: Vec<(&str, &str)>, pattern: &str| {
        let art = Regex::new(&format!(r#"cdn\.poe2db\.tw/image/({pattern}[^"']+?\.webp)"#)).expect("fixed pattern");
        let mut out = Map::new();
        for (name, page) in names {
            let file = file_of(ui, kind, name, page);
            let path = ui.join(&file);
            if path.exists() || download(&agent, page, &art, &path).is_some() {
                out.insert(name.into(), json!(file));
            }
        }
        Value::Object(out)
    };
    let gems = folder("gems", wanted.gems.iter().map(|g| (g.as_str(), g.as_str())).collect(), "Art/2D(?:Art/SkillIcons|Items/Gems)/");
    let items = folder("items", wanted.items.iter().map(|(n, p)| (n.as_str(), p.as_str())).collect(), "Art/2DItems/");
    json!({ "gems": gems, "items": items })
}

/// O ícone fica com o nome da página: cada raro tem um nome, e a mesma arte seria baixada de novo. Os que já estão pelo nome valem.
fn file_of(ui: &Path, kind: &str, name: &str, page: &str) -> String {
    let file = |name: &str| format!("img/{kind}/{}.webp", slug(name));
    let known = file(name);
    if ui.join(&known).exists() {
        known
    } else {
        file(page)
    }
}

/// File of an item icon that was already downloaded.
pub fn cached_item(ui: &Path, name: &str) -> Option<String> {
    let file = format!("img/items/{}.webp", slug(name));
    ui.join(&file).exists().then_some(file)
}

fn download(agent: &ureq::Agent, page: &str, art: &Regex, path: &Path) -> Option<()> {
    let url = format!("{PAGES}{}", percent_encode(&page_name(page)));
    let html = agent.get(&url).call().ok()?.body_mut().read_to_string().ok()?;
    let image = art.captures(&html)?.get(1)?.as_str().to_string();
    let bytes = agent.get(&format!("{CDN}{image}")).call().ok()?.body_mut().read_to_vec().ok()?;
    fs::create_dir_all(path.parent()?).ok()?;
    write_atomic(path, &bytes).ok()
}

/// poe2db leaves apostrophes out of its addresses.
fn page_name(name: &str) -> String {
    name.replace(' ', "_").replace('\'', "")
}

fn slug(name: &str) -> String {
    let dashed: String = name.chars().map(|c| if c.is_ascii_alphanumeric() { c.to_ascii_lowercase() } else { '-' }).collect();
    dashed.split('-').filter(|p| !p.is_empty()).collect::<Vec<_>>().join("-")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slug_matches_the_files_on_disk() {
        assert_eq!(slug("Dominus' Grasp"), "dominus-grasp");
        assert_eq!(percent_encode(&page_name("Coward's Légacy")), "Cowards_L%C3%A9gacy");
    }

    #[test]
    fn rares_of_one_base_share_the_icon_and_old_icons_stay() {
        let ui = std::env::temp_dir().join(format!("exileway-art-{}", std::process::id()));
        let of = |name: &str| file_of(&ui, "items", name, "Gold Ring");
        assert_eq!((of("Doom Loop"), of("Rift Band")), ("img/items/gold-ring.webp".into(), "img/items/gold-ring.webp".into()));
        fs::create_dir_all(ui.join("img/items")).unwrap();
        fs::write(ui.join("img/items/doom-loop.webp"), "old").unwrap();
        assert_eq!(of("Doom Loop"), "img/items/doom-loop.webp");
        fs::remove_dir_all(ui).unwrap();
    }
}
