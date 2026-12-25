use crate::{Agent, InvalidModel, InvalidSessionId, UnknownAgent};
use serde_json::{json, Value};
use std::io;

/// Result of an operation of the assistant.
pub type Result<T, E = Error> = std::result::Result<T, E>;

/// Why the assistant could not answer.
#[derive(Debug, thiserror::Error)]
#[non_exhaustive]
pub enum Error {
    /// The agent is not on this machine.
    #[error("{0} was not found on this machine")]
    NotInstalled(Agent),
    /// The agent did not start.
    #[error("could not start {agent}: {source}")]
    Start {
        /// Agent that failed.
        agent: Agent,
        /// Cause.
        source: io::Error,
    },
    /// Another question is being answered.
    #[error("still answering the previous question")]
    Busy,
    /// The agent ended with an error.
    #[error("the agent stopped: {0}")]
    Stopped(String),
    /// Not an agent that ExileWay knows.
    #[error(transparent)]
    UnknownAgent(#[from] UnknownAgent),
    /// The conversation identifier is not valid.
    #[error(transparent)]
    InvalidSession(#[from] InvalidSessionId),
    /// The model name is not valid.
    #[error(transparent)]
    InvalidModel(#[from] InvalidModel),
    /// The working folder or the process failed.
    #[error(transparent)]
    Io(#[from] io::Error),
}

impl Error {
    /// Stable identifier, for interfaces that translate the message.
    pub fn code(&self) -> &'static str {
        match self {
            Error::NotInstalled(_) => "agent_not_installed",
            Error::Start { .. } => "agent_start_failed",
            Error::Busy => "agent_busy",
            Error::Stopped(_) => "agent_stopped",
            Error::UnknownAgent(_) => "unknown_agent",
            Error::InvalidSession(_) => "invalid_session",
            Error::InvalidModel(_) => "invalid_model",
            Error::Io(_) => "agent_io",
        }
    }

    /// Values that complete the message of [`Error::code`].
    pub fn params(&self) -> Value {
        match self {
            Error::NotInstalled(agent) | Error::Start { agent, .. } => json!({ "agent": agent.name() }),
            Error::Stopped(reason) => json!({ "reason": reason }),
            _ => json!({}),
        }
    }
}
