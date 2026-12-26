use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fmt;
use std::io;
use std::path::PathBuf;

/// Result of an operation on the engine or on a build file.
pub type Result<T, E = Error> = std::result::Result<T, E>;

/// Why the engine or a build file could not be used.
#[derive(Debug, thiserror::Error)]
#[non_exhaustive]
pub enum Error {
    /// The LuaJIT process did not start.
    #[error("could not start the Path of Building engine: {0}")]
    Start(#[source] io::Error),
    /// The LuaJIT process ended before answering.
    #[error("the Path of Building engine stopped")]
    Stopped,
    /// The engine answered something that is not JSON.
    #[error("unexpected answer from the engine: {0}")]
    Protocol(#[from] serde_json::Error),
    /// Path of Building refused the request.
    #[error("{0}")]
    Rejected(Rejection),
    /// The build file could not be read.
    #[error("could not read {path}: {source}")]
    ReadBuild {
        /// File that failed.
        path: PathBuf,
        /// Cause.
        source: io::Error,
    },
    /// O arquivo do build não vai até o fim.
    #[error("{path} is cut in the middle: save the build again in Path of Building")]
    UnfinishedBuild {
        /// Arquivo pela metade.
        path: PathBuf,
    },
    /// The build file is not valid XML.
    #[error("invalid build file: {0}")]
    InvalidBuild(#[from] quick_xml::Error),
    /// The build has no gem in its main skill.
    #[error("the build has no gems in its main skill")]
    NoMainSkill,
}

impl Error {
    /// Stable identifier, for interfaces that translate the message.
    pub fn code(&self) -> &str {
        match self {
            Error::Start(_) => "engine_start_failed",
            Error::Stopped => "engine_stopped",
            Error::Protocol(_) => "engine_protocol",
            Error::Rejected(rejection) => &rejection.code,
            Error::ReadBuild { .. } => "build_unreadable",
            Error::UnfinishedBuild { .. } => "build_unfinished",
            Error::InvalidBuild(_) => "build_invalid",
            Error::NoMainSkill => "no_main_skill",
        }
    }

    /// Values that complete the message of [`Error::code`].
    pub fn params(&self) -> Value {
        match self {
            Error::Rejected(rejection) => rejection.params.clone(),
            Error::ReadBuild { path, .. } | Error::UnfinishedBuild { path } => json!({ "path": path }),
            _ => json!({}),
        }
    }
}

/// Refusal reported by `calc.lua`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Rejection {
    /// Stable identifier.
    pub code: String,
    /// Explanation in English.
    pub message: String,
    /// Values that complete the message.
    #[serde(default)]
    pub params: Value,
}

impl Rejection {
    /// The refusal inside an engine result, if there is one.
    pub fn from_result(result: &Value) -> Option<Self> {
        let error = result.get("error").filter(|e| !e.is_null())?;
        Some(Self::deserialize(error).unwrap_or_else(|_| Rejection {
            code: "engine_failed".into(),
            message: error.to_string(),
            params: Value::Null,
        }))
    }
}

impl fmt::Display for Rejection {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}
