//! The only contact with the game: one copy and one read of the item for each key press, as GGG allows.

use crate::clipboard::{self, Saved};
use exileway_pob::Item;

/// Text of an item, and whether the app was the one that copied it.
#[derive(Debug)]
pub(crate) struct Copied {
    pub(crate) text: String,
    pub(crate) by_app: bool,
}

/// Why there is no item to measure.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum CopyError {
    /// The game copied nothing.
    NoItem,
    /// The clipboard has something else.
    NotAnItem,
    /// O jogo está em outro idioma.
    NotInEnglish,
    /// Another program held the clipboard the whole time.
    ClipboardBusy,
}

/// How much the copied text says about the item.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Detail {
    /// Only the lines of the item.
    Plain,
    /// Also the name, the side and the tier of each mod.
    Full,
}

/// Copies the item under the cursor and gives the clipboard back. Outside the game nothing is typed, and what the
/// player already copied counts. `letter` is the key of the shortcut, when it is a letter or a digit.
pub(crate) fn copy_item(detail: Detail, letter: Option<u16>) -> Result<Copied, CopyError> {
    if !is_in_front() {
        return read_item().map(|text| Copied { text, by_app: false });
    }
    copy_over(Saved::take(), || input::copy(detail, letter))
}

/// Sem ter guardado o que a pessoa copiou, nada é digitado: a cópia do item apagaria o que é dela.
fn copy_over(saved: Result<Saved, arboard::Error>, copy: impl FnOnce() -> bool) -> Result<Copied, CopyError> {
    let saved = saved.map_err(|_| CopyError::ClipboardBusy)?;
    if !copy() {
        return Err(CopyError::NoItem);
    }
    let text = read_item();
    saved.restore();
    text.map(|text| Copied { text, by_app: true })
}

pub(crate) fn is_in_front() -> bool {
    input::is_game_in_front()
}

fn read_item() -> Result<String, CopyError> {
    match clipboard::retry(arboard::Clipboard::get_text) {
        Ok(text) if Item::is_copied(&text) => Ok(text),
        Ok(text) if Item::is_translated(&text) => Err(CopyError::NotInEnglish),
        Err(arboard::Error::ClipboardOccupied) => Err(CopyError::ClipboardBusy),
        _ => Err(CopyError::NotAnItem),
    }
}

#[cfg(windows)]
#[allow(unsafe_code)]
mod input {
    use super::Detail;
    use std::thread::sleep;
    use std::time::Duration;
    use windows_sys::Win32::System::DataExchange::GetClipboardSequenceNumber;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, MapVirtualKeyW, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, MAPVK_VK_TO_VSC,
        VK_CONTROL, VK_MENU, VK_SHIFT,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowTextW};

    const TITLES: [&str; 2] = ["Path of Exile", "Path of Exile 2"];
    const KEY_C: u16 = 0x43;
    const POLL: Duration = Duration::from_millis(20);
    const POLLS: usize = 40;
    /// The game reads the keyboard once per frame and misses a key that goes down and up inside one.
    const HOLD: Duration = Duration::from_millis(60);
    const RELEASE_POLLS: usize = 25;

    pub(super) fn is_game_in_front() -> bool {
        let mut title = [0u16; 64];
        // SAFETY: the buffer outlives the call, and its real length is passed.
        let len = unsafe { GetWindowTextW(GetForegroundWindow(), title.as_mut_ptr(), title.len() as i32) };
        TITLES.contains(&String::from_utf16_lossy(&title[..len.max(0) as usize]).as_str())
    }

    fn key(code: u16, up: bool) -> INPUT {
        // SAFETY: only translates a key code.
        let scan = unsafe { MapVirtualKeyW(code.into(), MAPVK_VK_TO_VSC) } as u16;
        let ki = KEYBDINPUT { wVk: code, wScan: scan, dwFlags: if up { KEYEVENTF_KEYUP } else { 0 }, time: 0, dwExtraInfo: 0 };
        INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki } }
    }

    fn send(keys: &[INPUT]) {
        // SAFETY: pointer, count and element size describe the slice.
        unsafe { SendInput(keys.len() as u32, keys.as_ptr(), size_of::<INPUT>() as i32) };
    }

    fn clipboard_version() -> u32 {
        // SAFETY: no arguments and no preconditions.
        unsafe { GetClipboardSequenceNumber() }
    }

    /// With the shortcut still down the game sees Alt or the letter together with Ctrl+C and may ignore the copy.
    fn wait_for_release(shortcut: &[u16]) {
        // SAFETY: only reads the state of the keyboard.
        let is_held = || shortcut.iter().any(|code| unsafe { GetAsyncKeyState((*code).into()) } < 0);
        for _ in 0..RELEASE_POLLS {
            if !is_held() {
                return;
            }
            sleep(POLL);
        }
    }

    /// Presses Ctrl+C once, or Ctrl+Alt+C for the full text, and waits until the clipboard changes and settles.
    pub(super) fn copy(detail: Detail, letter: Option<u16>) -> bool {
        let shortcut: Vec<u16> = [VK_CONTROL, VK_MENU, VK_SHIFT].into_iter().chain(letter).collect();
        wait_for_release(&shortcut);
        let before = clipboard_version();
        // Alt may still be down and blocks the copy. Ctrl goes first: Alt released alone would open the window menu.
        send(&[key(VK_CONTROL, false), key(VK_MENU, detail == Detail::Plain), key(VK_SHIFT, true)]);
        sleep(HOLD);
        send(&[key(KEY_C, false)]);
        sleep(HOLD);
        send(&[key(KEY_C, true), key(VK_MENU, true), key(VK_CONTROL, true)]);
        // The number changes when the clipboard is emptied, before the text is there.
        let mut last = before;
        for _ in 0..POLLS {
            sleep(POLL);
            let now = clipboard_version();
            if now != before && now == last {
                return true;
            }
            last = now;
        }
        last != before
    }
}

#[cfg(not(windows))]
mod input {
    use super::Detail;

    pub(super) fn is_game_in_front() -> bool {
        false
    }

    pub(super) fn copy(_: Detail, _: Option<u16>) -> bool {
        false
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nothing_is_copied_over_what_could_not_be_saved() {
        let copied = copy_over(Err(arboard::Error::ClipboardOccupied), || panic!("a cópia apagaria o que é da pessoa"));
        assert_eq!(copied.unwrap_err(), CopyError::ClipboardBusy);
    }
}
