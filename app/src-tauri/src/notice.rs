//! O que chega à pessoa com o app atrás do jogo: o que o log traz de novo e a notificação do Windows.

use crate::error::{CommandError, Result};
use crate::state::Lab;
use crate::{native, presence, MAIN_WINDOW};
use exileway_core::game_log::Event;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::sync::Arc;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

const WATCH: Duration = Duration::from_secs(5);

/// Tipos de aviso; a tela decide quais estão ligados.
#[derive(Debug, Clone, Copy, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub(crate) enum Kind {
    Offer,
    Trade,
    Price,
    Version,
    Patch,
    Death,
    Sold,
}

/// Lê o log mesmo com a janela escondida, quando a página fica quase parada. Sem permissão, nada é lido.
pub(crate) fn watch(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || {
        let lab = Arc::clone(&app.state::<Arc<Lab>>());
        let mut measured = None;
        loop {
            thread::sleep(WATCH);
            // O erro de leitura já aparece nas telas que usam o log.
            let news = lab.game_log().news().unwrap_or_default();
            let death = lab.game_log().last_death().unwrap_or_default();
            if !news.is_empty() {
                let count = |wanted: fn(&Event) -> bool| news.iter().filter(|event| wanted(event)).count();
                let (offers, deaths) = (count(|e| matches!(e, Event::Offer)), count(|e| matches!(e, Event::Death { .. })));
                let news = json!({ "offer": offers, "trade": news.len() - offers - deaths, "deaths": deaths, "death": death });
                let _ = app.emit_to(MAIN_WINDOW, "game-news", news);
            }
            // Uma tentativa por morte; se falhar, a tela diz por quê e deixa tentar de novo.
            if let Some(death) = death.filter(|death| measured.as_ref() != Some(&death.at)) {
                measured = Some(death.at.clone());
                let lab = Arc::clone(&lab);
                thread::spawn(move || lab.measure_death());
            }
        }
    });
}

/// Mostra o aviso pelo Windows; o clique traz a janela e diz à página o que abrir.
#[tauri::command]
pub(crate) async fn system_notice(app: AppHandle, kind: Kind, text: String) -> Result<()> {
    let tag = format!("{kind:?}");
    let clicked = move || {
        presence::show_window(&app);
        let _ = app.emit_to(MAIN_WINDOW, "notice-opened", kind);
    };
    native::show_notice(&tag, &text, clicked).map_err(|e| CommandError::new("notice_failed", e))
}
