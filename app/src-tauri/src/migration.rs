use std::path::Path;
use std::time::Duration;
use std::{fs, thread};

/// Identifier until 0.2.2; the webview keeps chats and choices in a folder with this name.
const OLD_IDENTIFIER: &str = "dev.poe2lab.app";
const ATTEMPTS: u32 = 20;
const PAUSE: Duration = Duration::from_millis(150);

/// Moves the webview data to the folder of the current identifier and returns the identifier to run with.
pub(crate) fn webview_identifier(current: &str) -> String {
    dirs::data_local_dir().map_or_else(|| current.into(), |data| move_webview_data(&data, OLD_IDENTIFIER, current, PAUSE))
}

// If the old folder is still in use, this launch runs with it and the next one tries again.
fn move_webview_data(data: &Path, old: &str, current: &str, pause: Duration) -> String {
    let (from, to) = (data.join(old), data.join(current));
    if to.exists() || !from.exists() {
        return current.into();
    }
    for attempt in 0..ATTEMPTS {
        if attempt > 0 {
            thread::sleep(pause);
        }
        if fs::rename(&from, &to).is_ok() {
            return current.into();
        }
    }
    old.into()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::env;
    use std::path::PathBuf;

    fn folder(name: &str) -> PathBuf {
        let dir = env::temp_dir().join(format!("exileway-migration-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn run(data: &Path) -> String {
        move_webview_data(data, "old", "new", Duration::ZERO)
    }

    #[test]
    fn old_data_moves_once() {
        let data = folder("move");
        fs::create_dir_all(data.join("old/EBWebView")).unwrap();
        fs::write(data.join("old/EBWebView/chats"), "mine").unwrap();
        assert_eq!(run(&data), "new");
        assert_eq!(fs::read_to_string(data.join("new/EBWebView/chats")).unwrap(), "mine");
        assert!(!data.join("old").exists());
        assert_eq!(run(&data), "new");
        fs::remove_dir_all(&data).unwrap();
    }

    #[test]
    fn existing_new_data_is_kept() {
        let data = folder("keep");
        for (dir, text) in [("old", "before"), ("new", "now")] {
            fs::create_dir_all(data.join(dir)).unwrap();
            fs::write(data.join(dir).join("chats"), text).unwrap();
        }
        assert_eq!(run(&data), "new");
        assert_eq!(fs::read_to_string(data.join("new/chats")).unwrap(), "now");
        assert_eq!(fs::read_to_string(data.join("old/chats")).unwrap(), "before");
        fs::remove_dir_all(&data).unwrap();
    }

    #[cfg(unix)]
    #[test]
    fn locked_folder_keeps_the_old_identifier() {
        use std::os::unix::fs::PermissionsExt;
        let data = folder("locked");
        fs::create_dir_all(data.join("old")).unwrap();
        fs::set_permissions(&data, fs::Permissions::from_mode(0o500)).unwrap();
        let identifier = run(&data);
        fs::set_permissions(&data, fs::Permissions::from_mode(0o700)).unwrap();
        assert_eq!(identifier, "old");
        assert_eq!(run(&data), "new");
        fs::remove_dir_all(&data).unwrap();
    }
}
