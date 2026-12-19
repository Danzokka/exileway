//! Atualização pelas releases do GitHub. O instalador é assinado, e a chave pública vem no app.

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
use tauri_plugin_updater::{Update, UpdaterExt};

async fn newer(app: &AppHandle) -> Result<Option<Update>, String> {
    app.updater().map_err(|e| e.to_string())?.check().await.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn update_check(app: AppHandle) -> Result<Value, String> {
    let found = newer(&app).await?;
    Ok(json!({ "current": app.package_info().version.to_string(), "version": found.as_ref().map(|u| &u.version), "notes": found.as_ref().and_then(|u| u.body.as_ref()) }))
}

#[tauri::command]
pub async fn update_install(app: AppHandle) -> Result<(), String> {
    let update = newer(&app).await?.ok_or("Você já está na versão mais nova.")?;
    let (mut received, mut shown) = (0u64, None);
    let progress = |chunk: usize, total: Option<u64>| {
        received += chunk as u64;
        let percent = total.filter(|t| *t > 0).map(|t| received * 100 / t);
        if percent != shown {
            shown = percent;
            let _ = app.emit("atualizacao", percent);
        }
    };
    update.download_and_install(progress, || {}).await.map_err(|e| e.to_string())?;
    app.restart()
}
