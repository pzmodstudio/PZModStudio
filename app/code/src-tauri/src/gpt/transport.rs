use super::{Result, CANCEL};
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::{atomic::Ordering, mpsc};
use std::time::{Duration, Instant};

fn executable() -> Result<PathBuf> {
    let name = if cfg!(windows) { "codex.exe" } else { "codex" };
    let mut choices = Vec::new();
    if cfg!(windows) {
        if let Some(dir) = dirs_next::config_dir() {
            let npm = dir.join("npm/node_modules/@openai/codex/node_modules/@openai");
            let arch = if cfg!(target_arch = "aarch64") { "arm64/vendor/aarch64" } else { "x64/vendor/x86_64" };
            choices.push(npm.join(format!("codex-win32-{arch}-pc-windows-msvc/bin/codex.exe")));
        }
    }
    if let Some(paths) = std::env::var_os("PATH") {
        choices.extend(std::env::split_paths(&paths).filter(|p| p.is_absolute()).map(|p| p.join(name)));
    }
    choices.into_iter().find(|p| p.is_file()).ok_or("missing")
}

pub struct Server {
    child: Child,
    lines: mpsc::Receiver<Value>,
    deadline: Instant,
    serial: u64,
}

impl Drop for Server {
    fn drop(&mut self) {
        drop(self.child.stdin.take());
        for _ in 0..15 {
            if matches!(self.child.try_wait(), Ok(Some(_))) { return; }
            std::thread::sleep(Duration::from_millis(50));
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

impl Server {
    pub fn start() -> Result<Self> {
        let mut cmd = Command::new(executable()?);
        let home = dirs_next::data_local_dir().ok_or("storage")?.join("PZModStudio/chatgpt");
        let cwd = home.join("empty");
        std::fs::create_dir_all(&cwd).map_err(|_| "storage")?;
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&home, std::fs::Permissions::from_mode(0o700)).map_err(|_| "storage")?;
        }
        #[cfg(windows)]
        {
            use std::os::windows::process::CommandExt;
            cmd.creation_flags(0x08000000);
        }
        for (key, _) in std::env::vars_os() {
            if ["OPENAI", "CODEX", "CHATGPT", "AZURE_OPENAI"].iter().any(|prefix| key.to_string_lossy().to_ascii_uppercase().starts_with(prefix)) {
                cmd.env_remove(key);
            }
        }
        cmd.env("CODEX_HOME", &home).current_dir(cwd).args(["app-server", "-c", r#"forced_login_method="chatgpt""#, "-c", r#"cli_auth_credentials_store="file""#, "-c", r#"model_provider="openai""#]);
        let mut child = cmd.stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn().map_err(|_| "missing")?;
        let out = child.stdout.take().ok_or("failed")?;
        let (tx, lines) = mpsc::sync_channel(64);
        std::thread::spawn(move || {
            for line in BufReader::new(out).lines().map_while(std::result::Result::ok) {
                let Ok(value) = serde_json::from_str(&line) else { break };
                if tx.send(value).is_err() { break; }
            }
        });
        let mut server = Self { child, lines, deadline: Instant::now() + Duration::from_secs(25), serial: 0 };
        let info = server.call("initialize", json!({"clientInfo":{"name":"pz_mod_studio","title":"PZ Mod Studio","version":env!("CARGO_PKG_VERSION")},"capabilities":{"experimentalApi":true}}))?;
        let seen = PathBuf::from(info["codexHome"].as_str().ok_or("upgrade")?);
        if seen.canonicalize().map_err(|_| "storage")? != home.canonicalize().map_err(|_| "storage")? { return Err("storage"); }
        server.send(json!({"method":"initialized","params":{}}))?;
        Ok(server)
    }

    pub fn timeout(&mut self, seconds: u64) {
        self.deadline = Instant::now() + Duration::from_secs(seconds);
    }

    pub(super) fn send(&mut self, msg: Value) -> Result<()> {
        let stdin = self.child.stdin.as_mut().ok_or("failed")?;
        writeln!(stdin, "{msg}").and_then(|_| stdin.flush()).map_err(|_| "failed")
    }

    pub fn next(&mut self) -> Result<Value> {
        let v = self.turn_event()?;
        if v.get("method").is_some() && v.get("id").is_some() { return Err("blocked"); }
        Ok(v)
    }

    pub fn turn_event(&mut self) -> Result<Value> {
        loop {
            if CANCEL.load(Ordering::SeqCst) { return Err("cancelled"); }
            if Instant::now() > self.deadline { return Err("timeout"); }
            match self.lines.recv_timeout(Duration::from_millis(150)) {

                Ok(v) => return Ok(v),
                Err(mpsc::RecvTimeoutError::Timeout) => continue,
                Err(_) => return Err("failed"),
            }
        }
    }

    pub fn call(&mut self, method: &str, params: Value) -> Result<Value> {
        self.serial += 1;
        self.send(json!({"method":method,"id":self.serial,"params":params}))?;
        loop {
            let v = self.next()?;
            if v["id"] == self.serial {
                if v["error"]["code"] == -32600 || v["error"]["code"] == -32601 { return Err("upgrade"); }
                return v.get("result").cloned().ok_or("failed");
            }
        }
    }
}
