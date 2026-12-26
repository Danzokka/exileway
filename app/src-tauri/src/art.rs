use std::fs;
use std::path::Path;
use tauri::http::{header::CONTENT_TYPE, HeaderValue, Request, Response, StatusCode};

const FOLDERS: [&str; 2] = ["img/gems/", "img/items/"];

fn is_icon(path: &str) -> bool {
    FOLDERS.iter().any(|dir| {
        let name = path.strip_prefix(dir).and_then(|f| f.strip_suffix(".webp"));
        name.is_some_and(|n| n.chars().all(|c| c.is_ascii_alphanumeric() || c == '-'))
    })
}

/// Serves the downloaded icons to the interface.
pub(crate) fn respond(ui: &Path, request: &Request<Vec<u8>>) -> Response<Vec<u8>> {
    let path = request.uri().path().trim_start_matches('/').replace("%2F", "/");
    let found = is_icon(&path).then(|| fs::read(ui.join(&path)).ok()).flatten();
    let status = if found.is_some() { StatusCode::OK } else { StatusCode::NOT_FOUND };
    let mut response = Response::new(found.unwrap_or_default());
    *response.status_mut() = status;
    response.headers_mut().insert(CONTENT_TYPE, HeaderValue::from_static("image/webp"));
    response
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_icons_are_served() {
        assert!(is_icon("img/gems/chain-iii.webp"));
        for bad in ["img/gems/../../settings.webp", "data.json", "img/tree/frame.webp", "img/gems/a.png"] {
            assert!(!is_icon(bad), "{bad}");
        }
    }
}
