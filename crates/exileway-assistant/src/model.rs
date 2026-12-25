use crate::Agent;
use serde::Serialize;
use serde_json::Value;
use std::path::PathBuf;
use std::str::FromStr;
use std::{env, fmt, fs};

const MAX_LENGTH: usize = 64;
/// Aliases that always point to the newest version of each Claude model.
const CLAUDE: [(&str, &str); 4] = [("haiku", "Haiku"), ("sonnet", "Sonnet"), ("opus", "Opus"), ("fable", "Fable")];

/// Name of a model, safe to be an argument of the agent.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Model(String);

/// Not the name of a model.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("invalid model: {0}")]
pub struct InvalidModel(pub String);

impl fmt::Display for Model {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl FromStr for Model {
    type Err = InvalidModel;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        let fits = text.len() <= MAX_LENGTH
            && text.starts_with(|c: char| c.is_ascii_alphanumeric())
            && text.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '.' | '_'));
        fits.then(|| Model(text.into())).ok_or_else(|| InvalidModel(text.into()))
    }
}

/// A model that the player can pick.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ModelChoice {
    /// What the agent receives.
    pub id: String,
    /// What the player reads.
    pub name: String,
}

/// Models of an agent, the lightest first for Claude; Codex keeps its own list on disk.
pub(crate) fn models(agent: Agent) -> Vec<ModelChoice> {
    match agent {
        Agent::Claude => CLAUDE.map(|(id, name)| ModelChoice { id: id.into(), name: name.into() }).into(),
        Agent::Codex => codex_cache().and_then(|file| fs::read(file).ok()).map(|text| listed(&text)).unwrap_or_default(),
    }
}

fn codex_cache() -> Option<PathBuf> {
    let home = env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(|h| PathBuf::from(h).join(".codex"));
    env::var_os("CODEX_HOME").map(PathBuf::from).or(home).map(|dir| dir.join("models_cache.json"))
}

fn listed(text: &[u8]) -> Vec<ModelChoice> {
    let cache: Value = serde_json::from_slice(text).unwrap_or_default();
    let choice = |m: &Value| {
        let id = m["slug"].as_str().filter(|id| m["visibility"] == "list" && id.parse::<Model>().is_ok())?;
        Some(ModelChoice { id: id.into(), name: m["display_name"].as_str().unwrap_or(id).into() })
    };
    cache["models"].as_array().into_iter().flatten().filter_map(choice).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_model_cannot_carry_another_argument() {
        assert!("gpt-5.6-luna".parse::<Model>().is_ok());
        for bad in ["", "--dangerous", "a b", "x\"y", "opus;rm"] {
            assert!(bad.parse::<Model>().is_err(), "{bad}");
        }
    }

    #[test]
    fn hidden_models_stay_out() {
        let cache = br#"{"models":[{"slug":"a","display_name":"A","visibility":"list"},{"slug":"b","visibility":"hide"}]}"#;
        assert_eq!(listed(cache), [ModelChoice { id: "a".into(), name: "A".into() }]);
        assert!(listed(b"not json").is_empty());
    }
}
