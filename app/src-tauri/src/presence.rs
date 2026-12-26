//! O app fora da janela: a bandeja, a abertura com o Windows e a reação ao jogo. Tudo vem desligado.

use crate::error::{CommandError, Result};
use crate::native::{self, Calls};
use crate::state::Lab;
use crate::MAIN_WINDOW;
use exileway_core::{Language, OnGame, Settings};
use std::env;
use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
use std::sync::Arc;
use std::thread;
use std::time::Duration;
use tauri::menu::{Menu, MenuBuilder};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, Wry};

const TRAY: &str = "tray";
const OPEN: &str = "open";
const QUIT: &str = "quit";
/// Diz que foi o sistema que abriu o app, e não a pessoa.
const BY_SYSTEM: &str = "--by-system";
const WATCH: Duration = Duration::from_secs(3);

pub(crate) fn by_system() -> bool {
    env::args().any(|arg| arg == BY_SYSTEM)
}

/// Aberto pelo sistema, o app só fica escondido quando há bandeja para trazer a janela de volta.
pub(crate) fn starts_hidden(settings: &Settings) -> bool {
    cfg!(windows) && by_system() && settings.on_game != OnGame::Off
}

pub(crate) fn start(app: &AppHandle, settings: &Settings, calls: Calls) {
    let _ = follow(app, settings);
    if starts_hidden(settings) && !in_tray(app) {
        show_window(app);
    }
    let app = app.clone();
    thread::spawn(move || {
        while calls.wait() {
            show_window(&app);
        }
    });
}

/// Põe em prática o que mudou nas configurações.
pub(crate) fn apply(app: &AppHandle, old: &Settings, new: &Settings) -> Result<()> {
    if old.start_with_system != new.start_with_system {
        let failed = |e| CommandError::new("autostart_failed", e);
        let program = env::current_exe().map_err(failed)?;
        let command = format!("\"{}\" {BY_SYSTEM}", program.display());
        native::start_with_system(new.start_with_system.then_some(command.as_str())).map_err(failed)?;
    }
    follow(app, new).map_err(|e| CommandError::new("tray_failed", e))
}

/// Com a bandeja, fechar a janela só a esconde.
pub(crate) fn in_tray(app: &AppHandle) -> bool {
    app.tray_by_id(TRAY).is_some()
}

pub(crate) fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        let _ = window.show().and_then(|()| window.unminimize()).and_then(|()| window.set_focus());
    }
}

/// Os textos da bandeja: abrir e sair.
fn texts(language: Language, system_in_portuguese: bool) -> [&'static str; 2] {
    if language == Language::Pt || language == Language::System && system_in_portuguese {
        ["Abrir o ExileWay", "Sair"]
    } else {
        ["Open ExileWay", "Quit"]
    }
}

fn menu(app: &AppHandle, language: Language) -> tauri::Result<Menu<Wry>> {
    let [open, quit] = texts(language, native::speaks_portuguese());
    MenuBuilder::new(app).text(OPEN, open).text(QUIT, quit).build()
}

fn follow(app: &AppHandle, settings: &Settings) -> tauri::Result<()> {
    if settings.on_game == OnGame::Off {
        app.remove_tray_by_id(TRAY);
        return Ok(());
    }
    if let Some(tray) = app.tray_by_id(TRAY) {
        return tray.set_menu(Some(menu(app, settings.language)?));
    }
    // No Linux o ícone depende de uma biblioteca que pode faltar, e a falta dela derruba o app.
    if !cfg!(windows) {
        return Ok(());
    }
    let menu = menu(app, settings.language)?;
    let mut tray = TrayIconBuilder::with_id(TRAY).tooltip("ExileWay").menu(&menu).show_menu_on_left_click(false);
    if let Some(icon) = app.default_window_icon() {
        tray = tray.icon(icon.clone());
    }
    tray.on_menu_event(|app, event| match event.id().as_ref() {
        OPEN => show_window(app),
        QUIT => app.exit(0),
        _ => {}
    })
    .on_tray_icon_event(|tray, event| {
        if matches!(event, TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. }) {
            show_window(tray.app_handle());
        }
    })
    .build(app)?;
    watch(app);
    Ok(())
}

/// Acompanha o jogo enquanto houver bandeja.
fn watch(app: &AppHandle) {
    static WATCHING: AtomicBool = AtomicBool::new(false);
    if WATCHING.swap(true, SeqCst) {
        return;
    }
    let app = app.clone();
    thread::spawn(move || {
        let mut open = native::game_running();
        while in_tray(&app) {
            thread::sleep(WATCH);
            let now = native::game_running();
            if now.is_none() || now == open {
                continue;
            }
            open = now;
            if now == Some(false) {
                let _ = app.emit_to(MAIN_WINDOW, "game-closed", ());
            } else if Settings::load(&app.state::<Arc<Lab>>().root()).on_game == OnGame::Window {
                show_window(&app);
            }
        }
        WATCHING.store(false, SeqCst);
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_tray_speaks_the_chosen_language() {
        let quit = |language, system| texts(language, system)[1];
        assert_eq!((quit(Language::Pt, false), quit(Language::En, true)), ("Sair", "Quit"));
        assert_eq!((quit(Language::System, true), quit(Language::System, false)), ("Sair", "Quit"));
    }
}
