//! Where a link or download that the notes page opens goes.
//!
//! The web view ignores links that ask for a new window (an attachment's
//! Preview button, a link to a web page), so without this they do nothing, and
//! a plain link to a web page would replace the notes app in the window.
//! Attachments open from the notes folder in the system's default app, which
//! also handles types a browser cannot show. Web and mail links open in the
//! default browser or mail app.

use std::path::{Path, PathBuf};

use tauri::{AppHandle, Manager, Url};
use tauri_plugin_opener::OpenerExt;

use crate::session::Session;

#[derive(Debug, PartialEq)]
enum Target {
    /// A file in the attachments folder, to open in its default app.
    File(PathBuf),
    /// A web or mail address, to open in the default app for it.
    Link(String),
    /// Anything else is dropped.
    Ignore,
}

/// The pages of the notes app live on this machine's own server.
fn is_own_server(url: &Url) -> bool {
    url.scheme() == "http" && matches!(url.host_str(), Some("127.0.0.1" | "localhost"))
}

/// An attachment name taken from a URL must be one plain file name.
fn plain_file_name(encoded: &str) -> Option<String> {
    let name = percent_encoding::percent_decode_str(encoded)
        .decode_utf8()
        .ok()?;
    let unsafe_name =
        name.is_empty() || name == "." || name == ".." || name.contains(['/', '\\', ':', '\0']);
    (!unsafe_name).then(|| name.into_owned())
}

fn classify(url: &Url, notes_dir: Option<&Path>) -> Target {
    if is_own_server(url) {
        let segments: Vec<&str> = url.path_segments().map_or(Vec::new(), Iterator::collect);
        return match (segments.as_slice(), notes_dir) {
            (["attachments", name] | ["api", "attachments", name], Some(dir)) => {
                plain_file_name(name).map_or(Target::Ignore, |name| {
                    Target::File(dir.join("attachments").join(name))
                })
            }
            _ => Target::Ignore,
        };
    }
    match url.scheme() {
        "http" | "https" | "mailto" => Target::Link(url.to_string()),
        _ => Target::Ignore,
    }
}

fn notes_dir(app: &AppHandle) -> Option<PathBuf> {
    app.state::<Session>().notes_dir()
}

/// Handles a link that wants a new window. Always says no to the window itself.
pub fn open_new_window(app: &AppHandle, url: &Url) {
    match classify(url, notes_dir(app).as_deref()) {
        Target::File(path) if path.is_file() => {
            let _ = app.opener().open_path(path.to_string_lossy(), None::<&str>);
        }
        Target::Link(link) => {
            let _ = app.opener().open_url(link, None::<&str>);
        }
        Target::File(_) | Target::Ignore => {}
    }
}

/// The address a navigation should open in the default app instead, if it is
/// a web or mail link rather than a page of the app.
fn external_address(url: &Url) -> Option<String> {
    // The start page is served from this host on Windows.
    if url.host_str() == Some("tauri.localhost") {
        return None;
    }
    match classify(url, None) {
        Target::Link(link) => Some(link),
        Target::File(_) | Target::Ignore => None,
    }
}

/// Decides whether the window may navigate to this address. Pages of the app
/// go on. A web or mail link opens in the default app instead, so the window
/// never turns into a browser.
pub fn allow_navigation(app: &AppHandle, url: &Url) -> bool {
    match external_address(url) {
        Some(link) => {
            let _ = app.opener().open_url(link, None::<&str>);
            false
        }
        None => true,
    }
}

/// Handles a download. Returns true when it was an attachment, which is opened
/// from disk instead of being copied. Other downloads, such as backups, go on
/// as usual.
pub fn open_download(app: &AppHandle, url: &Url) -> bool {
    match classify(url, notes_dir(app).as_deref()) {
        Target::File(path) => {
            if path.is_file() {
                let _ = app.opener().open_path(path.to_string_lossy(), None::<&str>);
            }
            true
        }
        Target::Link(_) | Target::Ignore => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(text: &str) -> Url {
        Url::parse(text).unwrap()
    }

    fn dir() -> PathBuf {
        PathBuf::from("notes")
    }

    #[test]
    fn navigation_leaves_only_for_web_and_mail_links() {
        assert_eq!(
            external_address(&url("https://example.com/x")),
            Some("https://example.com/x".to_string())
        );
        assert_eq!(
            external_address(&url("mailto:a@b.c")),
            Some("mailto:a@b.c".to_string())
        );
        assert_eq!(external_address(&url("http://127.0.0.1:43127/")), None);
        assert_eq!(external_address(&url("http://localhost:1420/")), None);
        assert_eq!(external_address(&url("http://tauri.localhost/")), None);
        assert_eq!(external_address(&url("tauri://localhost/")), None);
        assert_eq!(external_address(&url("about:blank")), None);
    }

    #[test]
    fn an_attachment_opens_from_the_notes_folder() {
        let expected = Target::File(dir().join("attachments").join("report.pdf"));
        assert_eq!(
            classify(
                &url("http://127.0.0.1:43127/attachments/report.pdf"),
                Some(&dir())
            ),
            expected
        );
        assert_eq!(
            classify(
                &url("http://127.0.0.1:43127/api/attachments/report.pdf"),
                Some(&dir())
            ),
            expected
        );
    }

    #[test]
    fn an_encoded_name_is_decoded() {
        assert_eq!(
            classify(
                &url("http://localhost:1/attachments/my%20photo%20%C3%A9.png"),
                Some(&dir())
            ),
            Target::File(dir().join("attachments").join("my photo \u{e9}.png"))
        );
    }

    #[test]
    fn a_name_that_leaves_the_attachments_folder_is_dropped() {
        for bad in [
            "..",
            "%2e%2e",
            "..%2fsecret.md",
            "a%2Fb.png",
            "a%5Cb.png",
            "c%3A%5Cwindows%5Cwin.ini",
            "stream.png%3Ahidden",
            "nul%00.png",
            "%ff.png",
        ] {
            let target = classify(
                &url(&format!("http://127.0.0.1:1/attachments/{bad}")),
                Some(&dir()),
            );
            assert_eq!(target, Target::Ignore, "{bad}");
        }
    }

    #[test]
    fn nothing_opens_without_a_notes_folder() {
        assert_eq!(
            classify(&url("http://127.0.0.1:1/attachments/a.pdf"), None),
            Target::Ignore
        );
    }

    #[test]
    fn other_pages_of_the_app_are_dropped() {
        for page in [
            "/",
            "/note/x",
            "/attachments",
            "/attachments/a/b.png",
            "/api/notes/x",
        ] {
            let target = classify(&url(&format!("http://127.0.0.1:1{page}")), Some(&dir()));
            assert_eq!(target, Target::Ignore, "{page}");
        }
    }

    #[test]
    fn web_and_mail_links_open_in_their_default_app() {
        for link in [
            "https://example.com/page?x=1",
            "http://example.com/",
            "mailto:me@example.com",
        ] {
            assert_eq!(
                classify(&url(link), Some(&dir())),
                Target::Link(link.into())
            );
        }
    }

    #[test]
    fn other_kinds_of_address_are_dropped() {
        for link in [
            "file:///etc/passwd",
            "javascript:alert(1)",
            "ftp://example.com/a",
            "data:text/html,hi",
            "https-not://x",
        ] {
            assert_eq!(classify(&url(link), Some(&dir())), Target::Ignore, "{link}");
        }
    }

    #[test]
    fn an_address_that_only_looks_like_this_machine_is_a_web_link() {
        assert_eq!(
            classify(&url("https://127.0.0.1.example.com/a"), Some(&dir())),
            Target::Link("https://127.0.0.1.example.com/a".into())
        );
        assert_eq!(
            classify(&url("https://127.0.0.1/attachments/a.pdf"), Some(&dir())),
            Target::Link("https://127.0.0.1/attachments/a.pdf".into())
        );
    }
}
