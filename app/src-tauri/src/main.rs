//! ExileWay desktop app.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod art;
mod capture;
mod clipboard;
mod commands;
mod error;
mod game;
mod look;
mod migration;
mod native;
mod notice;
mod overlay;
mod presence;
mod screen;
mod shop;
mod state;
mod update;

use exileway_core::{craft_video, library, prices, Root, Settings};
use serde_json::json;
use state::Lab;
use std::sync::Arc;
use std::thread;
use tauri::{Manager, RunEvent, WindowEvent};

const MAIN_WINDOW: &str = "main";

fn main() -> anyhow::Result<()> {
    // Antes de tudo: uma segunda cópia esvaziaria a lixeira da primeira.
    let Some(calls) = native::first_copy(!presence::by_system()) else { return Ok(()) };
    let root = Root::discover()?;
    let ui = root.ui();
    let settings = Settings::load(&root);
    // O Desfazer de uma remoção só vale enquanto o app está aberto.
    library::empty_trash(&root);
    craft_video::forget(&root);
    let lab = Arc::new(Lab::new(root));
    if !settings.craft_key().is_empty() {
        let root = lab.root();
        // Without a build or network, the craft shortcut tries again.
        thread::spawn(move || prices::warm(&root));
    }
    let hidden = presence::starts_hidden(&settings);
    let warming = lab.clone();
    // Path of Building takes seconds to load, so it starts before the first question.
    thread::spawn(move || warming.calc(&[json!({ "name": "base" })]));

    let mut context = tauri::generate_context!();
    let identifier = migration::webview_identifier(&context.config().identifier);
    context.config_mut().identifier = identifier;
    context.config_mut().app.windows[0].visible = !hidden;
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(capture::plugin())
        .manage(lab)
        .manage(overlay::Anchor::default())
        .setup(move |app| {
            overlay::create(app.handle())?;
            // A shortcut in use by another program does not stop the app: the settings screen shows it.
            for key in [settings.capture_key(), settings.craft_key(), settings.tab_key(), settings.area_key()] {
                let _ = capture::replace_shortcut(app.handle(), "", key);
            }
            presence::start(app.handle(), &settings, calls);
            notice::watch(app.handle());
            shop::watch(app.handle());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == MAIN_WINDOW && presence::in_tray(window.app_handle()) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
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
            commands::price_history,
            commands::item_icon,
            commands::import_build,
            commands::read_reference,
            commands::save_reference,
            commands::remove_reference,
            commands::restore_reference,
            commands::reference_changes,
            commands::respec_plan,
            commands::history_list,
            commands::history_version,
            commands::history_compare,
            commands::build_code,
            commands::send_to_pob,
            commands::open_pob,
            commands::use_build,
            commands::use_example,
            commands::game_check,
            commands::game_allow,
            commands::game_forget,
            commands::game_folder,
            commands::game_claim,
            commands::game_events,
            commands::deaths,
            commands::measure_death,
            commands::ledger,
            commands::stash,
            commands::export_ledger,
            commands::item_tags,
            commands::pinned_route,
            commands::wishlist,
            commands::patch_notes,
            commands::check_patches,
            commands::craft_history,
            commands::craft_guides,
            commands::check_craft_guide,
            commands::read_craft_video,
            commands::drop_craft_video,
            commands::area_guide,
            commands::area_names,
            commands::read_stash,
            commands::recollect,
            commands::choices,
            commands::choose,
            commands::ask,
            commands::stop_answer,
            commands::character,
            commands::tree,
            commands::open_link,
            look::look,
            notice::system_notice,
            shop::shop_read,
            shop::shop_account,
            overlay::fit_overlay,
            overlay::hide_overlay,
            overlay::ask_about_item,
            update::update_check,
            update::update_install,
        ])
        .build(context)?
        .run(|app, event| {
            if let RunEvent::Exit = event {
                app.state::<Arc<Lab>>().stop_answer();
            }
        });
    Ok(())
}
