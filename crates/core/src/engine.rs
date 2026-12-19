use anyhow::{bail, Context, Result};
use serde_json::{json, Value};
use crate::paths::quiet;
use std::env::consts::{DLL_SUFFIX, EXE_SUFFIX};
use std::io::{BufRead, BufReader, Write};
use std::path::Path;
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};

pub(crate) fn luajit(root: &Path, script: &str) -> Command {
    let mut cmd = quiet(root.join("vendor/luajit/src").join(format!("luajit{EXE_SUFFIX}")));
    cmd.arg(root.join("engine").join(script))
        .current_dir(root.join("vendor/pob/src"))
        .env("LUA_PATH", "../runtime/lua/?.lua;../runtime/lua/?/init.lua;;")
        .env("LUA_CPATH", format!("{}/vendor/?{DLL_SUFFIX};;", root.display()));
    cmd
}

/// O Path of Building carregado num LuaJIT que fica vivo (engine/calc.lua --serve).
pub struct Engine {
    child: Child,
    stdin: ChildStdin,
    out: BufReader<ChildStdout>,
}

impl Engine {
    pub fn start(root: &Path) -> Result<Self> {
        let mut child = luajit(root, "calc.lua")
            .arg("--serve")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .spawn()
            .context("não consegui iniciar o LuaJIT do PoB")?;
        let stdin = child.stdin.take().unwrap();
        let out = BufReader::new(child.stdout.take().unwrap());
        let mut engine = Engine { child, stdin, out };
        engine.read_until("@@READY")?;
        Ok(engine)
    }

    fn read_until(&mut self, marker: &str) -> Result<Vec<Value>> {
        let mut results = Vec::new();
        let mut line = String::new();
        loop {
            line.clear();
            if self.out.read_line(&mut line)? == 0 {
                bail!("o motor do PoB encerrou");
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

    /// Um resultado por job; um job que o PoB recusa volta com o campo `error`.
    pub fn calc(&mut self, build: &Path, jobs: &[Value]) -> Result<Vec<Value>> {
        self.ask(build, json!({ "jobs": jobs }))
    }

    /// Pedido cru ao calc.lua: `jobs`, `catalog`, `lookup` ou `search`.
    pub fn ask(&mut self, build: &Path, mut request: Value) -> Result<Vec<Value>> {
        request["build"] = json!(build);
        writeln!(self.stdin, "{request}")?;
        self.stdin.flush()?;
        self.read_until("@@END")
    }
}

/// Resposta única de um pedido que não é cenário.
pub fn single(mut answers: Vec<Value>) -> Result<Value> {
    let answer = answers.pop().context("o motor do PoB não respondeu")?;
    match answer["error"].as_str() {
        Some(error) => bail!("{error}"),
        None => Ok(answer),
    }
}

impl Drop for Engine {
    fn drop(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}
