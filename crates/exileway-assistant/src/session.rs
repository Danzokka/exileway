use serde::Serialize;
use std::fmt;
use std::str::FromStr;

const MAX_LENGTH: usize = 64;

/// A conversation identifier that is safe on a command line: Claude Code and Codex use UUIDs.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize)]
#[serde(transparent)]
pub struct SessionId(String);

/// The text is not a conversation identifier.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("invalid conversation identifier")]
pub struct InvalidSessionId;

impl SessionId {
    /// The identifier as text.
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl fmt::Display for SessionId {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl FromStr for SessionId {
    type Err = InvalidSessionId;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        let allowed = text.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
        let valid = allowed && !text.is_empty() && !text.starts_with('-') && text.len() <= MAX_LENGTH;
        valid.then(|| SessionId(text.into())).ok_or(InvalidSessionId)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn flags_and_paths_are_refused() {
        for bad in ["", "-", "--flag", "--dangerously-skip-permissions", "a b", "../x", "a=b", "é"] {
            assert_eq!(bad.parse::<SessionId>(), Err(InvalidSessionId), "{bad}");
        }
        assert!("a".repeat(MAX_LENGTH + 1).parse::<SessionId>().is_err());
        let uuid = "019a0b1c-2d3e-7f40-8a5b-6c7d8e9f0a1b";
        assert_eq!(uuid.parse::<SessionId>().unwrap().as_str(), uuid);
    }
}
