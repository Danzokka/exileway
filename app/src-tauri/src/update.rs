use crate::error::{CommandError, Result};
use crate::state::Lab;
use serde_json::{json, Value};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_updater::{Error, Update, UpdaterExt};

fn failed(error: Error) -> CommandError {
    CommandError::new("update_failed", error)
}

async fn newer(app: &AppHandle) -> Result<Option<Update>> {
    app.updater().map_err(failed)?.check().await.map_err(failed)
}

#[tauri::command]
pub(crate) async fn update_check(app: AppHandle) -> Result<Value> {
    let found = newer(&app).await?;
    Ok(json!({
        "current": app.package_info().version.to_string(),
        "version": found.as_ref().map(|u| &u.version),
        "notes": found.as_ref().and_then(|u| u.body.as_ref()),
    }))
}

#[tauri::command]
pub(crate) async fn update_install(app: AppHandle) -> Result<()> {
    let update = newer(&app).await?.ok_or_else(|| CommandError::new("up_to_date", "already on the newest version"))?;
    let (mut received, mut shown) = (0u64, None);
    let progress = |chunk: usize, total: Option<u64>| {
        received += chunk as u64;
        let percent = total.filter(|t| *t > 0).map(|t| received * 100 / t);
        if percent != shown {
            shown = percent;
            let _ = app.emit("update-progress", percent);
        }
    };
    // O instalador encerra o app sem passar pela saída normal.
    update.download_and_install(progress, || app.state::<Arc<Lab>>().stop_answer()).await.map_err(failed)?;
    app.restart()
}
