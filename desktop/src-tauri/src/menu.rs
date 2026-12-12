//! The application menu.

use std::thread;

use tauri::menu::{Menu, MenuEvent, MenuItem, PredefinedMenuItem, Submenu};
use tauri::{AppHandle, Manager};
use tauri_plugin_opener::OpenerExt;

use crate::session::{self, Session};

const CHANGE_FOLDER: &str = "change-folder";
const REVEAL_FOLDER: &str = "reveal-folder";
const OPEN_LOGS: &str = "open-logs";
#[cfg(target_os = "linux")]
const QUIT: &str = "quit";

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
        ],
    )?;
    // On macOS, Quit belongs to the app menu.
    #[cfg(target_os = "windows")]
    {
        file.append(&PredefinedMenuItem::separator(app)?)?;
        file.append(&PredefinedMenuItem::quit(app, None)?)?;
    }
    // GTK cannot run the predefined Quit: the menu would show it greyed out
    // and Ctrl+Q would do nothing. This item quits the same way.
    #[cfg(target_os = "linux")]
    {
        file.append(&PredefinedMenuItem::separator(app)?)?;
        file.append(&MenuItem::with_id(
            app,
            QUIT,
            "Quit",
            true,
            Some("CmdOrCtrl+Q"),
        )?)?;
    }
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
    let menu = Menu::with_items(app, &[&file, &edit])?;
    #[cfg(target_os = "macos")]
    {
        menu.prepend(&app_menu(app)?)?;
        menu.append(&window_menu(app)?)?;
    }
    app.set_menu(menu)?;
    Ok(())
}

/// The first menu on macOS, named after the app, holds About, Hide and Quit.
#[cfg(target_os = "macos")]
fn app_menu(app: &AppHandle) -> tauri::Result<Submenu<tauri::Wry>> {
    Submenu::with_items(
        app,
        "Flatnotes",
        true,
        &[
            &PredefinedMenuItem::about(app, None, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::hide_others(app, None)?,
            &PredefinedMenuItem::show_all(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )
}

#[cfg(target_os = "macos")]
fn window_menu(app: &AppHandle) -> tauri::Result<Submenu<tauri::Wry>> {
    Submenu::with_items(
        app,
        "Window",
        true,
        &[
            &PredefinedMenuItem::minimize(app, None)?,
            &PredefinedMenuItem::maximize(app, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::close_window(app, None)?,
        ],
    )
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
        #[cfg(target_os = "linux")]
        QUIT => app.exit(0),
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
