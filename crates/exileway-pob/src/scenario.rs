use crate::{paste_format, Character, Gem, Result};
use serde_json::{json, Map, Value};

/// A "what if": changes applied together on top of the character.
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct Scenario {
    /// Mod lines added to the character.
    pub mods: Vec<String>,
    /// Slot and text of each replaced item.
    pub items: Vec<(String, String)>,
    /// Level of the main skill gem.
    pub gem_level: Option<u32>,
    /// Character level.
    pub level: Option<u32>,
    /// Support to take out of the main skill and the one to put in.
    pub swap: Option<(String, String)>,
}

impl Scenario {
    /// The engine job for this scenario.
    ///
    /// # Errors
    ///
    /// Fails when the scenario changes gems and the build has no main skill.
    pub fn to_job(&self, name: &str, character: &Character) -> Result<Value> {
        let mut job = Map::new();
        job.insert("name".into(), json!(name));
        if !self.mods.is_empty() {
            job.insert("mods".into(), json!(self.mods.join("\n")));
        }
        if !self.items.is_empty() {
            let items: Map<String, Value> = self.items.iter().map(|(slot, text)| (slot.clone(), json!(text))).collect();
            job.insert("items".into(), Value::Object(items));
        }
        if let Some(level) = self.level {
            job.insert("level".into(), json!(level));
        }
        if self.gem_level.is_some() || self.swap.is_some() {
            job.insert("skill".into(), json!(paste_format(&self.gems(character.main_gems()?))));
        }
        Ok(Value::Object(job))
    }

    fn gems(&self, gems: &[Gem]) -> Vec<Gem> {
        let mut gems = gems.to_vec();
        if let (Some(level), Some(skill)) = (self.gem_level, gems.first_mut()) {
            skill.level = level;
        }
        if let Some((from, to)) = &self.swap {
            gems.iter_mut().skip(1).filter(|g| g.name == *from).for_each(|g| g.name.clone_from(to));
        }
        gems
    }
}
