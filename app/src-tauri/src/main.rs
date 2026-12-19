#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod update;

use anyhow::{bail, Context, Result};
use poe2lab_core::agent::{self, Agent, Event, Question, Running};
use poe2lab_core::tools::Tools;
use poe2lab_core::{collect, paths, planner, Engine, Settings};
use serde_json::{json, Value};
use std::env::consts::EXE_SUFFIX;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard};
use tauri::http::{Request, Response, StatusCode};
use tauri::{async_runtime::spawn_blocking, AppHandle, Emitter, State};

const MAX_JOBS: usize = 40;

struct Lab {
    root: PathBuf,
    engine: Mutex<Option<Engine>>,
    tools: Mutex<Tools>,
    collecting: Mutex<()>,
    answering: Running,
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

impl Lab {
    fn calc(&self, jobs: &[Value]) -> Result<Vec<Value>> {
        if jobs.is_empty() || jobs.len() > MAX_JOBS {
            bail!("envie de 1 a {MAX_JOBS} cenários");
        }
        let build = paths::active_build(&self.root)?;
        let mut slot = lock(&self.engine);
        let mut engine = match slot.take() {
            Some(engine) => engine,
            None => Engine::start(&self.root)?,
        };
        // Só volta para o slot se respondeu: um motor que caiu é recriado na próxima conta.
        let results = engine.calc(&build, jobs)?;
        *slot = Some(engine);
        Ok(results)
    }

    fn collect(&self, app: &AppHandle) -> Result<()> {
        let Ok(_only_one) = self.collecting.try_lock() else { bail!("já estou recalculando") };
        let build = paths::active_build(&self.root)?;
        let _ = app.emit("coleta", json!({ "step": "engine" }));
        collect::collect(&self.root, &build, &|done, total| {
            if done % 5 == 0 || done == total {
                let _ = app.emit("coleta", json!({ "step": "calc", "done": done, "total": total }));
            }
        })?;
        Ok(())
    }

    fn ask(&self, app: &AppHandle, agent: &str, text: &str, session: Option<&str>) -> Result<()> {
        let agent = Agent::parse(agent).context("agente desconhecido")?;
        let beside = std::env::current_exe()?.with_file_name(format!("poe2lab{EXE_SUFFIX}"));
        if !beside.exists() {
            bail!("não achei o poe2lab ao lado do app");
        }
        let q = Question { agent, text, session, server: &beside, root: &self.root };
        agent::ask(&q, &self.answering, |event: Event| {
            let _ = app.emit("resposta", event);
        })
    }
}

type Shared<'a> = State<'a, Arc<Lab>>;

async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T, String> {
    spawn_blocking(f).await.map_err(|e| e.to_string())?.map_err(|e| format!("{e:#}"))
}

#[tauri::command]
async fn health(lab: Shared<'_>) -> Result<Value, String> {
    let lab = lab.inner().clone();
    blocking(move || {
        let build = paths::active_build(&lab.root)?;
        Ok(json!({ "build": build.file_stem().map(|n| n.to_string_lossy()), "modified": paths::modified(&build) }))
    })
    .await
}

#[tauri::command]
async fn calc(lab: Shared<'_>, jobs: Vec<Value>) -> Result<Vec<Value>, String> {
    let lab = lab.inner().clone();
    blocking(move || lab.calc(&jobs)).await
}

#[tauri::command]
async fn tool(lab: Shared<'_>, name: String, args: Value) -> Result<Value, String> {
    let lab = lab.inner().clone();
    blocking(move || lock(&lab.tools).call(&name, &args)).await
}

#[tauri::command]
async fn recollect(app: AppHandle, lab: Shared<'_>) -> Result<(), String> {
    let lab = lab.inner().clone();
    blocking(move || lab.collect(&app)).await
}

/// Builds, planos, agentes e as escolhas salvas, para a tela de configurações e o primeiro uso.
#[tauri::command]
async fn choices(lab: Shared<'_>) -> Result<Value, String> {
    let lab = lab.inner().clone();
    blocking(move || {
        let active = paths::active_build(&lab.root).ok();
        Ok(json!({
            "settings": Settings::load(&lab.root),
            "active": active.and_then(|b| Some(b.file_stem()?.to_string_lossy().into_owned())),
            "builds": paths::builds(&lab.root),
            "plans": planner::plans(),
            "agents": agent::installed(),
        }))
    })
    .await
}

#[tauri::command]
async fn choose(lab: Shared<'_>, settings: Settings) -> Result<(), String> {
    let lab = lab.inner().clone();
    blocking(move || settings.save(&lab.root)).await
}

#[tauri::command]
async fn ask(app: AppHandle, lab: Shared<'_>, agent: String, text: String, session: Option<String>) -> Result<(), String> {
    let lab = lab.inner().clone();
    blocking(move || lab.ask(&app, &agent, &text, session.as_deref())).await
}

#[tauri::command]
fn stop_answer(lab: Shared<'_>) {
    lab.answering.cancel();
}

/// Texto copiado, só quando é um item: nada mais da área de transferência chega à tela.
#[tauri::command]
async fn copied_item() -> Result<Option<String>, String> {
    blocking(|| {
        let text = arboard::Clipboard::new().and_then(|mut c| c.get_text()).unwrap_or_default();
        let first = text.trim_start();
        Ok((first.starts_with("Item Class:") || first.starts_with("Rarity:")).then_some(text))
    })
    .await
}

async fn read_design(lab: Shared<'_>, file: &'static str) -> Result<Value, String> {
    let lab = lab.inner().clone();
    blocking(move || {
        let path = lab.root.join("design").join(file);
        Ok(if path.exists() { serde_json::from_slice(&fs::read(path)?)? } else { Value::Null })
    })
    .await
}

// Dados e arte da coleta vêm do disco: os do pacote são os do dia em que o app foi compilado.
#[tauri::command]
async fn character(lab: Shared<'_>) -> Result<Value, String> {
    read_design(lab, "data.json").await
}

#[tauri::command]
async fn tree(lab: Shared<'_>) -> Result<Value, String> {
    read_design(lab, "tree.json").await
}

fn art(design: &Path, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let path = request.uri().path().trim_start_matches('/').replace("%2F", "/");
    let allowed = ["img/gems/", "img/items/"].iter().any(|dir| {
        let file = path.strip_prefix(dir).and_then(|f| f.strip_suffix(".webp"));
        file.is_some_and(|f| f.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'))
    });
    let found = allowed.then(|| fs::read(design.join(&path)).ok()).flatten();
    let status = if found.is_some() { StatusCode::OK } else { StatusCode::NOT_FOUND };
    let mut response = Response::new(found.unwrap_or_default());
    *response.status_mut() = status;
    response.headers_mut().insert("Content-Type", "image/webp".parse().expect("cabeçalho fixo"));
    response
}

#[tauri::command]
async fn open_link(url: String) -> Result<(), String> {
    if !url.starts_with("https://") {
        return Err("só abro links https".into());
    }
    tauri_plugin_opener::open_url(url, None::<&str>).map_err(|e| e.to_string())
}

fn main() -> Result<()> {
    let root = paths::root()?;
    let design = root.join("design");
    let lab = Arc::new(Lab {
        tools: Mutex::new(Tools::new(&root)),
        root,
        engine: Mutex::new(None),
        collecting: Mutex::new(()),
        answering: Running::default(),
    });
    let warm = lab.clone();
    std::thread::spawn(move || warm.calc(&[json!({ "name": "base" })]));
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(lab)
        .register_uri_scheme_protocol("art", move |_, request| art(&design, &request))
        .invoke_handler(tauri::generate_handler![
            health, calc, tool, recollect, choices, choose, ask, stop_answer, copied_item, character, tree, open_link,
            update::update_check, update::update_install
        ])
        .run(tauri::generate_context!())?;
    Ok(())
}
