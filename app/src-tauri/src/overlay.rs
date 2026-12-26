use crate::error::CommandError;
use crate::state::Lab;
use crate::{look, MAIN_WINDOW};
use exileway_core::Settings;
use serde::Serialize;
use serde_json::{json, Value};
use std::sync::{Arc, Mutex, PoisonError};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const LABEL: &str = "overlay";
const WIDTH: f64 = 440.0;
const MIN_HEIGHT: f64 = 40.0;
const MAX_HEIGHT: f64 = 700.0;
/// Distance between the cursor and the card.
const GAP: f64 = 24.0;

/// Where the cursor was when the shortcut was pressed.
#[derive(Debug, Default)]
pub(crate) struct Anchor(Mutex<Option<PhysicalPosition<f64>>>);

/// What the card shows.
#[derive(Debug, Clone, Serialize)]
#[serde(tag = "status", rename_all = "lowercase")]
pub(crate) enum Measurement {
    Busy,
    Failed {
        error: CommandError,
    },
    /// `others` são os personagens cuja medição ainda vem, por [`show_other`].
    Rated {
        item: Value,
        icons: Value,
        text: String,
        others: Vec<String>,
        tags: Vec<String>,
    },
    /// `pin` é a rota fixada e onde o item está nela; `track`, o que mudou desde a leitura anterior.
    Crafted {
        item: Value,
        icons: Value,
        text: String,
        pin: Value,
        track: Value,
    },
    Counted {
        pile: Value,
        tags: Vec<String>,
    },
    Tab {
        items: usize,
        doubts: usize,
    },
    Reading,
    /// Onde a pessoa está e o que ela já pegou; o texto de cada área sai de `ui/areas.json`.
    Area {
        guide: Value,
    },
}

/// Creates the hidden window. It never takes focus, so the game keeps the keyboard.
pub(crate) fn create(app: &AppHandle) -> tauri::Result<()> {
    WebviewWindowBuilder::new(app, LABEL, WebviewUrl::App("overlay.html".into()))
        .title("ExileWay overlay")
        .inner_size(WIDTH, MIN_HEIGHT)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .resizable(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .focused(false)
        .focusable(false)
        .visible(false)
        .build()?;
    Ok(())
}

pub(crate) fn anchor_to_cursor(app: &AppHandle) {
    *app.state::<Anchor>().0.lock().unwrap_or_else(PoisonError::into_inner) = app.cursor_position().ok();
}

/// Sends the content; the page draws it and calls [`fit_overlay`], which shows the window.
pub(crate) fn show(app: &AppHandle, measurement: Measurement) {
    let _ = app.emit_to(LABEL, "measurement", measurement);
}

/// Icons that arrived after the card; the title tells the page whether that card is still open.
pub(crate) fn show_icons(app: &AppHandle, item: &Value, icons: Value) {
    let _ = app.emit_to(LABEL, "icons", json!({ "title": item["title"], "icons": icons }));
}

/// O item em outro personagem; o texto diz à página se o cartão ainda é o dele.
pub(crate) fn show_other(app: &AppHandle, text: &str, name: &str, item: &Value) {
    let _ = app.emit_to(LABEL, "other", json!({ "text": text, "name": name, "item": item }));
}

/// Start of the card on one axis: after the cursor, or before it when there is no room.
fn place(cursor: f64, size: f64, gap: f64, start: f64, end: f64) -> f64 {
    let after = cursor + gap;
    let spot = if after + size > end { cursor - gap - size } else { after };
    spot.max(start)
}

/// Altura do cartão em uma tela em que cabe `room`.
fn fit_height(wanted: f64, room: f64) -> f64 {
    wanted.min(MAX_HEIGHT).min(room).max(MIN_HEIGHT)
}

/// Shows the window next to the cursor with the height of the card, so nothing transparent is over the game.
/// O que chega depois (`late`) não traz de volta um cartão que a pessoa já fechou.
/// Devolve a altura que coube, na medida da página, para o cartão rolar o que ficar de fora.
#[tauri::command]
pub(crate) fn fit_overlay(window: WebviewWindow, anchor: State<'_, Anchor>, lab: State<'_, Arc<Lab>>, height: f64, late: bool) -> f64 {
    if late && !window.is_visible().unwrap_or(true) {
        return height;
    }
    let Some(at) = *anchor.0.lock().unwrap_or_else(PoisonError::into_inner) else { return height };
    let Ok(Some(screen)) = window.monitor_from_point(at.x, at.y) else { return height };
    let (scale, area) = (screen.scale_factor() * look::zoom(&Settings::load(&lab.root())), screen.work_area());
    let fitted = fit_height(height, f64::from(area.size.height) / scale);
    let (width, height) = (WIDTH * scale, fitted * scale);
    let (left, top) = (f64::from(area.position.x), f64::from(area.position.y));
    let x = place(at.x, width, GAP * scale, left, left + f64::from(area.size.width));
    let y = place(at.y, height, GAP * scale, top, top + f64::from(area.size.height));
    let _ = native::show(&window, PhysicalPosition::new(x as i32, y as i32), PhysicalSize::new(width as u32, height as u32));
    fitted
}

/// Takes the previous card away before a new measurement.
pub(crate) fn dismiss(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(LABEL) {
        let _ = native::hide(&window);
    }
}

#[tauri::command]
pub(crate) fn hide_overlay(window: WebviewWindow) {
    let _ = native::hide(&window);
}

/// Leva o item do cartão ao assistente, que deixa a pergunta pronta e espera a pessoa enviar.
#[tauri::command]
pub(crate) fn ask_about_item(app: AppHandle, window: WebviewWindow, text: String) {
    let _ = app.emit_to(MAIN_WINDOW, "item-question", text);
    if let Some(main) = app.get_webview_window(MAIN_WINDOW) {
        let _ = main.unminimize();
        let _ = native::raise(&main);
    }
    let _ = native::hide(&window);
}

// The window library shows windows with activation, which would take the keyboard from the game.
#[cfg(windows)]
#[allow(unsafe_code)]
mod native {
    use std::sync::atomic::{AtomicBool, Ordering::SeqCst};
    use std::thread;
    use std::time::Duration;
    use tauri::{PhysicalPosition, PhysicalSize, WebviewWindow};
    use windows_sys::Win32::Foundation::{HWND, POINT, RECT};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetAsyncKeyState, VK_ESCAPE, VK_LBUTTON, VK_RBUTTON};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetCursorPos, GetForegroundWindow, GetWindowLongPtrW, GetWindowRect, IsWindowVisible, SetForegroundWindow, SetWindowLongPtrW,
        SetWindowPos, ShowWindow, GWL_EXSTYLE, GWL_STYLE, HWND_TOPMOST, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_SHOWWINDOW, SW_HIDE,
        WS_CAPTION, WS_EX_APPWINDOW, WS_EX_TOOLWINDOW, WS_EX_WINDOWEDGE, WS_MAXIMIZEBOX, WS_MINIMIZEBOX, WS_POPUP, WS_SYSMENU,
        WS_THICKFRAME,
    };

    const FRAME: u32 = WS_CAPTION | WS_SYSMENU | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX;

    const WATCH: Duration = Duration::from_millis(30);
    static WATCHING: AtomicBool = AtomicBool::new(false);

    /// Tiling window managers place any window with a frame in their grid, so the card must not look like one.
    fn make_floating(handle: HWND) {
        // SAFETY: the caller passes a live window of this process.
        unsafe {
            let style = GetWindowLongPtrW(handle, GWL_STYLE) as u32;
            SetWindowLongPtrW(handle, GWL_STYLE, ((style & !FRAME) | WS_POPUP) as isize);
            let extended = GetWindowLongPtrW(handle, GWL_EXSTYLE) as u32;
            SetWindowLongPtrW(handle, GWL_EXSTYLE, ((extended & !(WS_EX_APPWINDOW | WS_EX_WINDOWEDGE)) | WS_EX_TOOLWINDOW) as isize);
        }
    }

    pub(super) fn show(window: &WebviewWindow, at: PhysicalPosition<i32>, size: PhysicalSize<u32>) -> tauri::Result<()> {
        let handle = window.hwnd()?.0;
        let flags = SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_FRAMECHANGED;
        make_floating(handle);
        // SAFETY: the handle belongs to a window that lives as long as the app.
        unsafe { SetWindowPos(handle, HWND_TOPMOST, at.x, at.y, size.width as i32, size.height as i32, flags) };
        if !WATCHING.swap(true, SeqCst) {
            let window = window.clone();
            thread::spawn(move || {
                hide_when_dismissed(&window);
                WATCHING.store(false, SeqCst);
            });
        }
        Ok(())
    }

    /// The card has no focus, so its page never hears about clicks and keys that go to the game.
    fn hide_when_dismissed(window: &WebviewWindow) {
        let Ok(handle) = window.hwnd().map(|h| h.0) else { return };
        // SAFETY: only reads the state of the keyboard and of windows; a closed window reports itself as not visible.
        unsafe {
            let front = GetForegroundWindow();
            while IsWindowVisible(handle) != 0 {
                let clicked = is_down(VK_LBUTTON) || is_down(VK_RBUTTON);
                if (clicked && !is_cursor_over(handle)) || is_down(VK_ESCAPE) || GetForegroundWindow() != front {
                    ShowWindow(handle, SW_HIDE);
                }
                thread::sleep(WATCH);
            }
        }
    }

    fn is_down(key: u16) -> bool {
        // SAFETY: only reads the state of one key.
        unsafe { GetAsyncKeyState(key.into()) < 0 }
    }

    fn is_cursor_over(handle: HWND) -> bool {
        let (mut at, mut card) = (POINT::default(), RECT::default());
        // SAFETY: both structures outlive the calls.
        let known = unsafe { GetCursorPos(&mut at) != 0 && GetWindowRect(handle, &mut card) != 0 };
        known && (card.left..card.right).contains(&at.x) && (card.top..card.bottom).contains(&at.y)
    }

    pub(super) fn hide(window: &WebviewWindow) -> tauri::Result<()> {
        let handle = window.hwnd()?.0;
        // SAFETY: the handle belongs to a window that lives as long as the app.
        unsafe { ShowWindow(handle, SW_HIDE) };
        Ok(())
    }

    /// A biblioteca de janelas, quando o Windows recusa o foco, simula um Alt, que chegaria ao jogo.
    /// shortcut: se o Windows recusar, só o botão da barra de tarefas pisca; rever se acontecer com o jogo aberto.
    pub(super) fn raise(window: &WebviewWindow) -> tauri::Result<()> {
        let handle = window.hwnd()?.0;
        // SAFETY: o identificador é de uma janela que vive tanto quanto o app.
        unsafe { SetForegroundWindow(handle) };
        Ok(())
    }
}

#[cfg(not(windows))]
mod native {
    use tauri::{PhysicalPosition, PhysicalSize, WebviewWindow};

    pub(super) fn show(window: &WebviewWindow, at: PhysicalPosition<i32>, size: PhysicalSize<u32>) -> tauri::Result<()> {
        window.set_size(size)?;
        window.set_position(at)?;
        window.show()
    }

    pub(super) fn hide(window: &WebviewWindow) -> tauri::Result<()> {
        window.hide()
    }

    pub(super) fn raise(window: &WebviewWindow) -> tauri::Result<()> {
        window.set_focus()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn card_stays_on_the_screen() {
        assert_eq!(place(100.0, 380.0, 24.0, 0.0, 1920.0), 124.0);
        assert_eq!(place(1800.0, 380.0, 24.0, 0.0, 1920.0), 1396.0);
        assert_eq!(place(-1900.0, 380.0, 24.0, -1920.0, 0.0), -1876.0);
        assert_eq!(place(200.0, 380.0, 24.0, 0.0, 300.0), 0.0);
    }

    #[test]
    fn a_larger_text_does_not_push_the_card_off_the_screen() {
        assert_eq!(fit_height(900.0, 1040.0), 700.0);
        assert_eq!(fit_height(700.0, 824.0 / 1.5), 824.0 / 1.5);
        assert_eq!(fit_height(10.0, 1040.0), 40.0);
    }

    #[test]
    fn page_receives_a_status() {
        assert_eq!(json!(Measurement::Busy), json!({ "status": "busy" }));
        let failed = Measurement::Failed { error: CommandError::new("no_item", "nothing") };
        assert_eq!(json!(failed)["error"]["code"], "no_item");
    }
}
