//! The application menu.

use std::thread;

use tauri::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;

use crate::session::{self, Session};

const CHANGE_FOLDER: &str = "change-folder";
const REVEAL_FOLDER: &str = "reveal-folder";
const OPEN_LOGS: &str = "open-logs";

pub fn install(app: &AppHandle) -> tauri::Result<()> {
    let file = Submenu::with_items(
        app,
        "File",
        true,
        &[
            &MenuItem::with_id(
                app,
                CHANGE_FOLDER,
                "Change Notes Folder\u{2026}",
                true,
                None::<&str>,
            )?,
            &MenuItem::with_id(app, REVEAL_FOLDER, "Open Notes Folder", true, None::<&str>)?,
            &MenuItem::with_id(app, OPEN_LOGS, "Open Log Folder", true, None::<&str>)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )?;
    let edit = Submenu::with_items(
        app,
        "Edit",
        true,
        &[
            &PredefinedMenuItem::undo(app, None)?,
            &PredefinedMenuItem::redo(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::cut(app, None)?,
            &PredefinedMenuItem::copy(app, None)?,
            &PredefinedMenuItem::paste(app, None)?,
            &PredefinedMenuItem::select_all(app, None)?,
        ],
    )?;
    app.set_menu(Menu::with_items(app, &[&file, &edit])?)?;
    Ok(())
}

pub fn handle(app: &AppHandle, event: MenuEvent) {
    match event.id().as_ref() {
        // Dialogs block, so they must not run on the thread that handles menus.
        CHANGE_FOLDER => {
            let app = app.clone();
            thread::spawn(move || session::change_folder(&app));
        }
        REVEAL_FOLDER => {
            if let Some(dir) = app.state::<Session>().notes_dir() {
                let _ = app.opener().open_path(dir.to_string_lossy(), None::<&str>);
            }
        }
        OPEN_LOGS => {
            if let Ok(dir) = session::data_dir(app) {
                let _ = app
                    .opener()
                    .open_path(dir.join("logs").to_string_lossy(), None::<&str>);
            }
        }
        _ => {}
    }
}
