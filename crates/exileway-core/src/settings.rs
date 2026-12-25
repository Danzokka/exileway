use crate::root::{read_json, write_atomic};
use crate::{Result, Root};
use serde::{Deserialize, Serialize};

const FILE: &str = "settings.json";
/// Shortcut that measures an item until the player picks another one.
pub const DEFAULT_CAPTURE_KEY: &str = "Alt+KeyX";

/// Shortcut that suggests a craft until the player picks another one.
pub const DEFAULT_CRAFT_KEY: &str = "Alt+KeyC";

/// Choices of the player; empty means "decide from what is on the machine".
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Settings {
    /// Build in use.
    pub build: Option<String>,
    /// Identifier of the followed planner build.
    pub plan: Option<String>,
    /// Character name.
    pub character: Option<String>,
    /// Assistant agent.
    pub agent: Option<String>,
    /// Shortcut that measures the item under the cursor; an empty text turns it off.
    pub capture_key: Option<String>,
    /// Shortcut that suggests how to craft the item under the cursor; an empty text turns it off.
    pub craft_key: Option<String>,
    /// Shortcut that reads the stash tab from one picture of the game; off until the player turns it on.
    pub tab_key: Option<String>,
}

impl Settings {
    /// Reads the saved choices, or the defaults when there are none.
    pub fn load(root: &Root) -> Self {
        read_json(&root.as_path().join(FILE)).unwrap_or_default()
    }

    /// Saves the choices.
    ///
    /// # Errors
    ///
    /// Fails when the file cannot be written.
    pub fn save(&self, root: &Root) -> Result<()> {
        write_atomic(&root.as_path().join(FILE), format!("{:#}\n", serde_json::json!(self)).as_bytes())
    }

    /// Shortcut in effect; empty when it is off.
    pub fn capture_key(&self) -> &str {
        self.capture_key.as_deref().unwrap_or(DEFAULT_CAPTURE_KEY)
    }

    /// Craft shortcut in effect; empty when it is off.
    pub fn craft_key(&self) -> &str {
        self.craft_key.as_deref().unwrap_or(DEFAULT_CRAFT_KEY)
    }

    /// Stash tab shortcut in effect; empty when it is off.
    pub fn tab_key(&self) -> &str {
        self.tab_key.as_deref().unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_settings_saved_before_the_capture_key() {
        let old: Settings = serde_json::from_str(r#"{ "build": "Mine", "plan": null }"#).unwrap();
        assert_eq!((old.build.as_deref(), old.capture_key(), old.craft_key()), (Some("Mine"), DEFAULT_CAPTURE_KEY, DEFAULT_CRAFT_KEY));
        assert_eq!(Settings { capture_key: Some(String::new()), ..old }.capture_key(), "");
    }
}
