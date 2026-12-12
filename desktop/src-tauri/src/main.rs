// Keeps Windows from opening a console window next to the app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod config;
#[cfg(target_os = "linux")]
mod file_dialog;
mod links;
mod menu;
mod session;
mod sidecar;

use tauri::webview::{DownloadEvent, NewWindowResponse};
use tauri::{Manager, RunEvent, WebviewWindowBuilder};
use tauri_plugin_window_state::StateFlags;

use session::Session;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        // Remembers where the window was and how big, between runs.
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED)
                .build(),
        )
        .plugin(tauri_plugin_dialog::init())
        // Its page script would swallow clicks on links that open a new window,
        // and the notes page may not call the plugin. `links` handles them.
        .plugin(
            tauri_plugin_opener::Builder::new()
                .open_js_links_on_click(false)
                .build(),
        )
        .manage(Session::default())
        .invoke_handler(tauri::generate_handler![
            session::choose_notes_folder,
            session::opening_folder
        ])
        .setup(|app| {
            // Built here, not from the configuration alone, to route the links
            // that ask for a new window (see links.rs).
            let config = app
                .config()
                .app
                .windows
                .first()
                .ok_or("the main window is not configured")?;
            let new_window_app = app.handle().clone();
            let navigation_app = app.handle().clone();
            let download_app = app.handle().clone();
            let window = WebviewWindowBuilder::from_config(app.handle(), config)?
                .on_new_window(move |url, _features| {
                    links::open_new_window(&new_window_app, &url);
                    NewWindowResponse::Deny
                })
                .on_navigation(move |url| links::allow_navigation(&navigation_app, url))
                .on_download(move |_webview, event| match event {
                    DownloadEvent::Requested { url, .. } => {
                        !links::open_download(&download_app, &url)
                    }
                    _ => true,
                })
                .build()?;
            #[cfg(target_os = "linux")]
            file_dialog::install(&window)?;
            menu::install(app.handle())?;
            session::open_saved(app.handle().clone());
            Ok(())
        })
        .on_menu_event(menu::handle)
        .build(tauri::generate_context!())
        .expect("failed to build the Flatnotes desktop app")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                app.state::<Session>().stop();
            }
        });
}
