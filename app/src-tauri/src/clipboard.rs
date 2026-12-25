//! Gives the clipboard back to the player after an item goes through it.

use arboard::{Clipboard, Error};
use std::path::PathBuf;
use std::thread::sleep;
use std::time::Duration;

const OPEN_ATTEMPTS: u32 = 10;
const OPEN_PAUSE: Duration = Duration::from_millis(30);

/// What the player had copied before the item.
pub(crate) enum Saved {
    Files(Vec<PathBuf>),
    #[cfg(windows)]
    Image(image::Formats),
    Text {
        plain: String,
        html: Option<String>,
    },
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
            #[cfg(windows)]
            if let Some(formats) = image::take()? {
                return Ok(Saved::Image(formats));
            }
            Ok(Saved::Empty)
        })
        .unwrap_or(Saved::Empty)
    }

    /// The history already has this content, so it must not get a second copy.
    pub(crate) fn restore(self) -> bool {
        retry(|clipboard| match &self {
            Saved::Files(files) => quiet(clipboard).file_list(files),
            #[cfg(windows)]
            Saved::Image(formats) => image::restore(formats),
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

/// `arboard` ignores the exclusions when it writes an image, so images go through the raw formats.
#[cfg(windows)]
mod image {
    use arboard::Error;
    use clipboard_win::{formats::CF_DIBV5, raw, register_format, Clipboard};

    pub(super) type Formats = Vec<(u32, Vec<u8>)>;

    const EXCLUSIONS: [&str; 3] =
        ["ExcludeClipboardContentFromMonitorProcessing", "CanIncludeInClipboardHistory", "CanUploadToCloudClipboard"];

    fn failed(action: &str) -> Error {
        Error::Unknown { description: format!("could not {action} the clipboard image") }
    }

    fn format(name: &str) -> Result<u32, Error> {
        register_format(name).map(Into::into).ok_or_else(|| failed("register a format for"))
    }

    pub(super) fn take() -> Result<Option<Formats>, Error> {
        let png = format("PNG")?;
        let _open = Clipboard::new().map_err(|_| Error::ClipboardOccupied)?;
        let mut formats = Formats::new();
        for id in [png, CF_DIBV5] {
            let mut bytes = Vec::new();
            if raw::is_format_avail(id) && raw::get_vec(id, &mut bytes).is_ok() {
                formats.push((id, bytes));
            }
        }
        Ok((!formats.is_empty()).then_some(formats))
    }

    pub(super) fn restore(formats: &Formats) -> Result<(), Error> {
        let _open = Clipboard::new().map_err(|_| Error::ClipboardOccupied)?;
        raw::empty().map_err(|_| failed("replace"))?;
        // The exclusions go first: without them the image must not go back.
        for name in EXCLUSIONS {
            raw::set_without_clear(format(name)?, &0u32.to_ne_bytes()).map_err(|_| failed("exclude"))?;
        }
        for (id, bytes) in formats {
            raw::set_without_clear(*id, bytes).map_err(|_| failed("restore"))?;
        }
        Ok(())
    }
}

/// Takes the item out of the Windows clipboard history (Win+V) and says what happened.
#[cfg(windows)]
pub(crate) fn forget(text: &str) -> String {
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
    let mut outcome = String::new();
    for _ in 0..ATTEMPTS {
        sleep(PAUSE);
        match attempt() {
            Ok("not in history") => outcome = "not in history".into(),
            Ok(done) => return done.into(),
            Err(error) => outcome = format!("history failed ({:#010x})", error.code().0),
        }
    }
    outcome
}

#[cfg(not(windows))]
pub(crate) fn forget(_text: &str) -> String {
    "history off".into()
}
