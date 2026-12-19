//! Servidor MCP por entrada e saída padrão (JSON-RPC 2.0, uma mensagem por linha).

use crate::tools::{schemas, Tools};
use anyhow::Result;
use serde_json::{json, Value};
use std::io::{BufRead, Write};
use std::path::Path;

pub const NAME: &str = "poe2lab";
const PROTOCOL: &str = "2025-06-18";
const INSTRUCTIONS: &str = "Laboratório de builds de Path of Exile 2 com o motor do Path of Building. Todo número de DPS ou defesa vem de simulate, \
rate_items ou find_upgrades; nunca estime. Chame character antes de aconselhar. Os links de trade são para a pessoa abrir: não os acesse.";

pub fn serve(root: &Path, input: impl BufRead, mut output: impl Write) -> Result<()> {
    let mut tools = Tools::new(root);
    for line in input.lines() {
        let line = line?;
        if line.trim().is_empty() {
            continue;
        }
        if let Some(reply) = handle(&mut tools, &line) {
            writeln!(output, "{reply}")?;
            output.flush()?;
        }
    }
    Ok(())
}

fn handle(tools: &mut Tools, line: &str) -> Option<Value> {
    let fail = |id: &Value, code: i64, message: &str| Some(json!({ "jsonrpc": "2.0", "id": id, "error": { "code": code, "message": message } }));
    let Ok(msg) = serde_json::from_str::<Value>(line) else { return fail(&Value::Null, -32700, "JSON inválido") };
    // notificação não tem resposta
    let id = msg.get("id")?.clone();
    let params = &msg["params"];
    let result = match msg["method"].as_str().unwrap_or_default() {
        "initialize" => json!({
            "protocolVersion": params["protocolVersion"].as_str().unwrap_or(PROTOCOL),
            "capabilities": { "tools": {} },
            "serverInfo": { "name": NAME, "version": env!("CARGO_PKG_VERSION") },
            "instructions": INSTRUCTIONS,
        }),
        "ping" => json!({}),
        "tools/list" => json!({ "tools": schemas() }),
        "tools/call" => {
            let empty = json!({});
            let args = params.get("arguments").filter(|a| a.is_object()).unwrap_or(&empty);
            let (text, failed) = match tools.call(params["name"].as_str().unwrap_or_default(), args) {
                Ok(v) => (v.to_string(), false),
                Err(e) => (format!("{e:#}"), true),
            };
            json!({ "content": [{ "type": "text", "text": text }], "isError": failed })
        }
        method => return fail(&id, -32601, &format!("método desconhecido: {method}")),
    };
    Some(json!({ "jsonrpc": "2.0", "id": id, "result": result }))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn talk(lines: &[Value]) -> Vec<Value> {
        let input = lines.iter().map(|l| l.to_string() + "\n").collect::<String>();
        let mut out = Vec::new();
        serve(Path::new("/nada"), input.as_bytes(), &mut out).unwrap();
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
            json!({ "jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": { "name": "followed_build_x" } }),
            json!({ "jsonrpc": "2.0", "id": 2, "method": "nada" }),
        ]);
        assert_eq!(replies[0]["result"]["isError"], true);
        assert_eq!(replies[1]["error"]["code"], -32601);
    }
}
