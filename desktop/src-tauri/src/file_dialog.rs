//! The dialog for choosing a file to upload (an attachment, an image).
//!
//! WebKitGTK's own dialog offers only the file types the page asks for, so an
//! attachment cannot be chosen from the image button of the editor without
//! the page's types being changed. Browsers add an "All files" choice, and
//! this does the same: the page's types first, then every file. It is the
//! system's own file chooser (the portal one where there is a portal).

use gtk::prelude::*;
use tauri::WebviewWindow;
use webkit2gtk::{FileChooserRequest, FileChooserRequestExt, WebViewExt};

pub fn install(window: &WebviewWindow) -> tauri::Result<()> {
    window.with_webview(|webview| {
        webview.inner().connect_run_file_chooser(|view, request| {
            let parent = view
                .toplevel()
                .and_then(|top| top.downcast::<gtk::Window>().ok());
            choose(parent.as_ref(), request);
            true
        });
    })
}

fn choose(parent: Option<&gtk::Window>, request: &FileChooserRequest) {
    let dialog = gtk::FileChooserNative::new(
        Some("Open"),
        parent,
        gtk::FileChooserAction::Open,
        Some("_Open"),
        Some("_Cancel"),
    );
    dialog.set_select_multiple(request.selects_multiple());
    // The page's types come first, so they are what the dialog starts with.
    if let Some(filter) = request.mime_types_filter() {
        let images = request.mime_types().iter().all(|t| t.starts_with("image/"));
        filter.set_name(Some(if images {
            "Image files"
        } else {
            "Matching files"
        }));
        dialog.add_filter(filter);
    }
    let all_files = gtk::FileFilter::new();
    all_files.set_name(Some("All files"));
    all_files.add_pattern("*");
    dialog.add_filter(all_files);

    let request = request.clone();
    // The dialog lives as long as its response handler, which owns it.
    let keep = dialog.clone();
    dialog.connect_response(move |_, response| {
        let paths: Vec<String> = keep
            .filenames()
            .iter()
            .filter_map(|path| path.to_str().map(String::from))
            .collect();
        if response == gtk::ResponseType::Accept && !paths.is_empty() {
            let paths: Vec<&str> = paths.iter().map(String::as_str).collect();
            request.select_files(&paths);
        } else {
            request.cancel();
        }
    });
    dialog.show();
}
