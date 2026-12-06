//! The few settings the shell remembers between launches.

use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

const FILE_NAME: &str = "config.json";

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
pub struct Config {
    /// The folder the notes live in. Unset until the user has chosen one.
    pub notes_dir: Option<PathBuf>,
    /// The port the server used last time. Reusing it keeps the address of
    /// the app, and with it the browser storage tied to that address, stable.
    pub port: Option<u16>,
}

impl Config {
    /// A missing or unreadable file means a first run, not an error.
    pub fn load(dir: &Path) -> Config {
        fs::read_to_string(dir.join(FILE_NAME))
            .ok()
            .and_then(|text| serde_json::from_str(&text).ok())
            .unwrap_or_default()
    }

    /// Written to a temporary file first so a crash never leaves a
    /// half-written settings file behind.
    pub fn save(&self, dir: &Path) -> Result<(), String> {
        fs::create_dir_all(dir).map_err(|e| format!("Could not create {}: {e}", dir.display()))?;
        let text = serde_json::to_string_pretty(self).map_err(|e| e.to_string())?;
        let temp = dir.join(format!("{FILE_NAME}.tmp"));
        fs::write(&temp, text).map_err(|e| format!("Could not save settings: {e}"))?;
        fs::rename(&temp, dir.join(FILE_NAME)).map_err(|e| format!("Could not save settings: {e}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("flatnotes-config-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&dir);
        dir
    }

    #[test]
    fn missing_file_gives_defaults() {
        let config = Config::load(&temp_dir("missing"));
        assert!(config.notes_dir.is_none());
        assert!(config.port.is_none());
    }

    #[test]
    fn saved_settings_are_read_back() {
        let dir = temp_dir("roundtrip");
        let config = Config {
            notes_dir: Some(PathBuf::from("/notes")),
            port: Some(43127),
        };
        config.save(&dir).unwrap();
        let loaded = Config::load(&dir);
        assert_eq!(loaded.notes_dir, Some(PathBuf::from("/notes")));
        assert_eq!(loaded.port, Some(43127));
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn corrupt_file_gives_defaults() {
        let dir = temp_dir("corrupt");
        fs::create_dir_all(&dir).unwrap();
        fs::write(dir.join(FILE_NAME), "{not json").unwrap();
        assert!(Config::load(&dir).notes_dir.is_none());
        let _ = fs::remove_dir_all(&dir);
    }
}
