//! Notes about what Path of Building does not calculate. Each one applies to any character that meets its condition.

use exileway_pob::Character;
use exileway_trade::search_link;
use serde::Deserialize;
use serde_json::{json, Map, Value};

/// What a note asks of the character; every field it has must hold.
#[derive(Debug, Default, Clone, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub(crate) struct Condition {
    /// Name of the main skill.
    skill: Option<String>,
    /// A socketed gem.
    gem: Option<String>,
    /// Part of a line of an equipped item.
    #[serde(rename = "mod")]
    modifier: Option<String>,
    ascendancy: Option<String>,
    /// A passive that is one point away.
    beside: Option<u32>,
    /// The support that the advice is about.
    support: Option<String>,
}

/// A hand-written note.
#[derive(Debug, Clone, Deserialize)]
pub(crate) struct Note {
    when: Condition,
    /// The note goes away when this also holds.
    unless: Option<Condition>,
    /// Address of what proves the note; without it, the screens say that there is no source.
    source: Option<String>,
    /// Version of the game the note was checked on.
    patch: Option<String>,
    #[serde(flatten)]
    content: Map<String, Value>,
}

/// Content of `notes.json`.
#[derive(Debug, Default, Deserialize)]
pub(crate) struct Notes {
    /// Supports whose gain depends on something that Path of Building takes for granted.
    pub(crate) caveats: Vec<Note>,
    pub(crate) actions: Vec<Note>,
    /// Skills that should stay on until something else is done.
    pub(crate) keep: Vec<Note>,
    /// What to know about a support that enters or leaves.
    pub(crate) swap: Vec<Note>,
    /// Supports that never leave in a suggested swap.
    pub(crate) utility: Vec<String>,
    /// Base of the uniques that Path of Building does not have yet.
    pub(crate) unique_bases: Map<String, Value>,
}

/// The character as the conditions see it.
#[derive(Debug, Clone, Copy)]
pub(crate) struct Subject<'a> {
    pub(crate) character: &'a Character,
    pub(crate) skill: &'a str,
    /// Links between passives, from `tree.json`.
    pub(crate) edges: &'a Value,
}

impl Subject<'_> {
    pub(crate) fn has_gem(&self, name: &str) -> bool {
        self.character.groups.iter().any(|g| g.gems.iter().any(|x| x.name == name))
    }

    fn is_beside(&self, node: u32) -> bool {
        let mine = |id: u32| self.character.nodes.contains(&id);
        let ends = |edge: &Value| Some((u32::try_from(edge[0].as_u64()?).ok()?, u32::try_from(edge[1].as_u64()?).ok()?));
        let mut edges = self.edges.as_array().into_iter().flatten().filter_map(ends);
        !mine(node) && edges.any(|(a, b)| (a == node && mine(b)) || (b == node && mine(a)))
    }

    fn meets(&self, wanted: &Condition) -> bool {
        wanted.skill.as_ref().is_none_or(|s| s == self.skill)
            && wanted.gem.as_ref().is_none_or(|g| self.has_gem(g))
            && wanted.modifier.as_ref().is_none_or(|m| self.character.gear.values().any(|item| item.contains(m)))
            && wanted.ascendancy.as_ref().is_none_or(|a| *a == self.character.ascendancy)
            && wanted.beside.is_none_or(|n| self.is_beside(n))
    }

    pub(crate) fn applies(&self, note: &Note) -> bool {
        self.meets(&note.when) && !note.unless.as_ref().is_some_and(|c| self.meets(c))
    }
}

impl Note {
    pub(crate) fn is_about_gem(&self, name: &str) -> bool {
        self.when.gem.as_deref() == Some(name)
    }

    pub(crate) fn is_about_support(&self, name: &str) -> bool {
        self.when.support.as_deref() == Some(name)
    }

    pub(crate) fn get(&self, key: &str) -> &Value {
        self.content.get(key).unwrap_or(&Value::Null)
    }

    /// The note as the screens show it; `unchecked` when it was written for another version of the game.
    pub(crate) fn shown(&self, patch: &str) -> Value {
        let mut shown = self.content.clone();
        shown.insert("source".into(), json!(self.source));
        shown.insert("patch".into(), json!(self.patch));
        shown.insert("unchecked".into(), json!(self.patch.as_deref() != Some(patch)));
        Value::Object(shown)
    }

    /// Link of the search that the note asks for, limited to what the character can wear.
    pub(crate) fn link(&self, league: &str, wearable: Value) -> Option<String> {
        let mut query = self.content.get("search")?.clone();
        query["filters"]["req_filters"]["filters"] = wearable;
        Some(search_link(league, &query))
    }
}

impl Notes {
    /// The caveats that apply to this character, by support name.
    pub(crate) fn caveats_for(&self, subject: &Subject<'_>, patch: &str) -> Map<String, Value> {
        let named = |note: &&Note| subject.applies(note);
        self.caveats.iter().filter(named).filter_map(|n| Some((n.when.support.clone()?, n.shown(patch)))).collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use exileway_pob::{Gem, Group};

    fn character(gems: &[&str]) -> Character {
        let gems = gems.iter().map(|name| Gem { name: (*name).into(), level: 1, quality: 0 }).collect();
        Character { groups: vec![Group { slot: None, gems }], nodes: vec![10], ..Character::default() }
    }

    fn note(when: Value, unless: Value) -> Note {
        serde_json::from_value(json!({ "when": when, "unless": unless, "patch": "1.0", "why": "x" })).unwrap()
    }

    #[test]
    fn a_note_needs_its_whole_condition() {
        let (character, edges) = (character(&["Spark", "Heft"]), json!([[10, 11, 0], [11, 12, 0]]));
        let subject = Subject { character: &character, skill: "Spark", edges: &edges };
        let applies = |when: Value, unless: Value| subject.applies(&note(when, unless));
        assert!(applies(json!({ "skill": "Spark", "gem": "Heft" }), Value::Null));
        assert!(!applies(json!({ "skill": "Spark", "gem": "Clarity" }), Value::Null));
        assert!(!applies(json!({ "skill": "Heft" }), Value::Null));
        assert!(!applies(json!({ "skill": "Spark" }), json!({ "gem": "Heft" })));
        assert!(!applies(json!({ "ascendancy": "Lich" }), Value::Null));
        assert!(applies(json!({ "beside": 11 }), Value::Null));
        assert!(!applies(json!({ "beside": 12 }), Value::Null));
        assert!(!applies(json!({ "beside": 10 }), Value::Null));
    }

    #[test]
    fn a_note_from_another_patch_is_not_checked() {
        let old = note(json!({}), Value::Null);
        assert_eq!(old.shown("1.0")["unchecked"], false);
        assert_eq!(old.shown("1.1")["unchecked"], true);
    }

    #[test]
    fn every_note_in_the_app_has_a_condition_and_an_honest_source() {
        let notes: Notes = serde_json::from_str(include_str!("../../../../ui/notes.json")).unwrap();
        for note in notes.caveats.iter().chain(&notes.actions).chain(&notes.keep).chain(&notes.swap) {
            let when = &note.when;
            let named = [&when.skill, &when.gem, &when.modifier, &when.ascendancy, &when.support].into_iter().any(Option::is_some);
            assert!(named || when.beside.is_some(), "{note:?}");
            assert_eq!(note.source.is_some(), note.patch.is_some(), "{note:?}");
            assert!(note.source.as_ref().is_none_or(|s| s.starts_with("https://")), "{note:?}");
            assert!(note.get("why").is_string() && note.get("pt")["why"].is_string(), "{note:?}");
        }
    }
}
