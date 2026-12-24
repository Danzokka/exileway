//! The only contact with the game: one copy and one clipboard read for each key press, as GGG allows.

use exileway_pob::Item;

/// Why there is no item to measure.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum CopyError {
    /// The game copied nothing.
    NoItem,
    /// The clipboard has something else.
    NotAnItem,
}

/// Copies the item under the cursor. Outside the game nothing is typed, and what the player already copied counts.
pub(crate) fn copy_item() -> Result<String, CopyError> {
    if input::is_game_in_front() && !input::copy() {
        return Err(CopyError::NoItem);
    }
    let text = arboard::Clipboard::new().and_then(|mut c| c.get_text()).unwrap_or_default();
    if Item::is_copied(&text) {
        Ok(text)
    } else {
        Err(CopyError::NotAnItem)
    }
}

#[cfg(windows)]
#[allow(unsafe_code)]
mod input {
    use std::thread::sleep;
    use std::time::Duration;
    use windows_sys::Win32::System::DataExchange::GetClipboardSequenceNumber;
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
        MapVirtualKeyW, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, MAPVK_VK_TO_VSC, VK_CONTROL, VK_MENU,
        VK_SHIFT,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{GetForegroundWindow, GetWindowTextW};

    const TITLES: [&str; 2] = ["Path of Exile", "Path of Exile 2"];
    const KEY_C: u16 = 0x43;
    const POLL: Duration = Duration::from_millis(20);
    const POLLS: usize = 25;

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

    fn clipboard_version() -> u32 {
        // SAFETY: no arguments and no preconditions.
        unsafe { GetClipboardSequenceNumber() }
    }

    /// Presses Ctrl+C once and waits until the clipboard changes and settles.
    pub(super) fn copy() -> bool {
        let before = clipboard_version();
        // Alt and Shift from the shortcut are still down. Ctrl goes first: Alt released alone would open the window menu.
        let keys =
            [key(VK_CONTROL, false), key(VK_MENU, true), key(VK_SHIFT, true), key(KEY_C, false), key(KEY_C, true), key(VK_CONTROL, true)];
        // SAFETY: pointer, count and element size describe the array above.
        unsafe { SendInput(keys.len() as u32, keys.as_ptr(), size_of::<INPUT>() as i32) };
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
    pub(super) fn is_game_in_front() -> bool {
        false
    }

    pub(super) fn copy() -> bool {
        false
    }
}
