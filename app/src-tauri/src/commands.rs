use crate::capture;
use crate::error::{CommandError, Result};
use crate::state::{modified_ms, Lab};
use exileway_assistant::Effort;
use exileway_core::{planner, share, stash_tab, Build, Settings};
use serde_json::{json, Value};
use std::fs;
use std::path::Path;
use std::sync::Arc;
use tauri::async_runtime::spawn_blocking;
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, State, Url};

const POB_PROGRAM: &str = "Path of Building Community (PoE2)/Path of Building-PoE2.exe";

type Shared<'a> = State<'a, Arc<Lab>>;

async fn blocking<T: Send + 'static>(work: impl FnOnce() -> Result<T> + Send + 'static) -> Result<T> {
    spawn_blocking(work).await.map_err(|e| CommandError::new("internal", e))?
}

fn build_name(build: &Path) -> Option<String> {
    Some(build.file_stem()?.to_string_lossy().into_owned())
}

#[tauri::command]
pub(crate) async fn health(lab: Shared<'_>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || {
        let build = lab.root().active_build()?;
        let newest = lab.root().builds().into_iter().next();
        Ok(json!({ "build": build_name(&build), "modified": modified_ms(&build), "newest": newest }))
    })
    .await
}

#[tauri::command]
pub(crate) async fn calc(lab: Shared<'_>, jobs: Vec<Value>) -> Result<Vec<Value>> {
    let lab = lab.inner().clone();
    blocking(move || lab.calc(&jobs)).await
}

#[tauri::command]
pub(crate) async fn tool(lab: Shared<'_>, name: String, args: Value) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || lab.tool(&name, &args)).await
}

/// Icon of an item that is not on the character, downloaded on the first time.
#[tauri::command]
pub(crate) async fn item_icon(lab: Shared<'_>, title: String, base: String, rarity: String) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || Ok(lab.icons(&json!({ "title": title, "base": base, "rarity": rarity }), true)["item"].take())).await
}

/// Saves the build behind a Path of Building code or link and starts to use it.
#[tauri::command]
pub(crate) async fn import_build(lab: Shared<'_>, text: String) -> Result<String> {
    let lab = lab.inner().clone();
    blocking(move || {
        let name = share::import(lab.root(), &text)?;
        Settings { build: Some(name.clone()), ..Settings::load(lab.root()) }.save(lab.root())?;
        Ok(name)
    })
    .await
}

#[tauri::command]
pub(crate) async fn build_code(lab: Shared<'_>) -> Result<String> {
    let lab = lab.inner().clone();
    blocking(move || Ok(share::export_code(lab.root())?)).await
}

/// Puts the build in use in Path of Building and opens it, when it is installed in the usual folder.
#[tauri::command]
pub(crate) async fn send_to_pob(lab: Shared<'_>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || {
        let name = share::send_to_pob(lab.root())?;
        Ok(json!({ "name": name, "opened": start_pob() }))
    })
    .await
}

fn start_pob() -> bool {
    let program = dirs::config_dir().map(|dir| dir.join(POB_PROGRAM)).filter(|path| path.is_file());
    program.is_some_and(|path| tauri_plugin_opener::open_path(path, None::<&str>).is_ok())
}

/// Opens Path of Building as it is; false when it is not in the usual folder.
#[tauri::command]
pub(crate) async fn open_pob() -> Result<bool> {
    blocking(|| Ok(start_pob())).await
}

/// Changes the character in use; true when its saved measurements are already on the screen files.
#[tauri::command]
pub(crate) async fn use_build(lab: Shared<'_>, name: String) -> Result<bool> {
    let lab = lab.inner().clone();
    blocking(move || lab.use_build(&name)).await
}

/// What the log of the game says about the character in use; reads nothing before the player allows it.
#[tauri::command]
pub(crate) async fn game_check(lab: Shared<'_>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || lab.check_game()).await
}

#[tauri::command]
pub(crate) async fn game_allow(lab: Shared<'_>, allowed: bool) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || Ok(lab.game_log().allow(allowed)?)).await
}

#[tauri::command]
pub(crate) async fn game_forget(lab: Shared<'_>) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || Ok(lab.game_log().forget()?)).await
}

#[tauri::command]
pub(crate) async fn game_folder(lab: Shared<'_>, path: String) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || Ok(lab.game_log().choose(&path)?)).await
}

/// Ties the character of the game to the build in use; an empty name says that it is none of the known ones.
#[tauri::command]
pub(crate) async fn game_claim(lab: Shared<'_>, name: Option<String>) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || {
        let build = lab.active_name()?;
        Ok(lab.game_log().claim(&build, name.as_deref())?)
    })
    .await
}

/// Reads the stash tab in a picture that the player pasted, sent as the raw bytes of the file.
#[tauri::command]
pub(crate) async fn read_stash(lab: Shared<'_>, request: Request<'_>) -> Result<Value> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err(CommandError::new("not_a_picture", "send the bytes of a picture"));
    };
    let (lab, bytes) = (lab.inner().clone(), bytes.clone());
    blocking(move || Ok(stash_tab::read_file(lab.root(), &bytes)?)).await
}

#[tauri::command]
pub(crate) async fn recollect(app: AppHandle, lab: Shared<'_>) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || lab.collect(&app)).await
}

/// Builds, plans, agents and saved choices, for the settings screen and the first use.
#[tauri::command]
pub(crate) async fn choices(app: AppHandle, lab: Shared<'_>) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || {
        let settings = Settings::load(lab.root());
        let describe = |build: Build| {
            let (class, level) = lab.root().who(&build.name).unzip();
            json!({ "name": build.name, "modified": build.modified, "class": class, "level": level })
        };
        let builds: Vec<Value> = lab.root().builds().into_iter().map(describe).collect();
        Ok(json!({
            "captureKey": settings.capture_key(),
            "captureWorking": capture::is_working(&app, settings.capture_key()),
            "craftKey": settings.craft_key(),
            "craftWorking": capture::is_working(&app, settings.craft_key()),
            "tabKey": settings.tab_key(),
            "tabWorking": capture::is_working(&app, settings.tab_key()),
            "settings": settings,
            "active": lab.root().active_build().ok().as_deref().and_then(build_name),
            "builds": builds,
            "plans": planner::plans(),
            "agents": exileway_assistant::installed(),
        }))
    })
    .await
}

#[tauri::command]
pub(crate) async fn choose(app: AppHandle, lab: Shared<'_>, settings: Settings) -> Result<()> {
    let lab = lab.inner().clone();
    let old = Settings::load(lab.root());
    let keys = [settings.capture_key(), settings.craft_key(), settings.tab_key()];
    if let Some(repeated) = (1..keys.len()).find(|i| !keys[*i].is_empty() && keys[..*i].contains(&keys[*i])) {
        let key = keys[repeated];
        return Err(CommandError::new("shortcut_repeated", "each action needs its own shortcut").with(json!({ "key": key })));
    }
    capture::replace_shortcut(&app, old.capture_key(), settings.capture_key())?;
    capture::replace_shortcut(&app, old.craft_key(), settings.craft_key())?;
    capture::replace_shortcut(&app, old.tab_key(), settings.tab_key())?;
    if old.plan != settings.plan {
        lab.forget_snapshots();
    }
    blocking(move || Ok(settings.save(lab.root())?)).await
}

#[tauri::command]
pub(crate) async fn ask(
    app: AppHandle,
    lab: Shared<'_>,
    agent: String,
    text: String,
    effort: Effort,
    model: Option<String>,
    session: Option<String>,
) -> Result<()> {
    let lab = lab.inner().clone();
    blocking(move || lab.ask(&app, &agent, &text, effort, model.as_deref(), session.as_deref())).await
}

#[tauri::command]
pub(crate) fn stop_answer(lab: Shared<'_>) {
    lab.stop_answer();
}

// The files packed in the app are the ones of the day it was built; the collected ones are on disk.
async fn read_ui_file(lab: Shared<'_>, file: &'static str) -> Result<Value> {
    let lab = lab.inner().clone();
    blocking(move || {
        let path = lab.root().ui().join(file);
        if !path.exists() {
            return Ok(Value::Null);
        }
        let failed = |code: &str, e: &dyn std::fmt::Display| CommandError::new(code, e).with(json!({ "path": path }));
        let bytes = fs::read(&path).map_err(|e| failed("file_failed", &e))?;
        serde_json::from_slice(&bytes).map_err(|e| failed("file_invalid", &e))
    })
    .await
}

#[tauri::command]
pub(crate) async fn character(lab: Shared<'_>) -> Result<Value> {
    read_ui_file(lab, "data.json").await
}

#[tauri::command]
pub(crate) async fn tree(lab: Shared<'_>) -> Result<Value> {
    read_ui_file(lab, "tree.json").await
}

fn https_only(url: &str) -> Result<Url> {
    let parsed = Url::parse(url).ok().filter(|u| u.scheme() == "https" && u.has_host());
    parsed.ok_or_else(|| CommandError::new("link_refused", "only https links are opened"))
}

#[tauri::command]
pub(crate) async fn open_link(url: String) -> Result<()> {
    let url = https_only(&url)?;
    tauri_plugin_opener::open_url(url.as_str(), None::<&str>).map_err(|e| CommandError::new("link_failed", e))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_https_links_open() {
        assert_eq!(https_only("https://mobalytics.gg/poe-2").unwrap().as_str(), "https://mobalytics.gg/poe-2");
        for bad in ["javascript:alert(1)", "http://x.com", "file:///c:/windows", "https:", "ms-settings:", "", "https"] {
            assert!(https_only(bad).is_err(), "{bad}");
        }
    }
}
