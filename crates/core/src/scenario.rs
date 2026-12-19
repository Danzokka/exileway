use crate::character::{group_text, Character, Gem};
use serde::Deserialize;
use serde_json::{json, Map, Value};

/// Um "e se": mods somados, itens trocados, nível da gema principal, nível do personagem e troca de suporte.
#[derive(Debug, Default, Clone, Deserialize)]
pub struct Scenario {
    #[serde(default)]
    pub mods: Vec<String>,
    #[serde(default)]
    pub items: Vec<(String, String)>,
    pub gem_level: Option<u32>,
    pub level: Option<u32>,
    pub swap: Option<(String, String)>,
}

impl Scenario {
    pub fn job(&self, name: &str, ch: &Character) -> Value {
        let mut job = Map::new();
        job.insert("name".into(), json!(name));
        if !self.mods.is_empty() {
            job.insert("mods".into(), json!(self.mods.join("\n")));
        }
        if !self.items.is_empty() {
            let items: Map<String, Value> = self.items.iter().map(|(s, t)| (s.clone(), json!(t))).collect();
            job.insert("items".into(), Value::Object(items));
        }
        if let Some(level) = self.level {
            job.insert("level".into(), json!(level));
        }
        if self.gem_level.is_some() || self.swap.is_some() {
            let gems: Vec<Gem> = ch
                .main()
                .gems
                .iter()
                .enumerate()
                .map(|(i, g)| match (i, &self.swap, self.gem_level) {
                    (0, _, Some(lv)) => Gem { level: lv, ..g.clone() },
                    (i, Some((from, to)), _) if i > 0 && &g.name == from => Gem { name: to.clone(), ..g.clone() },
                    _ => g.clone(),
                })
                .collect();
            job.insert("skill".into(), json!(group_text(&gems)));
        }
        Value::Object(job)
    }
}
