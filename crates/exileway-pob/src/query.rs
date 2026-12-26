use serde::{Deserialize, Serialize};
use std::fmt;
use std::str::FromStr;

/// A text that is not one of the accepted values.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("unknown {what}: {value}")]
pub struct UnknownValue {
    what: &'static str,
    value: String,
}

/// What an upgrade should improve.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Goal {
    /// DPS only.
    Damage,
    /// Effective life only.
    Defence,
    /// Both with the same weight.
    #[default]
    Balanced,
}

impl Goal {
    /// Every goal.
    pub const ALL: [Goal; 3] = [Goal::Damage, Goal::Defence, Goal::Balanced];

    /// Name used by the engine and on the command line.
    pub fn as_str(self) -> &'static str {
        match self {
            Goal::Damage => "damage",
            Goal::Defence => "defence",
            Goal::Balanced => "balanced",
        }
    }
}

impl fmt::Display for Goal {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for Goal {
    type Err = UnknownValue;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        Goal::ALL.into_iter().find(|g| g.as_str() == text).ok_or_else(|| UnknownValue { what: "goal", value: text.into() })
    }
}

/// Kind of entry in the Path of Building database.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum LookupKind {
    /// Active skill gem.
    Skill,
    /// Support gem.
    Support,
    /// Unique item.
    Unique,
    /// Notable or keystone of the passive tree.
    Passive,
}

impl LookupKind {
    /// Every kind.
    pub const ALL: [LookupKind; 4] = [LookupKind::Skill, LookupKind::Support, LookupKind::Unique, LookupKind::Passive];

    /// Name used by the engine and on the command line.
    pub fn as_str(self) -> &'static str {
        match self {
            LookupKind::Skill => "skill",
            LookupKind::Support => "support",
            LookupKind::Unique => "unique",
            LookupKind::Passive => "passive",
        }
    }
}

impl fmt::Display for LookupKind {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

impl FromStr for LookupKind {
    type Err = UnknownValue;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        LookupKind::ALL.into_iter().find(|k| k.as_str() == text).ok_or_else(|| UnknownValue { what: "kind", value: text.into() })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn text_and_serde_agree() {
        for goal in Goal::ALL {
            assert_eq!(goal.to_string().parse(), Ok(goal));
            assert_eq!(serde_json::to_value(goal).unwrap(), goal.as_str());
        }
        for kind in LookupKind::ALL {
            assert_eq!(kind.to_string().parse(), Ok(kind));
            assert_eq!(serde_json::to_value(kind).unwrap(), kind.as_str());
        }
        assert_eq!("speed".parse::<Goal>().unwrap_err().to_string(), "unknown goal: speed");
    }
}
