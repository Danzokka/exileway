use crate::error::{CommandError, Result};
use exileway_assistant::{self as assistant, Question, Running};
use exileway_core::{collect, Root, Tools};
use serde_json::{json, Value};
use std::env::{self, consts::EXE_SUFFIX};
use std::sync::{Mutex, MutexGuard, PoisonError};
use tauri::{AppHandle, Emitter};

const MAX_JOBS: usize = 40;
const PROGRESS_STEP: usize = 5;

/// What the commands share while the app is open.
#[derive(Debug)]
pub(crate) struct Lab {
    root: Root,
    tools: Mutex<Tools>,
    collecting: Mutex<()>,
    answering: Running,
}

impl Lab {
    pub(crate) fn new(root: Root) -> Self {
        Lab { tools: Mutex::new(Tools::new(root.clone())), root, collecting: Mutex::new(()), answering: Running::default() }
    }

    pub(crate) fn root(&self) -> &Root {
        &self.root
    }

    fn tools(&self) -> MutexGuard<'_, Tools> {
        self.tools.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub(crate) fn calc(&self, jobs: &[Value]) -> Result<Vec<Value>> {
        if jobs.is_empty() || jobs.len() > MAX_JOBS {
            return Err(CommandError::new("too_many_jobs", format!("send 1 to {MAX_JOBS} scenarios")).with(json!({ "max": MAX_JOBS })));
        }
        Ok(self.tools().calc(jobs)?)
    }

    pub(crate) fn tool(&self, name: &str, args: &Value) -> Result<Value> {
        Ok(self.tools().call(name, args)?)
    }

    /// One item in its best slot, with the current DPS so the interface can show the percentage.
    pub(crate) fn rate(&self, text: &str) -> Result<Value> {
        let mut rated = self.tool("rate_items", &json!({ "items": [text] }))?;
        let mut item = rated["items"][0].take();
        item["dps"] = rated["dps"].take();
        Ok(item)
    }

    pub(crate) fn collect(&self, app: &AppHandle) -> Result<()> {
        let Ok(_only_one) = self.collecting.try_lock() else {
            return Err(CommandError::new("already_collecting", "already recalculating"));
        };
        let build = self.root.active_build()?;
        let _ = app.emit("collect-progress", json!({ "step": "engine" }));
        collect::collect(&self.root, &build, &|done, total| {
            if done % PROGRESS_STEP == 0 || done == total {
                let _ = app.emit("collect-progress", json!({ "step": "calc", "done": done, "total": total }));
            }
        })?;
        Ok(())
    }

    pub(crate) fn ask(&self, app: &AppHandle, agent: &str, text: &str, session: Option<&str>) -> Result<()> {
        let agent = agent.parse().map_err(assistant::Error::from)?;
        let session = session.map(str::parse).transpose().map_err(assistant::Error::from)?;
        let server = env::current_exe().map(|exe| exe.with_file_name(format!("exway{EXE_SUFFIX}"))).ok().filter(|exe| exe.exists());
        let server = server.ok_or_else(|| CommandError::new("exway_missing", "exway is not next to the app"))?;
        let question = Question { agent, text, session, server: &server, root: self.root.as_path() };
        assistant::ask(&question, &self.answering, |event| {
            let _ = app.emit("assistant-event", event);
        })?;
        Ok(())
    }

    pub(crate) fn stop_answer(&self) {
        self.answering.cancel();
    }
}
