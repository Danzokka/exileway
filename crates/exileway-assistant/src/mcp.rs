//! MCP server over standard input and output: JSON-RPC 2.0, one message per line.

use exileway_core::tools::available;
use exileway_core::{Root, Tools};
use serde_json::{json, Value};
use std::io::{self, BufRead, Write};

/// Name of the server, which agents put before the tool names.
pub const NAME: &str = "exileway";
const PROTOCOL: &str = "2025-06-18";
const INSTRUCTIONS: &str = "Build lab for Path of Exile 2 on top of the Path of Building engine. Every DPS or defence number comes from \
simulate, rate_items, best_piece or find_upgrades; never estimate. Call character before giving advice. Trade links are for the player to open: do not \
access them. For what the player owns, keeps or was before, call stash, saved_builds and character_history, and say the date of the data; one that \
is missing was turned off by the player.";
const PARSE_ERROR: i64 = -32700;
const METHOD_NOT_FOUND: i64 = -32601;

/// Answers messages until the input ends.
///
/// # Errors
///
/// Fails when the input or the output breaks.
pub fn serve(root: Root, input: impl BufRead, mut output: impl Write) -> io::Result<()> {
    let mut tools = Tools::new(root);
    for line in input.lines() {
        let line = line?;
        if line.trim().is_empty() {
            continue;
        }
        if let Some(reply) = reply(&mut tools, &line) {
            writeln!(output, "{reply}")?;
            output.flush()?;
        }
    }
    Ok(())
}

fn failure(id: &Value, code: i64, message: &str) -> Value {
    json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } })
}

fn reply(tools: &mut Tools, line: &str) -> Option<Value> {
    let Ok(message) = serde_json::from_str::<Value>(line) else { return Some(failure(&Value::Null, PARSE_ERROR, "invalid JSON")) };
    // A message without id is a notification and gets no answer.
    let id = message.get("id")?;
    let params = &message["params"];
    let result = match message["method"].as_str().unwrap_or_default() {
        "initialize" => json!({
            "protocolVersion": params["protocolVersion"].as_str().unwrap_or(PROTOCOL),
            "capabilities": { "tools": {} },
            "serverInfo": { "name": NAME, "version": env!("CARGO_PKG_VERSION") },
            "instructions": INSTRUCTIONS,
        }),
        "ping" => json!({}),
        "tools/list" => json!({ "tools": available(tools.root()) }),
        "tools/call" => call(tools, params),
        method => return Some(failure(id, METHOD_NOT_FOUND, &format!("unknown method: {method}"))),
    };
    Some(json!({ "jsonrpc": "2.0", "id": id, "result": result }))
}

fn call(tools: &mut Tools, params: &Value) -> Value {
    let arguments = params.get("arguments").filter(|a| a.is_object()).cloned().unwrap_or_else(|| json!({}));
    let (text, failed) = match tools.call(params["name"].as_str().unwrap_or_default(), &arguments) {
        Ok(answer) => (answer.to_string(), false),
        Err(error) => (error.to_string(), true),
    };
    json!({ "content": [{ "type": "text", "text": text }], "isError": failed })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn talk(lines: &[Value]) -> Vec<Value> {
        let input = lines.iter().map(|l| l.to_string() + "\n").collect::<String>();
        let mut out = Vec::new();
        serve(Root::new("/nowhere"), input.as_bytes(), &mut out).unwrap();
        String::from_utf8(out).unwrap().lines().map(|l| serde_json::from_str(l).unwrap()).collect()
    }

    #[test]
    fn handshake_lists_the_tools_and_skips_notifications() {
        let replies = talk(&[
            json!({ "jsonrpc": "2.0", "id": 1, "method": "initialize", "params": { "protocolVersion": "2025-03-26" } }),
            json!({ "jsonrpc": "2.0", "method": "notifications/initialized" }),
            json!({ "jsonrpc": "2.0", "id": 2, "method": "tools/list" }),
        ]);
        assert_eq!(replies.len(), 2);
        assert_eq!(replies[0]["result"]["protocolVersion"], "2025-03-26");
        let tools = replies[1]["result"]["tools"].as_array().unwrap();
        assert!(tools.iter().any(|t| t["name"] == "simulate") && tools.iter().all(|t| t["inputSchema"]["type"] == "object"));
    }

    #[test]
    fn failures_reach_the_agent_as_text() {
        let replies = talk(&[
            json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": { "name": "no_such_tool" } }),
            json!({ "jsonrpc": "2.0", "id": 2, "method": "nothing" }),
        ]);
        assert_eq!(replies[0]["result"]["isError"], true);
        assert_eq!(replies[1]["error"]["code"], METHOD_NOT_FOUND);
    }
}
