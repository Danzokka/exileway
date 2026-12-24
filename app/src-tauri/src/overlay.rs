use crate::error::CommandError;
use serde::Serialize;
use serde_json::Value;
use std::sync::{Mutex, PoisonError};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const LABEL: &str = "overlay";
const WIDTH: f64 = 380.0;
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
    Failed { error: CommandError },
    Rated { item: Value },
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

/// Start of the card on one axis: after the cursor, or before it when there is no room.
fn place(cursor: f64, size: f64, gap: f64, start: f64, end: f64) -> f64 {
    let after = cursor + gap;
    let spot = if after + size > end { cursor - gap - size } else { after };
    spot.max(start)
}

/// Shows the window next to the cursor with the height of the card, so nothing transparent is over the game.
#[tauri::command]
pub(crate) fn fit_overlay(window: WebviewWindow, anchor: State<'_, Anchor>, height: f64) {
    let Some(at) = *anchor.0.lock().unwrap_or_else(PoisonError::into_inner) else { return };
    let Ok(Some(screen)) = window.monitor_from_point(at.x, at.y) else { return };
    let (scale, area) = (screen.scale_factor(), screen.work_area());
    let (width, height) = (WIDTH * scale, height.clamp(MIN_HEIGHT, MAX_HEIGHT) * scale);
    let (left, top) = (f64::from(area.position.x), f64::from(area.position.y));
    let x = place(at.x, width, GAP * scale, left, left + f64::from(area.size.width));
    let y = place(at.y, height, GAP * scale, top, top + f64::from(area.size.height));
    let _ = native::show(&window, PhysicalPosition::new(x as i32, y as i32), PhysicalSize::new(width as u32, height as u32));
}

#[tauri::command]
pub(crate) fn hide_overlay(window: WebviewWindow) {
    let _ = native::hide(&window);
}

// The window library shows windows with activation, which would take the keyboard from the game.
#[cfg(windows)]
#[allow(unsafe_code)]
mod native {
    use tauri::{PhysicalPosition, PhysicalSize, WebviewWindow};
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos, ShowWindow, GWL_EXSTYLE, GWL_STYLE, HWND_TOPMOST, SWP_FRAMECHANGED,
        SWP_NOACTIVATE, SWP_SHOWWINDOW, SW_HIDE, WS_CAPTION, WS_EX_APPWINDOW, WS_EX_TOOLWINDOW, WS_EX_WINDOWEDGE, WS_MAXIMIZEBOX,
        WS_MINIMIZEBOX, WS_POPUP, WS_SYSMENU, WS_THICKFRAME,
    };

    const FRAME: u32 = WS_CAPTION | WS_SYSMENU | WS_THICKFRAME | WS_MINIMIZEBOX | WS_MAXIMIZEBOX;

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
        Ok(())
    }

    pub(super) fn hide(window: &WebviewWindow) -> tauri::Result<()> {
        let handle = window.hwnd()?.0;
        // SAFETY: the handle belongs to a window that lives as long as the app.
        unsafe { ShowWindow(handle, SW_HIDE) };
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
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn card_stays_on_the_screen() {
        assert_eq!(place(100.0, 380.0, 24.0, 0.0, 1920.0), 124.0);
        assert_eq!(place(1800.0, 380.0, 24.0, 0.0, 1920.0), 1396.0);
        assert_eq!(place(-1900.0, 380.0, 24.0, -1920.0, 0.0), -1876.0);
        assert_eq!(place(200.0, 380.0, 24.0, 0.0, 300.0), 0.0);
    }

    #[test]
    fn page_receives_a_status() {
        assert_eq!(json!(Measurement::Busy), json!({ "status": "busy" }));
        let failed = Measurement::Failed { error: CommandError::new("no_item", "nothing") };
        assert_eq!(json!(failed)["error"]["code"], "no_item");
    }
}
