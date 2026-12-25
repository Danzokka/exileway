//! ExileWay desktop app.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod art;
mod capture;
mod clipboard;
mod commands;
mod error;
mod game;
mod migration;
mod overlay;
mod screen;
mod state;
mod update;

use exileway_core::{prices, Root, Settings};
use serde_json::json;
use state::Lab;
use std::sync::Arc;
use std::thread;
use tauri::{Manager, WindowEvent};

const MAIN_WINDOW: &str = "main";

fn main() -> anyhow::Result<()> {
    let root = Root::discover()?;
    let ui = root.ui();
    let settings = Settings::load(&root);
    let lab = Arc::new(Lab::new(root));
    if !settings.craft_key().is_empty() {
        let root = lab.root().clone();
        // Without a build or network, the craft shortcut tries again.
        thread::spawn(move || prices::warm(&root));
    }
    let warming = lab.clone();
    // Path of Building takes seconds to load, so it starts before the first question.
    thread::spawn(move || warming.calc(&[json!({ "name": "base" })]));

    let mut context = tauri::generate_context!();
    let identifier = migration::webview_identifier(&context.config().identifier);
    context.config_mut().identifier = identifier;
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(capture::plugin())
        .manage(lab)
        .manage(overlay::Anchor::default())
        .setup(move |app| {
            overlay::create(app.handle())?;
            // A shortcut in use by another program does not stop the app: the settings screen shows it.
            for key in [settings.capture_key(), settings.craft_key(), settings.tab_key()] {
                let _ = capture::replace_shortcut(app.handle(), "", key);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // The hidden overlay window would keep the process alive.
            if window.label() == MAIN_WINDOW && matches!(event, WindowEvent::Destroyed) {
                window.app_handle().exit(0);
            }
        })
        .register_uri_scheme_protocol("art", move |_, request| art::respond(&ui, &request))
        .invoke_handler(tauri::generate_handler![
            commands::health,
            commands::calc,
            commands::tool,
            commands::item_icon,
            commands::import_build,
            commands::build_code,
            commands::send_to_pob,
            commands::open_pob,
            commands::use_build,
            commands::game_check,
            commands::game_allow,
            commands::game_forget,
            commands::game_folder,
            commands::game_claim,
            commands::read_stash,
            commands::recollect,
            commands::choices,
            commands::choose,
            commands::ask,
            commands::stop_answer,
            commands::character,
            commands::tree,
            commands::open_link,
            overlay::fit_overlay,
            overlay::hide_overlay,
            update::update_check,
            update::update_install,
        ])
        .run(context)?;
    Ok(())
}
