//! Starting and stopping the bundled notes server.
//!
//! The server is a separate program (see server/desktop_entry.py). It is
//! given the notes folder on its command line, reports where it listens with
//! one JSON line on stdout, and stops when its stdin is closed, which also
//! happens if this app crashes.

use std::fs::{self, File};
use std::io::{BufRead, BufReader};
use std::path::Path;
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc;
use std::thread;
use std::time::{Duration, Instant};

use serde_json::Value;

const START_TIMEOUT: Duration = Duration::from_secs(30);
const STOP_TIMEOUT: Duration = Duration::from_secs(5);
const STDERR_TAIL_LINES: usize = 15;

#[derive(Debug, PartialEq)]
pub struct Ready {
    pub port: u16,
    pub nonce: String,
}

pub struct Sidecar {
    child: Child,
    // Closing this pipe is the request to shut down.
    stdin: Option<ChildStdin>,
    pub ready: Ready,
}

/// Reads the server's ready message. Lines that are not that message are
/// ignored, so stray output from the server can never break startup.
pub fn parse_ready(line: &str) -> Option<Ready> {
    let value: Value = serde_json::from_str(line.trim()).ok()?;
    if value.get("status")?.as_str()? != "ready" {
        return None;
    }
    Some(Ready {
        port: u16::try_from(value.get("port")?.as_u64()?).ok()?,
        nonce: value.get("nonce")?.as_str()?.to_owned(),
    })
}

fn tail(path: &Path) -> String {
    let text = fs::read_to_string(path).unwrap_or_default();
    let lines: Vec<&str> = text.lines().collect();
    lines[lines.len().saturating_sub(STDERR_TAIL_LINES)..].join("\n")
}

impl Sidecar {
    pub fn start(
        server_dir: &Path,
        notes_dir: &Path,
        data_dir: &Path,
        preferred_port: Option<u16>,
    ) -> Result<Sidecar, String> {
        let program = server_dir.join(format!("flatnotes-server{}", std::env::consts::EXE_SUFFIX));
        if !program.is_file() {
            return Err(format!(
                "The notes server is missing: {}",
                program.display()
            ));
        }
        let logs = data_dir.join("logs");
        fs::create_dir_all(&logs)
            .map_err(|e| format!("Could not create {}: {e}", logs.display()))?;
        let stderr_path = logs.join("server-stderr.log");
        let stderr = File::create(&stderr_path)
            .map_err(|e| format!("Could not create {}: {e}", stderr_path.display()))?;

        let mut command = Command::new(&program);
        command
            .current_dir(server_dir)
            .arg("--notes-dir")
            .arg(notes_dir)
            .arg("--data-dir")
            .arg(data_dir)
            .arg("--exit-on-stdin-close")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(stderr);
        if let Some(port) = preferred_port {
            command.arg("--port").arg(port.to_string());
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x0800_0000;
            command.creation_flags(CREATE_NO_WINDOW);
        }

        let mut child = command
            .spawn()
            .map_err(|e| format!("Could not start the notes server: {e}"))?;
        let stdin = child.stdin.take();
        let stdout = child.stdout.take().expect("stdout is piped");

        // The reader keeps draining stdout after the ready message so the
        // server can never block on a full pipe.
        let (sender, receiver) = mpsc::channel();
        thread::spawn(move || {
            let mut announced = false;
            for line in BufReader::new(stdout).lines().map_while(Result::ok) {
                if !announced {
                    if let Some(ready) = parse_ready(&line) {
                        announced = true;
                        let _ = sender.send(ready);
                    }
                }
            }
        });

        match receiver.recv_timeout(START_TIMEOUT) {
            Ok(ready) => Ok(Sidecar {
                child,
                stdin,
                ready,
            }),
            Err(error) => {
                let _ = child.kill();
                let _ = child.wait();
                let reason = match error {
                    mpsc::RecvTimeoutError::Timeout => "did not start in time",
                    mpsc::RecvTimeoutError::Disconnected => "stopped during startup",
                };
                Err(format!(
                    "The notes server {reason}.\n\n{}",
                    tail(&stderr_path)
                ))
            }
        }
    }

    /// Asks the server to stop by closing its stdin, and kills it if it has
    /// not stopped after a few seconds.
    pub fn stop(mut self) {
        drop(self.stdin.take());
        let deadline = Instant::now() + STOP_TIMEOUT;
        while Instant::now() < deadline {
            if matches!(self.child.try_wait(), Ok(Some(_))) {
                return;
            }
            thread::sleep(Duration::from_millis(50));
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_the_ready_message() {
        let ready = parse_ready(r#"{"status":"ready","port":43127,"pid":7,"nonce":"abc"}"#);
        assert_eq!(
            ready,
            Some(Ready {
                port: 43127,
                nonce: "abc".into()
            })
        );
    }

    #[test]
    fn ignores_everything_else() {
        assert_eq!(parse_ready("bcrypt unavailable"), None);
        assert_eq!(parse_ready(""), None);
        assert_eq!(parse_ready(r#"{"status":"starting"}"#), None);
        assert_eq!(
            parse_ready(r#"{"status":"ready","port":70000,"nonce":"x"}"#),
            None
        );
        assert_eq!(parse_ready(r#"{"status":"ready","port":1}"#), None);
    }

    #[test]
    fn tolerates_surrounding_whitespace() {
        assert!(parse_ready("  {\"status\":\"ready\",\"port\":1,\"nonce\":\"n\"}\r\n").is_some());
    }

    #[test]
    fn a_missing_server_is_reported() {
        let dir = std::env::temp_dir().join("flatnotes-no-server");
        let error = Sidecar::start(&dir, &dir, &dir, None).err().unwrap();
        assert!(error.contains("missing"));
    }
}
