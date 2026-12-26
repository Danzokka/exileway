use crate::clipboard;
use crate::error::{CommandError, Result};
use crate::game::{self, CopyError, Detail};
use crate::overlay::{self, Measurement};
use crate::screen;
use crate::state::Lab;
use crate::MAIN_WINDOW;
use exileway_core::{stash_tab, Settings};
use serde_json::{json, Value};
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::sync::Arc;
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::plugin::TauriPlugin;
use tauri::{AppHandle, Emitter, Manager, Wry};
use tauri_plugin_global_shortcut::{Builder, GlobalShortcutExt, Shortcut, ShortcutState};

/// Time for a card that was open to leave the screen.
const CARD_GONE: Duration = Duration::from_millis(80);
/// O Path of Building retém memória a cada troca de personagem; reabrir o motor a devolve.
const ROUNDS_PER_ENGINE: u64 = 8;
/// Tempo sem medir até o motor dos outros personagens fechar e devolver a memória ao jogo.
const OTHERS_IDLE: Duration = Duration::from_secs(120);

/// O registro dos apertos recomeça quando passa disto.
const MAX_LOG: u64 = 1024 * 1024;

/// Measures once for each press: repeats of a held key and presses during a measurement are ignored.
pub(crate) fn plugin() -> TauriPlugin<Wry> {
    let (held, measuring) = (AtomicBool::new(false), Arc::new(AtomicBool::new(false)));
    Builder::new()
        .with_handler(move |app, shortcut, event| match event.state() {
            ShortcutState::Released => held.store(false, SeqCst),
            ShortcutState::Pressed if !held.swap(true, SeqCst) && !measuring.swap(true, SeqCst) => {
                let (app, measuring, shortcut) = (app.clone(), measuring.clone(), *shortcut);
                thread::spawn(move || {
                    let settings = Settings::load(&app.state::<Arc<Lab>>().root());
                    let is = |key| parse(key).ok().flatten() == Some(shortcut);
                    if is(settings.tab_key()) {
                        read_tab(&app);
                    } else if is(settings.area_key()) {
                        show_area(&app);
                    } else if is(settings.craft_key()) {
                        craft(&app, shortcut);
                    } else {
                        measure(&app, shortcut);
                    }
                    measuring.store(false, SeqCst);
                });
            }
            ShortcutState::Pressed => {}
        })
        .build()
}

/// Text of the item under the cursor, with the card already showing that something is happening.
fn take_item(app: &AppHandle, detail: Detail, shortcut: Shortcut) -> Option<String> {
    overlay::dismiss(app);
    overlay::anchor_to_cursor(app);
    let started = Instant::now();
    let copied = game::copy_item(detail, letter(shortcut));
    let outcome = copied.as_ref().map_or_else(|e| format!("{e:?}"), |_| "copied".into());
    log(app, &format!("{outcome} in {} ms", started.elapsed().as_millis()));
    let text = match copied {
        Ok(copied) => {
            if copied.by_app {
                let (app, text) = (app.clone(), copied.text.clone());
                thread::spawn(move || log(&app, &clipboard::forget(&text)));
            }
            copied.text
        }
        Err(error) => {
            let error = CommandError::from(error);
            let _ = app.emit_to(MAIN_WINDOW, "capture-failed", &error);
            overlay::show(app, Measurement::Failed { error });
            return None;
        }
    };
    overlay::show(app, Measurement::Busy);
    Some(text)
}

/// Reads the open tab from one picture of the game. Nothing is typed or clicked, and the picture is not saved.
fn read_tab(app: &AppHandle) {
    overlay::dismiss(app);
    overlay::anchor_to_cursor(app);
    thread::sleep(CARD_GONE);
    let Some(picture) = screen::stash_side() else {
        return fail_tab(app, CommandError::new("game_not_in_front", "the game is not in front"));
    };
    overlay::show(app, Measurement::Reading);
    let started = Instant::now();
    match stash_tab::read(&app.state::<Arc<Lab>>().root(), &picture) {
        Ok(tab) => {
            let squares = tab["squares"].as_array().map(Vec::as_slice).unwrap_or_default();
            let known = squares.iter().filter(|s| s["names"].as_array().is_some_and(|n| !n.is_empty()));
            let (items, doubts) = known.fold((0, 0), |(all, bad), s| (all + 1, bad + usize::from(s["sure"] == false)));
            log(app, &format!("tab with {items} items in {} ms", started.elapsed().as_millis()));
            overlay::show(app, Measurement::Tab { items, doubts });
            let _ = app.emit_to(MAIN_WINDOW, "tab-read", &tab);
        }
        Err(error) => fail_tab(app, error.into()),
    }
}

/// O que importa na área atual. Nada é copiado nem digitado no jogo.
fn show_area(app: &AppHandle) {
    overlay::dismiss(app);
    overlay::anchor_to_cursor(app);
    let guide = app.state::<Arc<Lab>>().area_guide(None);
    log(
        app,
        &guide.as_ref().map_or_else(|e| format!("area failed: {}", json!(e)["code"]), |g| format!("area: log {}", g["here"]["state"])),
    );
    overlay::show(app, guide.map_or_else(|error| Measurement::Failed { error }, |guide| Measurement::Area { guide }));
}

fn fail_tab(app: &AppHandle, error: CommandError) {
    log(app, &format!("tab failed: {}", json!(error)["code"]));
    let _ = app.emit_to(MAIN_WINDOW, "capture-failed", &error);
    overlay::show(app, Measurement::Failed { error });
}

fn craft(app: &AppHandle, shortcut: Shortcut) {
    let Some(text) = take_item(app, Detail::Full, shortcut) else { return };
    let lab = app.state::<Arc<Lab>>();
    let item = match lab.tool("craft_route", &json!({ "text": text })) {
        Ok(item) => item,
        Err(error) => return overlay::show(app, Measurement::Failed { error }),
    };
    let pin = lab.pinned_route(&text, &item);
    // O cartão mostra os passos mesmo quando o arquivo da sequência não abre.
    let track = lab.craft_history(Some((&text, &item)), None).map_or_else(|error| json!({ "error": error }), |view| json!(view));
    let icons = lab.craft_icons(&item, &pin, false);
    let missing = icons.as_object().is_some_and(|i| i.values().any(Value::is_null));
    overlay::show(app, Measurement::Crafted { item: item.clone(), icons, text, pin: pin.clone(), track });
    if missing {
        let (app, lab) = (app.clone(), Arc::clone(&lab));
        thread::spawn(move || overlay::show_icons(&app, &item, lab.craft_icons(&item, &pin, true)));
    }
}

fn measure(app: &AppHandle, shortcut: Shortcut) {
    let Some(text) = take_item(app, Detail::Plain, shortcut) else { return };
    let lab = app.state::<Arc<Lab>>();
    if let Some(counted) = lab.count(&text) {
        return match counted {
            Ok(pile) => {
                let _ = app.emit_to(MAIN_WINDOW, "stack-captured", &pile);
                let tags = lab.pile_tags(pile["stack"]["name"].as_str().unwrap_or_default());
                overlay::show(app, Measurement::Counted { pile, tags });
            }
            Err(error) => overlay::show(app, Measurement::Failed { error }),
        };
    }
    let _ = app.emit_to(MAIN_WINDOW, "item-captured", json!({ "text": text }));
    let item = match lab.rate(&text) {
        Ok(item) => item,
        Err(error) => return overlay::show(app, Measurement::Failed { error }),
    };
    let icons = lab.icons(&item, false);
    let missing = icons["item"].is_null();
    // O texto que o motor não entende para um personagem não serve para nenhum.
    let others = if item["error"]["code"] == "unknown_item" { Vec::new() } else { lab.others() };
    let tags = lab.item_tags(&text, &item);
    overlay::show(app, Measurement::Rated { item: item.clone(), icons, text: text.clone(), others: others.clone(), tags });
    if !others.is_empty() {
        let (app, lab) = (app.clone(), Arc::clone(&lab));
        thread::spawn(move || measure_others(&app, &lab, &text, &others));
    }
    if missing {
        let (app, lab) = (app.clone(), Arc::clone(&lab));
        thread::spawn(move || overlay::show_icons(&app, &item, lab.icons(&item, true)));
    }
}

/// Depois do cartão pronto, mede o item nos outros personagens; um aperto novo interrompe o anterior.
fn measure_others(app: &AppHandle, lab: &Lab, text: &str, others: &[String]) {
    let turn = lab.next_turn();
    for name in others {
        let started = Instant::now();
        let Some(rated) = lab.rate_other(turn, name, text) else { return };
        log(app, &format!("other character in {} ms", started.elapsed().as_millis()));
        overlay::show_other(app, text, name, &rated.unwrap_or_else(|error| json!({ "error": error })));
    }
    if !turn.is_multiple_of(ROUNDS_PER_ENGINE) {
        thread::sleep(OTHERS_IDLE);
    }
    lab.close_others(turn);
}

/// Windows code of the key, which for letters and digits is the character itself.
fn letter(shortcut: Shortcut) -> Option<u16> {
    let name = shortcut.key.to_string();
    let character = name.strip_prefix("Key").or_else(|| name.strip_prefix("Digit"))?;
    character.bytes().next().map(u16::from)
}

/// Leaves a trace of each press, without the item, to explain a shortcut that failed inside the game.
fn log(app: &AppHandle, line: &str) {
    let path = app.state::<Arc<Lab>>().root().as_path().join("cache").join("shortcut.log");
    if fs::metadata(&path).is_ok_and(|log| log.len() > MAX_LOG) {
        let _ = fs::remove_file(&path);
    }
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        let now = SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or_default().as_secs();
        let _ = writeln!(file, "{now} {} {line}", env!("CARGO_PKG_VERSION"));
    }
}

impl From<CopyError> for CommandError {
    fn from(error: CopyError) -> Self {
        match error {
            CopyError::NoItem => CommandError::new("no_item", "no item under the cursor"),
            CopyError::NotAnItem => CommandError::new("not_an_item", "the clipboard does not have an item"),
            CopyError::NotInEnglish => CommandError::new("not_in_english", "the game is not in English"),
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
    fn letter_of_the_shortcut_is_its_windows_code() {
        let code = |key: &str| letter(parse(key).unwrap().unwrap());
        assert_eq!(code("Alt+KeyX"), Some(0x58));
        assert_eq!(code("Ctrl+Digit4"), Some(0x34));
        assert_eq!(code("F8"), None);
    }

    #[test]
    fn shortcut_needs_a_modifier() {
        assert!(parse("KeyX").is_err());
        assert!(parse("Alt+Nothing").is_err());
        assert!(parse("F8").unwrap().is_some());
        assert!(parse("").unwrap().is_none());
        assert!(parse(DEFAULT_CAPTURE_KEY).unwrap().is_some());
    }
}
