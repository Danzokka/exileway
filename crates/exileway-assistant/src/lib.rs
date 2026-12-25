//! The assistant: an AI agent that the player already has installed and signed in, limited to the ExileWay tools
//! and to reading the web. No API key is stored, and the agent gets no terminal and no access to files.

mod agent;
mod command;
mod error;
mod event;
pub mod mcp;
mod model;
mod question;
mod session;

pub use agent::{installed, Agent, InstalledAgent, UnknownAgent};
pub use error::{Error, Result};
pub use event::{Event, Failure, FailureKind};
pub use model::{InvalidModel, Model, ModelChoice};
pub use question::{ask, Effort, Question, Running, Scope};
pub use session::{InvalidSessionId, SessionId};
