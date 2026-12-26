use crate::process::quiet_command;
use crate::{read_build, Error, Rejection, Result};
use serde_json::{json, Value};
use std::env::consts::{DLL_SUFFIX, EXE_SUFFIX};
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};

fn luajit(root: &Path) -> Command {
    // No Windows o Lua só abre caminhos com letras do idioma do sistema, e o da instalação leva o nome da pessoa. A partir da pasta
    // do Path of Building ele não aparece; no Linux isso seguiria um link em `vendor` até outra cópia do app.
    let from = if cfg!(windows) { Path::new(r"..\..\..") } else { root };
    let mut command = quiet_command(root.join("vendor/luajit/src").join(format!("luajit{EXE_SUFFIX}")));
    command
        .arg(from.join("engine").join("calc.lua"))
        .current_dir(root.join("vendor/pob/src"))
        .env("LUA_PATH", "../runtime/lua/?.lua;../runtime/lua/?/init.lua;;")
        .env("LUA_CPATH", format!("{};;", from.join("vendor").join(format!("?{DLL_SUFFIX}")).display()));
    command
}

/// Path of Building loaded in a LuaJIT process that stays alive between requests.
#[derive(Debug)]
pub struct Engine {
    child: Child,
    stdin: ChildStdin,
    stdout: BufReader<ChildStdout>,
}

impl Engine {
    /// Starts the engine found under `root` and waits until it is ready.
    ///
    /// # Errors
    ///
    /// Fails when LuaJIT does not start or Path of Building does not load.
    pub fn start(root: &Path) -> Result<Self> {
        let mut child = luajit(root).stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(Error::Start)?;
        let (Some(stdin), Some(stdout)) = (child.stdin.take(), child.stdout.take()) else { return Err(Error::Stopped) };
        let mut engine = Engine { child, stdin, stdout: BufReader::new(stdout) };
        engine.read_until("@@READY")?;
        Ok(engine)
    }

    fn read_until(&mut self, marker: &str) -> Result<Vec<Value>> {
        let mut results = Vec::new();
        let mut line = String::new();
        loop {
            line.clear();
            if self.stdout.read_line(&mut line).map_err(|_| Error::Stopped)? == 0 {
                return Err(Error::Stopped);
            }
            let line = line.trim_end();
            if line == marker {
                return Ok(results);
            }
            if let Some(body) = line.strip_prefix("@@") {
                results.push(serde_json::from_str(body)?);
            }
        }
    }

    /// Sends a raw `calc.lua` request: `jobs`, `catalog`, `lookup`, `search`, `trade_stats`, `weigh` or `rate`.
    ///
    /// Each job answers with one result; a refused one comes back with an `error` field. `main` changes the main skill.
    ///
    /// # Errors
    ///
    /// Fails when the build cannot be read or is cut in the middle, or when the engine stops or breaks the protocol.
    pub fn ask(&mut self, build: &Path, mut request: Value) -> Result<Vec<Value>> {
        // O texto e não o caminho: no Windows, o Lua não abre um arquivo com acento no nome ou na pasta.
        request["xml"] = json!(read_build(build)?.replace("\r\n", "\n"));
        writeln!(self.stdin, "{request}").and_then(|()| self.stdin.flush()).map_err(|_| Error::Stopped)?;
        self.read_until("@@END")
    }
}

impl Drop for Engine {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// The only answer of a request that is not a list of scenarios.
///
/// # Errors
///
/// Fails when there is no answer or the engine refused the request.
pub fn single(mut answers: Vec<Value>) -> Result<Value> {
    let answer = answers.pop().ok_or(Error::Stopped)?;
    match Rejection::from_result(&answer) {
        Some(rejection) => Err(Error::Rejected(rejection)),
        None => Ok(answer),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn refusal_keeps_its_code() {
        let refused =
            json!({ "name": "rate", "error": { "code": "unknown_item", "message": "not an item", "params": { "slot": "Boots" } } });
        let error = single(vec![refused]).unwrap_err();
        assert_eq!((error.code(), error.params()), ("unknown_item", json!({ "slot": "Boots" })));
        assert_eq!(single(vec![json!({ "error": "boom" })]).unwrap_err().code(), "engine_failed");
    }
}
