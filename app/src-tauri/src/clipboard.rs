//! Gives the clipboard back to the player after an item goes through it.

use arboard::{Clipboard, Error, ImageData};
use std::path::PathBuf;
use std::thread::sleep;
use std::time::Duration;

const OPEN_ATTEMPTS: u32 = 10;
const OPEN_PAUSE: Duration = Duration::from_millis(30);

/// What the player had copied before the item.
pub(crate) enum Saved {
    Files(Vec<PathBuf>),
    Image(ImageData<'static>),
    Text { plain: String, html: Option<String> },
    Empty,
}

impl Saved {
    pub(crate) fn take() -> Self {
        retry(|clipboard| {
            let files = clipboard.get().file_list();
            if let Ok(files) = files {
                return Ok(Saved::Files(files));
            }
            match clipboard.get_text() {
                Ok(plain) => return Ok(Saved::Text { plain, html: clipboard.get().html().ok() }),
                Err(Error::ClipboardOccupied) => return Err(Error::ClipboardOccupied),
                Err(_) => {}
            }
            Ok(clipboard.get_image().map_or(Saved::Empty, Saved::Image))
        })
        .unwrap_or(Saved::Empty)
    }

    /// The history already has this content, so it must not get a second copy.
    pub(crate) fn restore(self) -> bool {
        retry(|clipboard| match &self {
            Saved::Files(files) => quiet(clipboard).file_list(files),
            Saved::Image(image) => quiet(clipboard).image(image.clone()),
            Saved::Text { plain, html: Some(html) } => quiet(clipboard).html(html, Some(plain)),
            Saved::Text { plain, html: None } => quiet(clipboard).text(plain),
            Saved::Empty => clipboard.clear(),
        })
        .is_ok()
    }
}

/// Other overlays open the clipboard at the same moment, so opening it may need more than one attempt.
pub(crate) fn retry<T>(mut action: impl FnMut(&mut Clipboard) -> Result<T, Error>) -> Result<T, Error> {
    for _ in 1..OPEN_ATTEMPTS {
        match Clipboard::new().and_then(|mut clipboard| action(&mut clipboard)) {
            Err(Error::ClipboardOccupied) => sleep(OPEN_PAUSE),
            done => return done,
        }
    }
    Clipboard::new().and_then(|mut clipboard| action(&mut clipboard))
}

#[cfg(windows)]
fn quiet(clipboard: &mut Clipboard) -> arboard::Set<'_> {
    use arboard::SetExtWindows;
    clipboard.set().exclude_from_monitoring().exclude_from_history().exclude_from_cloud()
}

#[cfg(not(windows))]
fn quiet(clipboard: &mut Clipboard) -> arboard::Set<'_> {
    clipboard.set()
}

/// Takes the item out of the Windows clipboard history (Win+V) and says what happened.
#[cfg(windows)]
pub(crate) fn forget(text: &str) -> &'static str {
    use windows::ApplicationModel::DataTransfer::{Clipboard, ClipboardHistoryItemsResultStatus as Status, StandardDataFormats};

    const ATTEMPTS: u32 = 5;
    const PAUSE: Duration = Duration::from_millis(200);
    let attempt = || -> windows::core::Result<&'static str> {
        let history = Clipboard::GetHistoryItemsAsync()?.join()?;
        match history.Status()? {
            Status::Success => {}
            Status::ClipboardHistoryDisabled => return Ok("history off"),
            _ => return Ok("history denied"),
        }
        let kind = StandardDataFormats::Text()?;
        let wanted = text.replace("\r\n", "\n");
        // The item is the newest entry, or the second one if the player copied something in the meantime.
        for item in history.Items()?.into_iter().take(2) {
            let content = item.Content()?;
            if content.Contains(&kind)? && content.GetTextAsync()?.join()?.to_string().replace("\r\n", "\n") == wanted {
                return Ok(if Clipboard::DeleteItemFromHistory(&item)? { "forgotten" } else { "not forgotten" });
            }
        }
        Ok("not in history")
    };
    let mut outcome = "not in history";
    for _ in 0..ATTEMPTS {
        sleep(PAUSE);
        outcome = attempt().unwrap_or("history failed");
        if outcome != "not in history" {
            break;
        }
    }
    outcome
}

#[cfg(not(windows))]
pub(crate) fn forget(_text: &str) -> &'static str {
    "history off"
}
