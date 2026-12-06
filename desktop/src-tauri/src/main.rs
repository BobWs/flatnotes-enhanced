// Keeps Windows from opening a console window next to the app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod config;
mod menu;
mod session;
mod sidecar;

use tauri::{Manager, RunEvent};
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
        .plugin(tauri_plugin_opener::init())
        .manage(Session::default())
        .invoke_handler(tauri::generate_handler![
            session::choose_notes_folder,
            session::opening_folder
        ])
        .setup(|app| {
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
