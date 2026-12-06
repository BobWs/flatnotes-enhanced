//! Which notes folder is open and the server that serves it.

use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};
use std::thread;

use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};

use crate::config::Config;
use crate::sidecar::Sidecar;

struct Running {
    sidecar: Sidecar,
    notes_dir: PathBuf,
}

#[derive(Default)]
pub struct Session {
    running: Mutex<Option<Running>>,
    // Held while a folder is being opened so two requests cannot overlap.
    switching: Mutex<()>,
    // Name of the saved folder while it is opening at start-up, so the start
    // page can say so instead of asking for a folder.
    opening: Mutex<Option<String>>,
}

/// Sent to the start page when the saved folder could not be opened.
const OPEN_FAILED: &str = "folder-open-failed";

fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

impl Session {
    pub fn stop(&self) {
        if let Some(running) = locked(&self.running).take() {
            running.sidecar.stop();
        }
    }

    pub fn notes_dir(&self) -> Option<PathBuf> {
        locked(&self.running).as_ref().map(|r| r.notes_dir.clone())
    }
}

pub fn config_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_config_dir().map_err(|e| e.to_string())
}

pub fn data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_data_dir().map_err(|e| e.to_string())
}

fn server_dir(app: &AppHandle) -> Result<PathBuf, String> {
    if let Some(dir) = std::env::var_os("FLATNOTES_SERVER_DIR") {
        return Ok(PathBuf::from(dir));
    }
    let resources = app.path().resource_dir().map_err(|e| e.to_string())?;
    Ok(resources.join("flatnotes-server"))
}

fn show_error(app: &AppHandle, message: &str) {
    app.dialog()
        .message(message)
        .title("Flatnotes")
        .kind(MessageDialogKind::Error)
        .blocking_show();
}

fn folder_name(dir: &Path) -> String {
    dir.file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| dir.display().to_string())
}

/// Starts the server for a folder and points the window at it.
fn launch(app: &AppHandle, notes_dir: &Path) -> Result<(), String> {
    let config_dir = config_dir(app)?;
    let data_dir = data_dir(app)?;
    let config = Config::load(&config_dir);
    let sidecar = Sidecar::start(&server_dir(app)?, notes_dir, &data_dir, config.port)?;

    let saved = Config {
        notes_dir: Some(notes_dir.to_path_buf()),
        port: Some(sidecar.ready.port),
    };
    if let Err(error) = saved.save(&config_dir) {
        eprintln!("{error}");
    }

    let url = format!(
        "http://127.0.0.1:{}/api/desktop/session?nonce={}",
        sidecar.ready.port, sidecar.ready.nonce
    );
    if let Some(window) = app.get_webview_window("main") {
        let name = folder_name(notes_dir);
        let _ = window.set_title(&format!("Flatnotes \u{2014} {name}"));
        let target = serde_json::to_string(&url).map_err(|e| e.to_string())?;
        let _ = window.eval(format!("window.location.replace({target})"));
    }
    *locked(&app.state::<Session>().running) = Some(Running {
        sidecar,
        notes_dir: notes_dir.to_path_buf(),
    });
    Ok(())
}

/// Opens a folder, replacing the one that is open. If the new folder cannot
/// be opened the previous one is reopened, so a failed switch never leaves
/// the window without a server.
fn switch_to(app: &AppHandle, notes_dir: &Path) {
    let session = app.state::<Session>();
    let Ok(_switching) = session.switching.try_lock() else {
        return;
    };
    let previous = locked(&session.running).take();
    let previous_dir = previous.as_ref().map(|r| r.notes_dir.clone());
    if let Some(running) = previous {
        running.sidecar.stop();
    }
    if let Err(error) = launch(app, notes_dir) {
        show_error(app, &error);
        if let Some(dir) = previous_dir {
            if let Err(error) = launch(app, &dir) {
                show_error(app, &error);
            }
        }
    }
}

/// Asks for a folder with the system's folder picker and opens it.
pub fn change_folder(app: &AppHandle) {
    let mut dialog = app.dialog().file().set_title("Choose your notes folder");
    if let Some(dir) = app.state::<Session>().notes_dir() {
        dialog = dialog.set_directory(dir);
    }
    let Some(picked) = dialog.blocking_pick_folder() else {
        return;
    };
    match picked.into_path() {
        Ok(path) => switch_to(app, &path),
        Err(error) => show_error(app, &error.to_string()),
    }
}

/// Opens the folder from the last run. Without one the start page stays
/// and asks for a folder.
pub fn open_saved(app: AppHandle) {
    let Ok(config_dir) = config_dir(&app) else {
        return;
    };
    let Some(dir) = Config::load(&config_dir).notes_dir else {
        return;
    };
    // Set before the page can ask. Whether the folder exists is checked on the
    // thread, because a network folder can take long to answer.
    *locked(&app.state::<Session>().opening) = Some(folder_name(&dir));
    thread::spawn(move || {
        if dir.is_dir() {
            switch_to(&app, &dir);
        } else {
            show_error(
                &app,
                &format!(
                    "The notes folder {} is no longer available. Choose a folder to continue.",
                    dir.display()
                ),
            );
        }
        let session = app.state::<Session>();
        *locked(&session.opening) = None;
        // On success the page was replaced. Otherwise it asks for a folder.
        if locked(&session.running).is_none() {
            let _ = app.emit(OPEN_FAILED, ());
        }
    });
}

/// Called by the start page: the folder that is opening, if one is.
#[tauri::command]
pub fn opening_folder(session: tauri::State<Session>) -> Option<String> {
    locked(&session.opening).clone()
}

/// Called by the start page's button.
#[tauri::command(async)]
pub fn choose_notes_folder(app: AppHandle) {
    change_folder(&app);
}
