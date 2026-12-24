use crate::{Agent, SessionId};
use serde::Serialize;
use serde_json::Value;

/// Something that happened while the agent answers.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(tag = "kind", content = "value", rename_all = "lowercase")]
pub enum Event {
    /// Conversation to continue in the next question.
    Session(SessionId),
    /// Piece of the answer.
    Delta(String),
    /// Complete message, which replaces the pieces.
    Text(String),
    /// A tool started.
    Tool {
        /// Tool name, without the server prefix.
        name: String,
        /// What it works on: a slot, a search or an address.
        argument: Option<String>,
    },
    /// The answer failed.
    Failed(Failure),
}

/// Why an answer failed.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Failure {
    /// Stable identifier.
    pub code: FailureKind,
    /// Explanation from the agent, or in English.
    pub message: String,
}

/// Kinds of failure in the middle of an answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum FailureKind {
    /// The agent tried to run a command, and the answer was cut.
    Overreach,
    /// The agent reported an error.
    AgentError,
    /// The agent stopped without saying why.
    AgentSilent,
}

impl Event {
    pub(crate) fn is_overreach(&self) -> bool {
        matches!(self, Event::Failed(failure) if failure.code == FailureKind::Overreach)
    }

    fn session(id: &Value) -> Option<Self> {
        Some(Event::Session(id.as_str()?.parse().ok()?))
    }

    fn tool(name: &Value, input: &Value) -> Option<Self> {
        let name = name.as_str()?;
        let argument = ["slot", "text", "query", "url"].iter().find_map(|key| input[*key].as_str());
        Some(Event::Tool { name: name.rsplit("__").next().unwrap_or(name).into(), argument: argument.map(str::to_string) })
    }

    fn failed(agent: Agent, message: &Value) -> Self {
        Event::Failed(match message.as_str() {
            Some(message) => Failure { code: FailureKind::AgentError, message: reason(message) },
            None => Failure { code: FailureKind::AgentSilent, message: format!("{agent} stopped with an error") },
        })
    }
}

/// Reads one line of the agent's output; unknown lines give no events.
pub(crate) fn parse(agent: Agent, line: &str) -> Vec<Event> {
    let Ok(line) = serde_json::from_str::<Value>(line) else { return Vec::new() };
    match agent {
        Agent::Claude => claude(&line),
        Agent::Codex => codex(&line).into_iter().collect(),
    }
}

fn text(v: &Value) -> Option<String> {
    v.as_str().map(str::to_string)
}

fn claude(line: &Value) -> Vec<Event> {
    let block = |content: &Value| match content["type"].as_str()? {
        "text" => text(&content["text"]).map(Event::Text),
        "tool_use" => Event::tool(&content["name"], &content["input"]),
        _ => None,
    };
    match line["type"].as_str().unwrap_or_default() {
        "assistant" => line["message"]["content"].as_array().into_iter().flatten().filter_map(block).collect(),
        "system" if line["subtype"] == "init" => Event::session(&line["session_id"]).into_iter().collect(),
        "stream_event" => text(&line["event"]["delta"]["text"]).map(Event::Delta).into_iter().collect(),
        "result" if line["is_error"] == true || line["subtype"] != "success" => vec![Event::failed(Agent::Claude, &line["result"])],
        _ => Vec::new(),
    }
}

fn codex(line: &Value) -> Option<Event> {
    let item = &line["item"];
    match (line["type"].as_str()?, item["type"].as_str().unwrap_or_default()) {
        ("thread.started", _) => Event::session(&line["thread_id"]),
        ("turn.failed", _) => Some(Event::failed(Agent::Codex, &line["error"]["message"])),
        ("error", _) => Some(Event::failed(Agent::Codex, &line["message"])),
        ("item.completed", "agent_message") => text(&item["text"]).map(Event::Text),
        ("item.started", "mcp_tool_call") => Event::tool(&item["tool"], &item["arguments"]),
        ("item.started", "web_search") => Event::tool(&"WebSearch".into(), item),
        ("item.started" | "item.completed", "command_execution" | "file_change") => Some(Event::Failed(Failure {
            code: FailureKind::Overreach,
            message: "the agent tried to run a command on this machine, and the answer was stopped".into(),
        })),
        _ => None,
    }
}

/// Codex passes the API error along as JSON inside the message.
fn reason(raw: &str) -> String {
    let nested = serde_json::from_str::<Value>(raw).ok();
    nested.and_then(|v| text(&v["error"]["message"])).unwrap_or_else(|| raw.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn agent_error(message: &str) -> Event {
        Event::Failed(Failure { code: FailureKind::AgentError, message: message.into() })
    }

    #[test]
    fn claude_stream_becomes_events() {
        let read = |v: Value| parse(Agent::Claude, &v.to_string());
        assert_eq!(read(json!({ "type": "system", "subtype": "init", "session_id": "a-1" })), [Event::Session("a-1".parse().unwrap())]);
        assert!(read(json!({ "type": "system", "subtype": "init", "session_id": "--flag" })).is_empty());
        let delta = json!({ "type": "stream_event", "event": { "delta": { "type": "text_delta", "text": "hi" } } });
        assert_eq!(read(delta), [Event::Delta("hi".into())]);
        let tool = json!({ "type": "tool_use", "name": "mcp__exileway__find_upgrades", "input": { "slot": "Boots" } });
        let used = read(json!({ "type": "assistant", "message": { "content": [tool] } }));
        assert_eq!(used, [Event::Tool { name: "find_upgrades".into(), argument: Some("Boots".into()) }]);
        assert!(read(json!({ "type": "result", "subtype": "success", "is_error": false, "result": "x" })).is_empty());
    }

    #[test]
    fn codex_stream_becomes_events() {
        let read = |v: Value| parse(Agent::Codex, &v.to_string());
        assert_eq!(read(json!({ "type": "turn.failed", "error": { "message": "limit" } })), [agent_error("limit")]);
        let nested = json!({ "error": { "message": "model unavailable" } }).to_string();
        assert_eq!(read(json!({ "type": "error", "message": nested })), [agent_error("model unavailable")]);
        let ran = read(json!({ "type": "item.started", "item": { "type": "command_execution", "command": "ls" } }));
        assert!(ran[0].is_overreach());
        assert!(parse(Agent::Codex, "not json").is_empty());
    }

    #[test]
    fn failure_serializes_with_a_stable_code() {
        assert_eq!(json!(agent_error("x")), json!({ "kind": "failed", "value": { "code": "agent_error", "message": "x" } }));
    }
}
