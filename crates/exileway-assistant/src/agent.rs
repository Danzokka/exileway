use crate::model::{models, ModelChoice};
use exileway_pob::quiet_command;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::process::Stdio;
use std::str::FromStr;
use std::{env, fmt, thread};

/// A supported AI agent.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Agent {
    /// Claude Code.
    Claude,
    /// Codex CLI.
    Codex,
}

/// Not an agent that ExileWay knows.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[error("unknown agent: {0}")]
pub struct UnknownAgent(pub String);

impl Agent {
    /// Every supported agent.
    pub const ALL: [Agent; 2] = [Agent::Claude, Agent::Codex];

    /// Identifier used in the settings and on the command line.
    pub fn as_str(self) -> &'static str {
        match self {
            Agent::Claude => "claude",
            Agent::Codex => "codex",
        }
    }

    /// Product name.
    pub fn name(self) -> &'static str {
        match self {
            Agent::Claude => "Claude Code",
            Agent::Codex => "Codex",
        }
    }

    // A desktop app does not always inherit the PATH, so the usual install folders come after it.
    pub(crate) fn program(self) -> Option<PathBuf> {
        let names: &[&str] = match (self, cfg!(windows)) {
            (Agent::Claude, true) => &["claude.exe", "claude.cmd"],
            (Agent::Codex, true) => &["codex.exe", "codex.cmd"],
            (Agent::Claude, false) => &["claude"],
            (Agent::Codex, false) => &["codex"],
        };
        let home = env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from);
        let npm = env::var_os("APPDATA").map(|d| PathBuf::from(d).join("npm"));
        let path = env::var_os("PATH").unwrap_or_default();
        let folders = env::split_paths(&path).chain(home.map(|h| h.join(".local/bin"))).chain(npm);
        folders.flat_map(|dir| names.iter().map(move |n| dir.join(n))).find(|p| p.is_file())
    }
}

impl fmt::Display for Agent {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.name())
    }
}

impl FromStr for Agent {
    type Err = UnknownAgent;

    fn from_str(text: &str) -> Result<Self, Self::Err> {
        Agent::ALL.into_iter().find(|a| a.as_str() == text).ok_or_else(|| UnknownAgent(text.into()))
    }
}

/// An agent found on this machine.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct InstalledAgent {
    /// Which agent it is.
    pub agent: Agent,
    /// Product name.
    pub name: &'static str,
    /// What `--version` prints.
    pub version: String,
    /// Models to pick from; empty when only the default of the account is known.
    pub models: Vec<ModelChoice>,
}

/// Agents on this machine that answer to `--version`.
pub fn installed() -> Vec<InstalledAgent> {
    let find = |agent: Agent| {
        let output = quiet_command(agent.program()?).arg("--version").stdin(Stdio::null()).output().ok()?;
        let version = String::from_utf8_lossy(&output.stdout).lines().next().unwrap_or_default().trim().to_string();
        output.status.success().then_some(InstalledAgent { agent, name: agent.name(), version, models: models(agent) })
    };
    thread::scope(|s| {
        let asked: Vec<_> = Agent::ALL.into_iter().map(|a| s.spawn(move || find(a))).collect();
        asked.into_iter().filter_map(|t| t.join().ok().flatten()).collect()
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn identifier_round_trips() {
        for agent in Agent::ALL {
            assert_eq!(agent.as_str().parse(), Ok(agent));
            assert_eq!(serde_json::to_value(agent).unwrap(), agent.as_str());
        }
        assert!("other".parse::<Agent>().is_err());
    }
}
