//! Idioma, contraste, fonte e tamanho do texto das duas janelas.

use crate::state::Lab;
use exileway_core::Settings;
use serde_json::{json, Value};
use std::sync::Arc;
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};

fn for_page(settings: &Settings) -> Value {
    json!({ "language": settings.language, "contrast": settings.contrast, "easyFont": settings.easy_font, "textSize": settings.text_size() })
}

/// Quanto a página desta pessoa é ampliada.
pub(crate) fn zoom(settings: &Settings) -> f64 {
    f64::from(settings.text_size()) / 100.0
}

/// A aparência escolhida. Cada página pede a dela ao abrir, e é aí que a janela ganha o tamanho.
#[tauri::command]
pub(crate) fn look(window: WebviewWindow, lab: State<'_, Arc<Lab>>) -> Value {
    let settings = Settings::load(&lab.root());
    let _ = window.set_zoom(zoom(&settings));
    for_page(&settings)
}

/// Leva a escolha nova às janelas abertas.
pub(crate) fn apply(app: &AppHandle, settings: &Settings) {
    for window in app.webview_windows().values() {
        let _ = window.set_zoom(zoom(settings));
    }
    let _ = app.emit("look", for_page(settings));
}
