//! A leitura da loja enquanto o app está aberto, e o botão Atualizar da tela Vendas.

use crate::commands::blocking;
use crate::error::Result;
use crate::state::Lab;
use crate::MAIN_WINDOW;
use exileway_core::shop::{self, Asked};
use std::sync::Arc;
use std::thread;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager, State};

/// De quanto em quanto tempo o app vê se está na hora; quem decide a hora é [`shop::update`].
const WATCH: Duration = Duration::from_secs(30);
/// A página diz logo no começo se o personagem em uso é o de exemplo.
const START: Duration = Duration::from_secs(8);

/// Lê mesmo com a janela escondida, quando a página fica quase parada. Desligada, nada sai do computador.
pub(crate) fn watch(app: &AppHandle) {
    let app = app.clone();
    thread::spawn(move || {
        thread::sleep(START);
        let mut asked = Asked::Opening;
        loop {
            // O erro do livro-caixa ou do personagem já aparece nas telas que os usam.
            let _ = read(&app, asked);
            asked = Asked::Clock;
            thread::sleep(WATCH);
        }
    });
}

fn read(app: &AppHandle, asked: Asked) -> Result<bool> {
    let sold = shop::update(&app.state::<Arc<Lab>>().root(), asked)?;
    if let Some(sold) = &sold {
        let _ = app.emit_to(MAIN_WINDOW, "shop-read", sold);
    }
    Ok(sold.is_some())
}

/// Lê a loja agora; falso quando ainda não pode, porque acabou de ler ou o site pediu para esperar.
#[tauri::command]
pub(crate) async fn shop_read(app: AppHandle, lab: State<'_, Arc<Lab>>) -> Result<bool> {
    lab.only_real()?;
    blocking(move || read(&app, Asked::Button)).await
}

/// A conta que o Path of Building usou por último.
#[tauri::command]
pub(crate) async fn shop_account() -> Result<Option<String>> {
    blocking(|| Ok(shop::suggested_account())).await
}
