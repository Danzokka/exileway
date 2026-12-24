use crate::error::{CommandError, Result};
use crate::game::{self, CopyError};
use crate::overlay::{self, Measurement};
use crate::state::Lab;
use crate::MAIN_WINDOW;
use serde_json::json;
use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::sync::Arc;
use std::thread;
use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Emitter, Manager, Wry};
use tauri_plugin_global_shortcut::{Builder, GlobalShortcutExt, Shortcut, ShortcutState};

/// Measures once for each press: repeats of a held key and presses during a measurement are ignored.
pub(crate) fn plugin() -> TauriPlugin<Wry> {
    let (held, measuring) = (AtomicBool::new(false), Arc::new(AtomicBool::new(false)));
    Builder::new()
        .with_handler(move |app, _, event| match event.state() {
            ShortcutState::Released => held.store(false, SeqCst),
            ShortcutState::Pressed if !held.swap(true, SeqCst) && !measuring.swap(true, SeqCst) => {
                let (app, measuring) = (app.clone(), measuring.clone());
                thread::spawn(move || {
                    measure(&app);
                    measuring.store(false, SeqCst);
                });
            }
            ShortcutState::Pressed => {}
        })
        .build()
}

fn measure(app: &AppHandle) {
    overlay::dismiss(app);
    overlay::anchor_to_cursor(app);
    let text = match game::copy_item() {
        Ok(text) => text,
        Err(error) => return overlay::show(app, Measurement::Failed { error: error.into() }),
    };
    overlay::show(app, Measurement::Busy);
    let _ = app.emit_to(MAIN_WINDOW, "item-captured", json!({ "text": text }));
    let measured = app.state::<Arc<Lab>>().rate(&text);
    overlay::show(app, measured.map_or_else(|error| Measurement::Failed { error }, |item| Measurement::Rated { item }));
}

impl From<CopyError> for CommandError {
    fn from(error: CopyError) -> Self {
        match error {
            CopyError::NoItem => CommandError::new("no_item", "no item under the cursor"),
            CopyError::NotAnItem => CommandError::new("not_an_item", "the clipboard does not have an item"),
            CopyError::ClipboardBusy => CommandError::new("clipboard_busy", "another program is using the clipboard"),
        }
    }
}

/// An empty text means that the shortcut is off.
fn parse(key: &str) -> Result<Option<Shortcut>> {
    if key.is_empty() {
        return Ok(None);
    }
    let shortcut: Shortcut = key.parse().map_err(|e| CommandError::new("shortcut_invalid", e).with(json!({ "key": key })))?;
    if shortcut.mods.is_empty() && !key.starts_with('F') {
        return Err(CommandError::new("shortcut_needs_modifier", "use Ctrl, Alt or Shift with the key"));
    }
    Ok(Some(shortcut))
}

/// False when another program already uses the shortcut.
pub(crate) fn is_working(app: &AppHandle, key: &str) -> bool {
    parse(key).ok().flatten().is_none_or(|k| app.global_shortcut().is_registered(k))
}

/// Changes the shortcut in effect; if the new one cannot be used, the old one stays.
pub(crate) fn replace_shortcut(app: &AppHandle, old: &str, new: &str) -> Result<()> {
    let (shortcuts, old, next) = (app.global_shortcut(), parse(old).ok().flatten(), parse(new)?);
    let in_use = |e| CommandError::new("shortcut_in_use", e).with(json!({ "key": new }));
    if let Some(next) = next.filter(|k| !shortcuts.is_registered(*k)) {
        shortcuts.register(next).map_err(in_use)?;
    }
    match old.filter(|k| Some(*k) != next && shortcuts.is_registered(*k)) {
        Some(old) => shortcuts.unregister(old).map_err(|e| CommandError::new("internal", e)),
        None => Ok(()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use exileway_core::DEFAULT_CAPTURE_KEY;

    #[test]
    fn shortcut_needs_a_modifier() {
        assert!(parse("KeyX").is_err());
        assert!(parse("Alt+Nothing").is_err());
        assert!(parse("F8").unwrap().is_some());
        assert!(parse("").unwrap().is_none());
        assert!(parse(DEFAULT_CAPTURE_KEY).unwrap().is_some());
    }
}
