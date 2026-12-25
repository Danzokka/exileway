use crate::error::{CommandError, Result};
use exileway_assistant::{self as assistant, Effort, Question, Running};
use exileway_core::game_log::GameLog;
use exileway_core::prices::Stack;
use exileway_core::{art, collect, market_prices, Root, Settings, Tools};
use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::env::{self, consts::EXE_SUFFIX};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::UNIX_EPOCH;
use tauri::{AppHandle, Emitter};

const DATA: &str = "data.json";
const SNAPSHOTS: &str = "cache/characters";
const MAX_JOBS: usize = 40;
const PROGRESS_STEP: usize = 5;

/// What the commands share while the app is open.
#[derive(Debug)]
pub(crate) struct Lab {
    root: Root,
    tools: Mutex<Tools>,
    collecting: Mutex<()>,
    answering: Running,
    game_log: Mutex<GameLog>,
}

impl Lab {
    pub(crate) fn new(root: Root) -> Self {
        let (tools, game_log) = (Mutex::new(Tools::new(root.clone())), Mutex::new(GameLog::open(&root)));
        Lab { tools, root, collecting: Mutex::new(()), answering: Running::default(), game_log }
    }

    pub(crate) fn root(&self) -> &Root {
        &self.root
    }

    fn tools(&self) -> MutexGuard<'_, Tools> {
        self.tools.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub(crate) fn game_log(&self) -> MutexGuard<'_, GameLog> {
        self.game_log.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// How the save of the build in use compares with the character in the game.
    pub(crate) fn check_game(&self) -> Result<Value> {
        let name = self.active_name()?;
        let (class, level) = self.root.who(&name).unwrap_or_default();
        Ok(self.game_log().check(&name, &class, level)?)
    }

    pub(crate) fn active_name(&self) -> Result<String> {
        let build = self.root.active_build()?;
        Ok(build.file_stem().unwrap_or_default().to_string_lossy().into_owned())
    }

    pub(crate) fn calc(&self, jobs: &[Value]) -> Result<Vec<Value>> {
        if jobs.is_empty() || jobs.len() > MAX_JOBS {
            return Err(CommandError::new("too_many_jobs", format!("send 1 to {MAX_JOBS} scenarios")).with(json!({ "max": MAX_JOBS })));
        }
        Ok(self.tools().calc(jobs)?)
    }

    pub(crate) fn tool(&self, name: &str, args: &Value) -> Result<Value> {
        if name == "market_prices" {
            return Ok(market_prices(&self.root, args)?);
        }
        Ok(self.tools().call(name, args)?)
    }

    /// One item in its best slot, with the current DPS so the interface can show the percentage.
    pub(crate) fn rate(&self, text: &str) -> Result<Value> {
        let mut rated = self.tool("rate_items", &json!({ "items": [text] }))?;
        let mut item = rated["items"][0].take();
        item["dps"] = rated["dps"].take();
        Ok(item)
    }

    /// What a copied pile is worth; nothing when the text is equipment.
    pub(crate) fn count(&self, text: &str) -> Option<Result<Value>> {
        let stack = Stack::read(text)?;
        let no_price = |name: &str| CommandError::new("no_price", "the exchange has no price for it").with(json!({ "name": name }));
        Some(self.tool("market_prices", &json!({ "text": stack.name, "limit": usize::MAX })).and_then(|market| {
            let quote = market["items"].as_array().into_iter().flatten().find(|q| q["name"] == stack.name.as_str());
            let quote = quote.ok_or_else(|| no_price(&stack.name))?;
            Ok(json!({ "stack": stack, "quote": quote, "exalted": market["exalted"] }))
        }))
    }

    /// Icons of a rated item and of the one it replaces; only `download` waits for the network.
    pub(crate) fn icons(&self, item: &Value, download: bool) -> Value {
        let ui = self.root.ui();
        let icon = |piece: &Value, unique: bool| {
            let (title, base) = (piece["title"].as_str()?, piece["base"].as_str()?);
            let page = if unique { title } else { base };
            art::cached_item(&ui, title).or_else(|| art::cached_item(&ui, page)).or_else(|| {
                let wanted = art::Wanted { items: [(page.to_string(), page.to_string())].into(), ..art::Wanted::default() };
                download.then(|| art::resolve(&ui, &wanted)["items"][page].as_str().map(str::to_string)).flatten()
            })
        };
        json!({ "item": icon(item, item["rarity"] == "UNIQUE"), "worn": icon(&item["worn"], false) })
    }

    /// Icons of an item to craft and of the currency in its route, by name.
    pub(crate) fn craft_icons(&self, item: &Value, download: bool) -> Value {
        let ui = self.root.ui();
        let base = item["base"].as_str().unwrap_or_default();
        let steps = item["route"].as_array().into_iter().flatten().filter_map(|s| s["currency"].as_str());
        let names: BTreeSet<&str> = steps.chain([base]).filter(|name| !name.is_empty()).collect();
        if download {
            let items = names.iter().map(|n| (n.to_string(), n.to_string())).collect();
            art::resolve(&ui, &art::Wanted { items, ..art::Wanted::default() });
        }
        Value::Object(names.into_iter().map(|n| (n.to_string(), json!(art::cached_item(&ui, n)))).collect())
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
        self.keep_measurements(&build);
        Ok(())
    }

    /// Where the measurements of a build stay while another one is in use.
    fn snapshot(&self, build: &Path) -> Option<PathBuf> {
        Some(self.root.as_path().join(SNAPSHOTS).join(build.file_stem()?).with_added_extension("json"))
    }

    fn keep_measurements(&self, build: &Path) {
        if let Some(snapshot) = self.snapshot(build) {
            let _ = snapshot.parent().map(fs::create_dir_all);
            let _ = fs::copy(self.root.ui().join(DATA), snapshot);
        }
    }

    /// Changes the build in use; true when its measurements are still good and nothing needs to run again.
    pub(crate) fn use_build(&self, name: &str) -> Result<bool> {
        let Ok(_idle) = self.collecting.try_lock() else {
            return Err(CommandError::new("already_collecting", "already recalculating"));
        };
        let read = |path: &Path| fs::read(path).ok().and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok());
        let current = read(&self.root.ui().join(DATA)).unwrap_or_default();
        if let Ok(old) = self.root.active_build() {
            if old.file_stem().and_then(|name| name.to_str()) == current["build"].as_str() {
                self.keep_measurements(&old);
            }
        }
        let build = self.root.sync_build(name)?;
        Settings { build: Some(name.into()), ..Settings::load(&self.root) }.save(&self.root)?;
        let Some(snapshot) = self.snapshot(&build) else { return Ok(false) };
        let modified = modified_ms(&build);
        let good = read(&snapshot).is_some_and(|old| old["version"] == current["version"] && old["modified"] == json!(modified));
        Ok(good && fs::copy(&snapshot, self.root.ui().join(DATA)).is_ok())
    }

    /// The saved measurements follow the plan of that moment, so another plan makes all of them old.
    pub(crate) fn forget_snapshots(&self) {
        let _ = fs::remove_dir_all(self.root.as_path().join(SNAPSHOTS));
    }

    pub(crate) fn ask(
        &self,
        app: &AppHandle,
        agent: &str,
        text: &str,
        effort: Effort,
        model: Option<&str>,
        session: Option<&str>,
    ) -> Result<()> {
        let agent = agent.parse().map_err(assistant::Error::from)?;
        let model = model.map(str::parse).transpose().map_err(assistant::Error::from)?;
        let session = session.map(str::parse).transpose().map_err(assistant::Error::from)?;
        let server = env::current_exe().map(|exe| exe.with_file_name(format!("exway{EXE_SUFFIX}"))).ok().filter(|exe| exe.exists());
        let server = server.ok_or_else(|| CommandError::new("exway_missing", "exway is not next to the app"))?;
        let question = Question { agent, text, effort, model, session, server: &server, root: self.root.as_path() };
        assistant::ask(&question, &self.answering, |event| {
            let _ = app.emit("assistant-event", event);
        })?;
        Ok(())
    }

    pub(crate) fn stop_answer(&self) {
        self.answering.cancel();
    }
}

/// Last change of a build, in milliseconds since 1970.
pub(crate) fn modified_ms(build: &Path) -> Option<u64> {
    let modified = fs::metadata(build).ok()?.modified().ok()?;
    Some(modified.duration_since(UNIX_EPOCH).ok()?.as_millis() as u64)
}
