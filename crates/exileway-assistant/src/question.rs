use crate::command::{arguments, prompt};
use crate::event::parse;
use crate::{Agent, Error, Event, Model, Result, SessionId};
use exileway_pob::quiet_command;
use serde::Deserialize;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::Path;
use std::process::{Child, Stdio};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::{env, fs, thread};

/// A question to the assistant.
#[derive(Debug, Clone)]
pub struct Question<'a> {
    /// Agent that answers.
    pub agent: Agent,
    /// What the player wrote.
    pub text: &'a str,
    /// How long the agent thinks.
    pub effort: Effort,
    /// Model that answers; without it, the default of the account.
    pub model: Option<Model>,
    /// Conversation to continue.
    pub session: Option<SessionId>,
    /// O que o agente alcança.
    pub scope: Scope,
    /// The `exway` executable, which serves the tools over MCP.
    pub server: &'a Path,
    /// Folder of ExileWay.
    pub root: &'a Path,
}

/// How long the agent thinks before it answers.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Effort {
    /// Quick answers.
    Low,
    /// What the agent does on its own.
    #[default]
    Standard,
    /// Hard questions, such as planning a whole build.
    High,
}

impl Effort {
    /// Level that both agents accept; nothing keeps their default.
    pub(crate) fn level(self) -> Option<&'static str> {
        match self {
            Effort::Low => Some("low"),
            Effort::Standard => None,
            Effort::High => Some("high"),
        }
    }
}

/// O que o agente alcança durante a resposta.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Scope {
    /// As ferramentas do ExileWay e a leitura da web.
    #[default]
    Lab,
    /// Só a legenda escolhida e os nomes: um texto de fora não chega aos dados da pessoa nem à web.
    CraftVideo,
}

/// The answer in progress. When the agent ends, its MCP server ends too because its input closes.
#[derive(Debug, Clone, Default)]
pub struct Running(Arc<Mutex<Option<Child>>>);

impl Running {
    /// Stops the answer, if there is one.
    pub fn cancel(&self) {
        if let Some(child) = self.slot().as_mut() {
            let _ = child.kill();
        }
    }

    fn slot(&self) -> MutexGuard<'_, Option<Child>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Runs the agent and reports each event until the answer ends.
///
/// # Errors
///
/// Fails when the agent is not installed, does not start, is already answering or ends with an error it did not report.
pub fn ask(question: &Question<'_>, running: &Running, mut on_event: impl FnMut(Event)) -> Result<()> {
    let agent = question.agent;
    let program = agent.program().ok_or(Error::NotInstalled(agent))?;
    let folder = question.root.join("cache/assistant");
    fs::create_dir_all(&folder)?;
    let mut command = quiet_command(program);
    command.args(arguments(question)).current_dir(&folder).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped());
    // Started from inside a Claude Code session, the agent would inherit its context.
    for (key, _) in env::vars_os().filter(|(k, _)| k.to_string_lossy().starts_with("CLAUDE")) {
        command.env_remove(key);
    }

    let mut slot = running.slot();
    if slot.is_some() {
        return Err(Error::Busy);
    }
    let mut child = command.spawn().map_err(|source| Error::Start { agent, source })?;
    let pipes = (child.stdin.take(), child.stdout.take(), child.stderr.take());
    *slot = Some(child);
    drop(slot);
    let (Some(mut input), Some(output), Some(mut errors)) = pipes else { unreachable!("the three pipes were requested") };

    let text = prompt(question);
    let writer = thread::spawn(move || input.write_all(text.as_bytes()));
    let log = thread::spawn(move || {
        let mut bytes = Vec::new();
        let _ = errors.read_to_end(&mut bytes);
        String::from_utf8_lossy(&bytes).into_owned()
    });
    let mut reported = false;
    for line in BufReader::new(output).lines().map_while(std::result::Result::ok) {
        for event in parse(agent, &line) {
            reported |= matches!(event, Event::Failed(_));
            if event.is_overreach() {
                running.cancel();
            }
            on_event(event);
        }
    }
    let child = running.slot().take();
    let status = child.map(|mut c| c.wait()).transpose()?;
    let _ = writer.join();
    let log = log.join().unwrap_or_default();
    // Without an exit code the process was killed, which is how a cancelled answer ends on Linux.
    if !reported && status.is_some_and(|s| s.code().is_some_and(|c| c != 0)) {
        let reason = log.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("no reason given");
        return Err(Error::Stopped(reason.trim().into()));
    }
    Ok(())
}
