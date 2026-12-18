use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

#[derive(Debug, Serialize, Deserialize)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SaveResult {
    pub ok: bool,
    pub path: String,
}

/// Read a UTF-8 text file (markdown source).
#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("read failed: {e}"))
}

/// Write UTF-8 text to a file. Creates parent directories if needed.
#[tauri::command]
fn write_text_file(path: String, contents: String) -> Result<SaveResult, String> {
    if let Some(parent) = Path::new(&path).parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|e| format!("mkdir failed: {e}"))?;
        }
    }
    fs::write(&path, &contents).map_err(|e| format!("write failed: {e}"))?;
    Ok(SaveResult {
        ok: true,
        path,
    })
}

/// Read binary file contents (used to pull captured screenshots in).
#[tauri::command]
fn read_binary_file(path: String) -> Result<Vec<u8>, String> {
    std::fs::read(&path).map_err(|e| format!("read failed: {e}"))
}

/// Write binary data (image bytes pasted into the editor) to a file.
#[tauri::command]
fn write_binary_file(path: String, contents: Vec<u8>) -> Result<SaveResult, String> {
    if let Some(parent) = Path::new(&path).parent() {
        if !parent.as_os_str().is_empty() {
            fs::create_dir_all(parent).map_err(|e| format!("mkdir failed: {e}"))?;
        }
    }
    fs::write(&path, &contents).map_err(|e| format!("write failed: {e}"))?;
    Ok(SaveResult {
        ok: true,
        path,
    })
}

/// List a directory (non-recursive), sorted: directories first, then name.
#[tauri::command]
fn list_directory(path: String) -> Result<Vec<FileEntry>, String> {
    let entries = fs::read_dir(&path).map_err(|e| format!("readdir failed: {e}"))?;
    let mut out: Vec<FileEntry> = Vec::new();
    for entry in entries {
        let entry = entry.map_err(|e| format!("readdir entry failed: {e}"))?;
        let meta = entry.metadata().map_err(|e| format!("stat failed: {e}"))?;
        let name = entry.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        out.push(FileEntry {
            name,
            path: entry.path().to_string_lossy().to_string(),
            is_dir: meta.is_dir(),
        });
    }
    out.sort_by(|a, b| match (a.is_dir, b.is_dir) {
        (true, false) => std::cmp::Ordering::Less,
        (false, true) => std::cmp::Ordering::Greater,
        _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
    });
    Ok(out)
}

/// Create a directory (and parents).
#[tauri::command]
fn create_directory(path: String) -> Result<(), String> {
    fs::create_dir_all(&path).map_err(|e| format!("mkdir failed: {e}"))
}

/// Check whether a path exists.
#[tauri::command]
fn path_exists(path: String) -> Result<bool, String> {
    Ok(Path::new(&path).exists())
}

/// Simple health probe used by frontend to verify the Rust side is alive.
#[tauri::command]
fn ping() -> Result<String, String> {
    Ok("pong".to_string())
}

/* ===================== Secrets (OS keychain) =====================
 * API keys never live in JSON config — they go to the platform vault:
 * macOS Keychain / Windows Credential Manager / Linux Secret Service.
 * `account` is a stable id such as "profile:openai-default".
 */

#[tauri::command]
fn secret_set(service: String, account: String, value: String) -> Result<(), String> {
    let entry = keyring::Entry::new(&service, &account)
        .map_err(|e| format!("keychain entry: {e}"))?;
    if value.is_empty() {
        match entry.delete_credential() {
            Ok(_) => Ok(()),
            Err(keyring::Error::NoEntry) => Ok(()),
            Err(e) => Err(format!("keychain delete: {e}")),
        }
    } else {
        entry
            .set_password(&value)
            .map_err(|e| format!("keychain set: {e}"))
    }
}

#[tauri::command]
fn secret_get(service: String, account: String) -> Result<String, String> {
    let entry = keyring::Entry::new(&service, &account)
        .map_err(|e| format!("keychain entry: {e}"))?;
    match entry.get_password() {
        Ok(v) => Ok(v),
        Err(keyring::Error::NoEntry) => Ok(String::new()),
        Err(e) => Err(format!("keychain get: {e}")),
    }
}

#[tauri::command]
fn secret_delete(service: String, account: String) -> Result<(), String> {
    let entry = keyring::Entry::new(&service, &account)
        .map_err(|e| format!("keychain entry: {e}"))?;
    match entry.delete_credential() {
        Ok(_) => Ok(()),
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(format!("keychain delete: {e}")),
    }
}

/// Restrict config file permissions to 0600 (best-effort, unix only).
#[tauri::command]
fn harden_config_file(path: String) -> Result<(), String> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let meta = std::fs::metadata(&path).map_err(|e| format!("stat: {e}"))?;
        let mut perms = meta.permissions();
        perms.set_mode(0o600);
        std::fs::set_permissions(&path, perms).map_err(|e| format!("chmod: {e}"))?;
    }
    #[cfg(not(unix))]
    {
        let _ = path;
    }
    Ok(())
}

#[derive(serde::Serialize)]
struct HttpResult {
    status: u16,
    body: String,
}

/// Generic HTTP POST used by the AI layer (avoids webview CORS/CSP limits).
#[tauri::command]
async fn http_request(
    url: String,
    method: String,
    headers: std::collections::HashMap<String, String>,
    body: String,
    timeout_sec: Option<u64>,
) -> Result<HttpResult, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(timeout_sec.unwrap_or(60)))
        .build()
        .map_err(|e| format!("http client: {e}"))?;
    let builder = match method.to_uppercase().as_str() {
        "GET" => client.get(&url),
        "PUT" => client.put(&url),
        "DELETE" => client.delete(&url),
        _ => client.post(&url),
    };
    let mut builder = builder;
    for (k, v) in headers.iter() {
        builder = builder.header(k, v);
    }
    if !body.is_empty() {
        builder = builder.body(body);
    }
    let resp = builder.send().await.map_err(|e| format!("request failed: {e}"))?;
    let status = resp.status().as_u16();
    let text = resp.text().await.map_err(|e| format!("read body: {e}"))?;
    Ok(HttpResult {
        status,
        body: text,
    })
}

/// Running app version (Cargo package version, kept in sync with tauri.conf).
#[tauri::command]
fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

/// Download a release installer into the user's Downloads folder and return
/// its path. Streams to disk and reports progress (0..1) on `on_progress`
/// when provided; fails loudly but only for the caller that asked — the
/// app itself never waits on this.
#[tauri::command]
async fn download_installer(
    app: tauri::AppHandle,
    url: String,
    filename: String,
    on_progress: tauri::ipc::Channel<f64>,
) -> Result<String, String> {
    use tauri::Manager;
    // No request timeout: installer bundles can be large and links slow;
    // the download must not be aborted on a fixed clock.
    let client = reqwest::Client::builder()
        .build()
        .map_err(|e| format!("http client: {e}"))?;
    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("request failed: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("download failed: HTTP {}", resp.status().as_u16()));
    }
    let total = resp.content_length();
    let dir = app
        .path()
        .download_dir()
        .map_err(|e| format!("download dir: {e}"))?;
    std::fs::create_dir_all(&dir).map_err(|e| format!("create dir: {e}"))?;
    let dest = dir.join(filename);
    let mut file = std::fs::File::create(&dest).map_err(|e| format!("create file: {e}"))?;
    let mut resp = resp;
    let mut received: u64 = 0;
    let mut last_report = std::time::Instant::now();
    while let Some(chunk) = resp.chunk().await.map_err(|e| format!("stream: {e}"))? {
        std::io::Write::write_all(&mut file, &chunk).map_err(|e| format!("write: {e}"))?;
        received += chunk.len() as u64;
        if last_report.elapsed() >= std::time::Duration::from_millis(120) {
            let ch = &on_progress;
            if let Some(t) = total {
                if t > 0 {
                    let _ = ch.send((received as f64 / t as f64).min(1.0));
                }
            }
            last_report = std::time::Instant::now();
        }
    }
    let _ = on_progress.send(1.0);
    Ok(dest.to_string_lossy().to_string())
}

/// Spawn the platform default handler for a local file or URL (detached).
fn spawn_external(target: &str) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let status = std::process::Command::new("open").arg(target).status();
    #[cfg(target_os = "windows")]
    let status = std::process::Command::new("cmd")
        .args(["/C", "start", "", target])
        .status();
    #[cfg(all(unix, not(target_os = "macos")))]
    let status = std::process::Command::new("xdg-open").arg(target).status();
    status
        .map_err(|e| format!("open: {e}"))?
        .success()
        .then_some(())
        .ok_or_else(|| "无法打开目标".to_string())
}

/// Open a local file (installer) or URL with the platform default handler.
#[tauri::command]
fn open_external(target: String) -> Result<(), String> {
    spawn_external(&target)
}

/// Open the downloaded installer, then quit the running app. The bundle
/// replaces the app on the next launch; the running instance must not hold
/// the old bundle open.
#[tauri::command]
fn open_installer_and_quit(app: tauri::AppHandle, target: String) -> Result<(), String> {
    spawn_external(&target)?;
    // Let the external handler detach before tearing the webview down.
    std::thread::sleep(std::time::Duration::from_millis(300));
    app.exit(0);
    Ok(())
}

/// Stream an SSE chat completion to the frontend, one message per complete
/// line. The plain `http_request` command buffers the whole body, which
/// killed token-by-token rendering — this streams chunks as they arrive.
/// Lines are batched (40ms / 8KB) so fast models do not flood the IPC.
/// `ai_cancel` aborts the loop mid-stream.
#[tauri::command]
async fn ai_stream_chat(
    url: String,
    headers: std::collections::HashMap<String, String>,
    body: String,
    on_chunk: tauri::ipc::Channel<String>,
) -> Result<(), String> {
    use std::sync::atomic::Ordering;
    AI_CANCEL.store(false, Ordering::SeqCst);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(300))
        .build()
        .map_err(|e| format!("http client: {e}"))?;
    let mut req = client.post(&url);
    for (k, v) in &headers {
        req = req.header(k, v);
    }
    let mut resp = req
        .body(body)
        .send()
        .await
        .map_err(|e| format!("request failed: {e}"))?;
    let status = resp.status().as_u16();
    if status >= 400 {
        let text = resp.text().await.unwrap_or_default();
        let brief: String = text.chars().take(300).collect();
        return Err(format!("HTTP {status}: {brief}"));
    }
    let mut buf = String::new();
    let mut pending = String::new();
    let mut last_flush = std::time::Instant::now();
    while let Some(chunk) = resp.chunk().await.map_err(|e| format!("stream: {e}"))? {
        if AI_CANCEL.load(Ordering::SeqCst) {
            break;
        }
        buf.push_str(&String::from_utf8_lossy(&chunk));
        while let Some(pos) = buf.find('\n') {
            let line: String = buf.drain(..=pos).collect();
            pending.push_str(&line);
            if last_flush.elapsed() >= std::time::Duration::from_millis(40)
                || pending.len() >= 8192
            {
                on_chunk.send(std::mem::take(&mut pending)).map_err(|e| format!("channel: {e}"))?;
                last_flush = std::time::Instant::now();
            }
        }
    }
    if !pending.is_empty() {
        let _ = on_chunk.send(pending);
    }
    Ok(())
}

/// Abort the in-flight AI stream (`ai_stream_chat` loop checks this).
#[tauri::command]
fn ai_cancel() {
    AI_CANCEL.store(true, std::sync::atomic::Ordering::SeqCst);
}

#[derive(serde::Serialize)]
struct ShellResult {
    code: Option<i32>,
    stdout: String,
    stderr: String,
    /// True when we hit the wall-clock cap — stdout/stderr hold whatever
    /// arrived before the kill, so the agent still gets partial data.
    timed_out: bool,
}

/// Run a shell command (agent tool).
///
/// Timeout scheme: default 300s (disk scans over a big home dir need it),
/// hard cap 1800s via `timeout_sec`. On timeout the process is killed but
/// everything captured so far is returned with `timed_out: true` — a slow
/// `du` still yields the directories it finished. Output is capped at 1MB
/// (discard, keep reading) so a runaway `find` cannot OOM or deadlock the
/// pipe.
#[tauri::command]
async fn run_shell_command(
    command: String,
    cwd: Option<String>,
    timeout_sec: Option<u64>,
) -> Result<ShellResult, String> {
    use std::process::Stdio;
    use tokio::io::AsyncReadExt;
    use tokio::process::Command;

    const OUTPUT_CAP: usize = 1_000_000;
    let timeout = timeout_sec.unwrap_or(300).min(1800);

    let mut cmd = if cfg!(target_os = "windows") {
        let mut c = Command::new("cmd");
        c.arg("/C").arg(&command);
        c
    } else {
        let mut c = Command::new("sh");
        c.arg("-c").arg(&command);
        c
    };
    if let Some(dir) = cwd {
        cmd.current_dir(dir);
    }
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());

    let mut child = cmd.spawn().map_err(|e| format!("spawn failed: {e}"))?;
    let mut child_stdout = child.stdout.take().ok_or("no stdout pipe")?;
    let mut child_stderr = child.stderr.take().ok_or("no stderr pipe")?;

    let mut out_buf: Vec<u8> = Vec::new();
    let mut err_buf: Vec<u8> = Vec::new();
    let mut out_done = false;
    let mut err_done = false;
    let mut timed_out = false;

    let deadline =
        tokio::time::Instant::now() + std::time::Duration::from_secs(timeout);
    let mut out_chunk = [0u8; 8192];
    let mut err_chunk = [0u8; 8192];

    while !out_done || !err_done {
        let remaining = deadline.saturating_duration_since(tokio::time::Instant::now());
        if remaining.is_zero() {
            timed_out = true;
            break;
        }
        tokio::select! {
            biased;
            r = child_stdout.read(&mut out_chunk), if !out_done => {
                match r {
                    Ok(0) => out_done = true,
                    Ok(n) => {
                        // Discard past the cap but keep draining so the
                        // pipe never blocks the child.
                        if out_buf.len() < OUTPUT_CAP {
                            let take = n.min(OUTPUT_CAP - out_buf.len());
                            out_buf.extend_from_slice(&out_chunk[..take]);
                        }
                    }
                    Err(_) => out_done = true,
                }
            }
            r = child_stderr.read(&mut err_chunk), if !err_done => {
                match r {
                    Ok(0) => err_done = true,
                    Ok(n) => {
                        if err_buf.len() < OUTPUT_CAP {
                            let take = n.min(OUTPUT_CAP - err_buf.len());
                            err_buf.extend_from_slice(&err_chunk[..take]);
                        }
                    }
                    Err(_) => err_done = true,
                }
            }
            _ = tokio::time::sleep(std::time::Duration::from_millis(50)) => {
                // idle wake — re-check the deadline
            }
        }
    }

    if timed_out {
        let _ = child.kill().await;
    }
    let status = child.wait().await.map_err(|e| format!("wait: {e}"))?;

    Ok(ShellResult {
        code: status.code(),
        stdout: String::from_utf8_lossy(&out_buf).to_string(),
        stderr: String::from_utf8_lossy(&err_buf).to_string(),
        timed_out,
    })
}

/// Proxy an OpenAI-compatible chat completion request through Rust.
/// Avoids webview CORS/CSP dead-ends and centralizes timeout handling.
#[tauri::command]
async fn ai_request(
    url: String,
    api_key: String,
    body: String,
) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .map_err(|e| format!("http client: {e}"))?;
    let resp = client
        .post(&url)
        .header("Content-Type", "application/json")
        .header("Authorization", format!("Bearer {api_key}"))
        .body(body)
        .send()
        .await
        .map_err(|e| format!("request failed: {e}"))?;
    let status = resp.status();
    let text = resp.text().await.map_err(|e| format!("read body: {e}"))?;
    if !status.is_success() {
        return Err(format!("HTTP {status}: {text}"));
    }
    Ok(text)
}

/// Register MintMD as the OS default handler for Markdown files.
/// Windows: writes HKCU registry (no admin).  Linux: xdg-mime.
/// macOS: LaunchServices decides via Info.plist; we run `duti` when
/// present and otherwise report that the user should use Finder → Get Info.
#[tauri::command]
async fn set_default_markdown_app() -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        // HKCU\Software\Classes\.md → MintMD; per-user, no elevation.
        let exe = std::env::current_exe()
            .map_err(|e| e.to_string())?
            .to_string_lossy()
            .replace('\\', "\\\\");
        for ext in ["md", "markdown", "mdown", "mkd"] {
            let _ = std::process::Command::new("reg")
                .args([
                    "add",
                    &format!("HKCU\\Software\\Classes\\.{ext}"),
                    "/ve",
                    "/d",
                    "MintMD.Markdown",
                    "/f",
                ])
                .output();
            let _ = std::process::Command::new("reg")
                .args([
                    "add",
                    "HKCU\\Software\\Classes\\MintMD.Markdown\\shell\\open\\command",
                    "/ve",
                    "/d",
                    &format!("\"{exe}\" \"%1\""),
                    "/f",
                ])
                .output();
        }
        return Ok("Windows 注册表已写入（对当前用户生效）".into());
    }
    #[cfg(target_os = "linux")]
    {
        // Write a .desktop entry then xdg-mime default.
        let out = std::process::Command::new("sh")
            .arg("-c")
            .arg(
                "mkdir -p ~/.local/share/applications && \
                 printf '[Desktop Entry]\\nName=MintMD\\nExec=mintmd %f\\nMimeType=text/markdown;\\nType=Application\\n' > ~/.local/share/applications/mintmd.desktop && \
                 xdg-mime default mintmd.desktop text/markdown",
            )
            .output()
            .map_err(|e| e.to_string())?;
        if out.status.success() {
            return Ok("已通过 xdg-mime 注册（text/markdown）".into());
        }
        return Err(String::from_utf8_lossy(&out.stderr).to_string());
    }
    #[cfg(target_os = "macos")]
    {
        // Best effort via duti; otherwise tell the user the Finder steps.
        let ok = std::process::Command::new("duti")
            .args(["-s", "com.mintmd.app", ".md", "all"])
            .output();
        return match ok {
            Ok(o) if o.status.success() => Ok("已通过 duti 设置为默认".into()),
            _ => Ok(
                "macOS 需要用户确认：右键任意 .md 文件 → 显示简介 → 打开方式 → 选 MintMD → 全部更改"
                    .into(),
            ),
        };
    }
    #[allow(unreachable_code)]
    {
        Err("当前平台不支持".into())
    }
}

/// Capture a screenshot to a temp PNG and return its path.
/// `mode`: "region" (interactive area pick where supported) | "fullscreen".
#[tauri::command]
async fn capture_screenshot(mode: String) -> Result<String, String> {
    use std::process::Command;

    let out_path = std::env::temp_dir().join(format!(
        "mintmd-shot-{}.png",
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0)
    ));
    let out_str = out_path.to_string_lossy().to_string();
    let region = mode == "region";

    // ---- macOS: built-in screencapture ----
    #[cfg(target_os = "macos")]
    {
        let mut args: Vec<&str> = vec!["-x"]; // silent
        if region {
            args.push("-i"); // interactive region selection
        }
        let status = Command::new("screencapture")
            .args(&args)
            .arg(&out_path)
            .status()
            .map_err(|e| format!("screencapture 启动失败: {e}"))?;
        if !status.success() {
            return Err("已取消截图".into());
        }
        return Ok(out_str);
    }

    // ---- Windows: PowerShell region via Snipping / fullscreen via .NET ----
    #[cfg(target_os = "windows")]
    {
        if region {
            // Best effort: fullscreen capture then let the user crop in-editor
            // (interactive region APIs need extra native deps).
            let _ = region;
        }
        let ps = format!(
            "Add-Type -AssemblyName System.Windows.Forms,System.Drawing;              $b = New-Object System.Drawing.Bitmap([System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Width,              [System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Height);              $g = [System.Drawing.Graphics]::FromImage($b);              $g.CopyFromScreen(0, 0, 0, 0, $b.Size);              $b.Save('{out_str}', [System.Drawing.Imaging.ImageFormat]::Png)",
            out_str = out_str.replace('\\', "\\\\")
        );
        let status = Command::new("powershell")
            .args(["-NoProfile", "-Command", &ps])
            .status()
            .map_err(|e| format!("PowerShell 启动失败: {e}"))?;
        if !status.success() {
            return Err("截图失败".into());
        }
        return Ok(out_str);
    }

    // ---- Linux: try common region/screenshot tools in order ----
    #[cfg(target_os = "linux")]
    {
        let candidates: &[&[&str]] = if region {
            &[
                &["gnome-screenshot", "-a", "-f", &out_str],
                &["spectacle", "-b", "-n", "-r", "-o", &out_str],
                &["scrot", "-s", "-o", &out_str],
                &["import", &out_str], // ImageMagick
            ]
        } else {
            &[
                &["gnome-screenshot", "-f", &out_str],
                &["spectacle", "-b", "-n", "-o", &out_str],
                &["scrot", "-o", &out_str],
                &["import", "-window", "root", &out_str],
            ]
        };
        for cmd in candidates {
            if let Some((name, rest)) = cmd.split_first() {
                if Command::new(name).args(rest).status().map(|s| s.success()).unwrap_or(false) {
                    return Ok(out_str);
                }
            }
        }
        return Err("未找到截图工具（gnome-screenshot / spectacle / scrot）".into());
    }

    #[allow(unreachable_code)]
    {
        Err("当前平台不支持截图".into())
    }
}


use tauri::Manager;

/// Selection script injected into the clipper webview. Highlights
/// block-level elements and supports rectangle selection. The capture
/// step is driven from the main window via `clip_capture` (eval + callback)
/// so no remote IPC is required.
const CLIPPER_INIT: &str = r#"
(function () {
  if (window.__mintClipInstalled) return;
  window.__mintClipInstalled = true;

  const css = `
    .mint-clip-sel { outline: 2px solid #10b981 !important; outline-offset: 2px; background: rgb(16 185 129 / 0.12) !important; cursor: pointer; }
    .mint-clip-hover { outline: 1.5px dashed rgb(16 185 129 / 0.7) !important; outline-offset: 2px; cursor: pointer; }
    .mint-clip-rect { position: fixed; border: 1.5px solid #10b981; background: rgb(16 185 129 / 0.14); z-index: 2147483646; pointer-events: none; border-radius: 2px; }
    .mint-clip-bar {
      position: fixed; top: 12px; right: 12px; z-index: 2147483647;
      display: flex; gap: 6px; padding: 8px; border-radius: 12px;
      background: rgba(20,20,20,0.92); color: #fff;
      font: 12px/1.2 -apple-system, sans-serif; box-shadow: 0 8px 30px rgba(0,0,0,0.35);
      /* The bar floats over page content — only its controls should catch
         clicks; the gaps between them must not block the page underneath. */
      pointer-events: none;
    }
    .mint-clip-bar button { border: none; border-radius: 8px; padding: 7px 12px; cursor: pointer; background: #2a2a2a; color: #fff; font-weight: 600; pointer-events: auto; }
    .mint-clip-bar button:hover { background: #3a3a3a; }
    .mint-clip-bar button.on { background: #10b981; color: #042f2e; }
    .mint-clip-hint { opacity: 0.8; padding: 7px 4px; }
    .mint-clip-grip { cursor: move; padding: 7px 2px; opacity: 0.6; pointer-events: auto; user-select: none; }
  `;

  // The script is injected at document-start when <body> may not exist yet —
  // building the toolbar there used to throw and kill all selection hooks.
  // Style injection lives in install() too: document.documentElement is null
  // at document-start, and a throw there aborted everything after it.
  const SEL = 'h1,h2,h3,h4,h5,h6,p,li,pre,blockquote,figure,table,img,ul,ol';
  // Block-level containers that are meaningful selection targets when the
  // clicked element is not in SEL (e.g. Baidu's div-based search results).
  const BLOCK = 'div,section,article,main,aside,header,footer,nav,form,fieldset,details,figure,td,th,dd,dt';
  // 默认「浏览」：和普通网页一样正常点；点工具条「选择」才进入框选模式。
  let mode = false;
  let bar = null;

  /** Resolve the element a click should select: closest SEL match, else
   *  the nearest block-level ancestor with text content. */
  function resolveTarget(el) {
    if (!el || el.nodeType !== 1) return null;
    const sel = el.closest && el.closest(SEL);
    if (sel) return sel;
    let cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      if (cur.nodeType === 1 && cur.matches && cur.matches(BLOCK)) {
        if ((cur.textContent || '').trim().length > 0) return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function ensureStyle() {
    if (!document.documentElement) return;
    if (!document.querySelector('#mint-clip-style')) {
      const style = document.createElement('style');
      style.id = 'mint-clip-style';
      style.textContent = css;
      document.documentElement.appendChild(style);
    }
  }

  function ensureBar() {
    if (!document.body) return;
    if (bar && document.body.contains(bar)) return;
    bar = document.createElement('div');
    bar.className = 'mint-clip-bar';
    const mk = (label, cls, fn) => {
      const b = document.createElement('button');
      b.textContent = label;
      if (cls) b.className = cls;
      b.addEventListener('click', fn);
      bar.appendChild(b);
      return b;
    };
    const hint = document.createElement('span');
    hint.className = 'mint-clip-hint';
    const modeBtn = mk('选择', '', () => {
      mode = !mode;
      modeBtn.classList.toggle('on', mode);
      modeBtn.textContent = mode ? '选择中' : '选择';
      hint.textContent = mode ? '点击/框选内容' : '点「选择」开始剪藏';
    });
    mk('全选', '', () => {
      document.querySelectorAll(SEL).forEach((el) => el.classList.add('mint-clip-sel'));
    });
    mk('清空', '', () => {
      document.querySelectorAll('.mint-clip-sel').forEach((el) => el.classList.remove('mint-clip-sel'));
    });
    hint.textContent = '点「选择」开始剪藏';
    bar.appendChild(hint);
    // Drag handle — the bar floats over page content, so users need to
    // move it out of the way of whatever they are clipping.
    const grip = document.createElement('span');
    grip.className = 'mint-clip-grip';
    grip.textContent = '⋮⋮';
    grip.title = '拖动移动';
    bar.appendChild(grip);
    let dragOff = null;
    grip.addEventListener('mousedown', (e) => {
      e.preventDefault();
      const r = bar.getBoundingClientRect();
      dragOff = { x: e.clientX - r.left, y: e.clientY - r.top };
    });
    document.addEventListener('mousemove', (e) => {
      if (!dragOff) return;
      bar.style.left = (e.clientX - dragOff.x) + 'px';
      bar.style.top = (e.clientY - dragOff.y) + 'px';
      bar.style.right = 'auto';
    });
    document.addEventListener('mouseup', () => { dragOff = null; });
    document.body.appendChild(bar);
  }

  // Delegated hooks live on document, so they survive the per-page elements that
  // get replaced after navigation instead of detaching with them.
  document.addEventListener('mouseover', (e) => {
    if (!mode) return;
    const el = resolveTarget(e.target);
    if (el) el.classList.add('mint-clip-hover');
  });
  document.addEventListener('mouseout', (e) => {
    const el = resolveTarget(e.target);
    if (el) el.classList.remove('mint-clip-hover');
  });
  document.addEventListener('click', (ev) => {
    if (!mode) return;
    if (ev.target.closest && ev.target.closest('.mint-clip-bar')) return;
    // Alt+click: select the parent container (article/main/section/div)
    // so a whole article can be picked in one click.
    if (ev.altKey) {
      const parent = ev.target.closest && ev.target.closest('article,main,section,aside,div');
      if (parent && parent !== document.body) {
        ev.preventDefault();
        ev.stopPropagation();
        parent.classList.toggle('mint-clip-sel');
        return;
      }
    }
    const block = resolveTarget(ev.target);
    if (block) {
      ev.preventDefault();
      ev.stopPropagation();
      block.classList.toggle('mint-clip-sel');
      return;
    }
    // 选择模式下不激活页面自身的链接/表单控件，避免被当成可点击输入。
    const ctrl = ev.target.closest && ev.target.closest('a,input,textarea,button,select,label,[role="button"]');
    if (ctrl) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  });

  let start = null;
  let rectEl = null;
  document.addEventListener('mousedown', (e) => {
    if (!mode || e.button !== 0) return;
    if (e.target.closest('.mint-clip-bar')) return;
    start = { x: e.clientX, y: e.clientY };
    rectEl = document.createElement('div');
    rectEl.className = 'mint-clip-rect';
    document.body.appendChild(rectEl);
  });
  document.addEventListener('mousemove', (e) => {
    if (!start || !rectEl) return;
    rectEl.style.left = Math.min(start.x, e.clientX) + 'px';
    rectEl.style.top = Math.min(start.y, e.clientY) + 'px';
    rectEl.style.width = Math.abs(e.clientX - start.x) + 'px';
    rectEl.style.height = Math.abs(e.clientY - start.y) + 'px';
  });
  document.addEventListener('mouseup', (e) => {
    if (!start || !rectEl) return;
    const x1 = Math.min(start.x, e.clientX);
    const y1 = Math.min(start.y, e.clientY);
    const x2 = Math.max(start.x, e.clientX);
    const y2 = Math.max(start.y, e.clientY);
    rectEl.remove();
    rectEl = null;
    start = null;
    if (x2 - x1 < 6 && y2 - y1 < 6) return;
    document.querySelectorAll(SEL).forEach((el) => {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cx >= x1 && cx <= x2 && cy >= y1 && cy <= y2) el.classList.add('mint-clip-sel');
    });
  });

  function install() {
    ensureStyle();
    ensureBar();
    // Self-heal: if the host page's SPA strips our bar after navigation, put it back.
    const obs = new MutationObserver(() => ensureBar());
    obs.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', install);
  } else {
    install();
  }

  // async collector: pulls images with the page's own cookies, then
  // publishes the payload on window.__mintClipResult for clip_capture.
  window.__mintClipRun = function () {
    // Clear the previous result first — the Rust poll reads
    // __mintClipResult immediately, and a stale empty result from an
    // earlier capture would be returned before this run finishes.
    window.__mintClipResult = null;
    (async () => {
      const parts = [];
      document.querySelectorAll('.mint-clip-sel').forEach((el) => parts.push(el.outerHTML));
      const images = [];
      for (const el of document.querySelectorAll('.mint-clip-sel img')) {
        const src = el.currentSrc || el.src;
        if (!src || src.startsWith('data:')) continue;
        try {
          const r = await fetch(src, { credentials: 'include' });
          const b = await r.blob();
          const dataUrl = await new Promise((res) => {
            const fr = new FileReader();
            fr.onload = () => res(fr.result);
            fr.readAsDataURL(b);
          });
          images.push({ url: src, dataUrl });
        } catch (e) {}
      }
      window.__mintClipResult = {
        html: parts.join('\n'),
        images,
        title: document.title,
        url: location.href,
      };
    })();
  };
})();
"#;

/// Shared clipper webview builder (external URL + selection script +
/// page-load events forwarded to the frontend).
/// A real browser User-Agent — WKWebView's default UA makes sites like
/// baidu.com serve an https→http redirect stub, which ATS then blocks,
/// leaving a blank preview.
fn clipper_user_agent() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15"
    }
    #[cfg(target_os = "windows")]
    {
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
    }
}

fn clipper_webview_builder(
    app: &tauri::AppHandle,
    target: tauri::Url,
) -> tauri::webview::WebviewBuilder<tauri::Wry> {
    use tauri::{WebviewBuilder, WebviewUrl};
    let app_for_load = app.clone();
    WebviewBuilder::new("clipper", WebviewUrl::External(target))
        .user_agent(clipper_user_agent())
        .initialization_script(CLIPPER_INIT)
        .on_page_load(move |_webview, payload| {
            use tauri::Emitter;
            let state = match payload.event() {
                tauri::webview::PageLoadEvent::Started => "loading",
                tauri::webview::PageLoadEvent::Finished => "ready",
            };
            let _ = app_for_load.emit("mintmd://clipper-load", state);
        })
}

/// Embed the clip page as a child webview covering the modal's preview
/// area — no extra window, and the selection script runs inside it.
#[tauri::command]
fn clip_embed(
    app: tauri::AppHandle,
    url: String,
    x: f64,
    y: f64,
    w: f64,
    h: f64,
) -> Result<(), String> {
    use tauri::{LogicalPosition, LogicalSize};

    if let Some(old) = app.get_webview("clipper") {
        // Hide first — even if close is delayed, nothing stays on screen.
        let _ = old.hide();
        let _ = old.close();
    }
    let window = app
        .get_webview_window("main")
        .ok_or("主窗口未打开")?;
    let target = url.parse::<tauri::Url>().map_err(|e| format!("非法网址: {e}"))?;
    window
        .as_ref()
        .window()
        .add_child(
            clipper_webview_builder(&app, target),
            LogicalPosition::new(x, y),
            LogicalSize::new(w, h),
        )
        .map_err(|e| format!("打开剪藏视图失败: {e}"))?;
    Ok(())
}

/// Dev self-test (`MINTMD_CLIP_TEST=1`): embed a clipper webview at a
/// fixed rect, sample URL / position / size / page state for ~6s, write
/// `/tmp/clip-test.json`, exit. Diagnoses blank or shaking previews
/// without needing to drive the GUI.
fn spawn_clip_self_test(app: tauri::AppHandle) {
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(2500));
        let url = std::env::var("MINTMD_CLIP_TEST_URL")
            .unwrap_or_else(|_| "https://www.baidu.com".into());
        let Some(window) = app.get_webview_window("main") else {
            let _ = std::fs::write("/tmp/clip-test.json", r#"{"error":"no main window"}"#);
            std::process::exit(0);
        };
        let Ok(target) = url.parse::<tauri::Url>() else {
            let _ = std::fs::write("/tmp/clip-test.json", r#"{"error":"bad url"}"#);
            std::process::exit(0);
        };
        if let Err(e) = window.as_ref().window().add_child(
            clipper_webview_builder(&app, target),
            tauri::LogicalPosition::new(80.0, 120.0),
            tauri::LogicalSize::new(800.0, 500.0),
        ) {
            let _ = std::fs::write("/tmp/clip-test.json", format!(r#"{{"error":"{e}"}}"#));
            std::process::exit(0);
        }

        let mut samples: Vec<serde_json::Value> = Vec::new();
        for i in 0..40u32 {
            std::thread::sleep(std::time::Duration::from_millis(150));
            let mut s = serde_json::json!({ "t_ms": i * 150 });
            if let Some(wv) = app.get_webview("clipper") {
                s["url"] = serde_json::Value::String(
                    wv.url().map(|u| u.to_string()).unwrap_or_default(),
                );
                if let Ok(p) = wv.position() {
                    s["pos"] = serde_json::json!([p.x, p.y]);
                }
                if let Ok(sz) = wv.size() {
                    s["size"] = serde_json::json!([sz.width, sz.height]);
                }
                let (tx, rx) = std::sync::mpsc::channel();
                let js = "JSON.stringify({href:location.href,rs:document.readyState,title:document.title,len:document.body?document.body.innerHTML.length:-1,head:document.documentElement?document.documentElement.outerHTML.slice(0,160):null,res:performance.getEntriesByType('resource').length,mint:!!window.__mintClipInstalled})";
                if wv.eval_with_callback(js, move |r| {
                    let _ = tx.send(r);
                }).is_ok()
                {
                    if let Ok(v) = rx.recv_timeout(std::time::Duration::from_millis(300)) {
                        s["page"] = serde_json::Value::String(v);
                    }
                }
            }
            if let Ok(p) = window.outer_position() {
                s["win"] = serde_json::json!([p.x, p.y]);
            }
            samples.push(s);
        }
        let out = serde_json::to_string_pretty(&samples).unwrap_or_else(|_| "[]".into());
        let _ = std::fs::write("/tmp/clip-test.json", out);
        std::process::exit(0);
    });
}

/// Keep the embedded clip webview aligned with the preview area.
#[tauri::command]
fn clip_embed_bounds(app: tauri::AppHandle, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
    use tauri::{LogicalPosition, LogicalSize};
    let webview = app.get_webview("clipper").ok_or("剪藏视图未打开")?;
    webview
        .set_position(LogicalPosition::new(x, y))
        .map_err(|e| format!("定位失败: {e}"))?;
    webview
        .set_size(LogicalSize::new(w, h))
        .map_err(|e| format!("尺寸失败: {e}"))?;
    Ok(())
}

#[tauri::command]
fn clip_embed_close(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(webview) = app.get_webview("clipper") {
        // Hide first: the child webview is a native layer above the main
        // window — if close ever lags or fails, a leftover strip (with its
        // injected toolbar) must not keep floating over the app UI.
        let _ = webview.hide();
        let _ = webview.close();
    }
    Ok(())
}

/// Capture the current selection (HTML + cookie-authenticated images)
/// from the embedded clip webview.
#[tauri::command]
async fn clip_capture(app: tauri::AppHandle) -> Result<String, String> {
    let webview = app.get_webview("clipper").ok_or("剪藏视图未打开")?;

    // kick off the async in-page collector (downloads images with cookies)
    webview
        .eval("window.__mintClipRun && window.__mintClipRun()")
        .map_err(|e| format!("触发抓取失败: {e}"))?;

    // poll for the result (eval_with_callback cannot return async values)
    for _ in 0..300 {
        let (tx, rx) = tokio::sync::oneshot::channel::<String>();
        let tx_slot = std::sync::Mutex::new(Some(tx));
        webview
            .eval_with_callback(
                "JSON.stringify(window.__mintClipResult || null)",
                move |result| {
                    if let Ok(mut guard) = tx_slot.lock() {
                        if let Some(tx) = guard.take() {
                            let _ = tx.send(result);
                        }
                    }
                },
            )
            .map_err(|e| format!("读取页面失败: {e}"))?;

        match tokio::time::timeout(std::time::Duration::from_millis(400), rx).await {
            Ok(Ok(v)) if v != "null" && !v.is_empty() => return Ok(v),
            _ => {}
        }
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    }
    Err("抓取超时：请确认已在页面中选中内容".into())
}

/// Maximize / restore the main window so the embedded clip view grows.
#[tauri::command]
fn clip_fullscreen(app: tauri::AppHandle, enable: bool) -> Result<(), String> {
    let window = app.get_webview_window("main").ok_or("主窗口未打开")?;
    window
        .set_fullscreen(enable)
        .map_err(|e| format!("全屏失败: {e}"))
}


/* ===================== MCP (Model Context Protocol) client =====================
 * Persistent stdio JSON-RPC processes, one per server id. Lifecycle:
 *   mcp_connect(id, command, args, env) -> spawn + initialize handshake
 *   mcp_request(id, method, params)     -> one JSON-RPC round-trip
 *   mcp_disconnect(id)                  -> kill
 */

struct McpProc {
    child: std::process::Child,
    stdin: std::process::ChildStdin,
    reader: std::io::BufReader<std::process::ChildStdout>,
    next_id: u64,
}

static MCP_PROCS: std::sync::LazyLock<std::sync::Mutex<std::collections::HashMap<String, McpProc>>> =
    std::sync::LazyLock::new(|| std::sync::Mutex::new(std::collections::HashMap::new()));

fn mcp_send_receive(proc: &mut McpProc, method: &str, params: serde_json::Value) -> Result<serde_json::Value, String> {
    use std::io::{BufRead, Write};

    proc.next_id += 1;
    let id = proc.next_id;
    let req = serde_json::json!({
        "jsonrpc": "2.0",
        "id": id,
        "method": method,
        "params": params,
    });
    writeln!(proc.stdin, "{}", req).map_err(|e| format!("write: {e}"))?;
    proc.stdin.flush().map_err(|e| format!("flush: {e}"))?;

    // Read stdout line-by-line until we see a response with our id.
    for _ in 0..400 {
        let mut line = String::new();
        let n = proc.reader.read_line(&mut line).map_err(|e| format!("read: {e}"))?;
        if n == 0 {
            return Err("MCP 服务进程已退出".into());
        }
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if let Ok(v) = serde_json::from_str::<serde_json::Value>(trimmed) {
            if v.get("id").and_then(|x| x.as_u64()) == Some(id) {
                if let Some(err) = v.get("error") {
                    return Err(format!("MCP 错误: {err}"));
                }
                return Ok(v.get("result").cloned().unwrap_or(serde_json::Value::Null));
            }
            // notification (no id) — keep reading
        }
    }
    Err("MCP 响应超时".into())
}

/// Spawn an MCP server and perform the initialize handshake.
#[tauri::command]
async fn mcp_connect(
    id: String,
    command: String,
    args: Vec<String>,
    env: std::collections::HashMap<String, String>,
) -> Result<String, String> {
    use std::io::Write;
    use std::process::{Command, Stdio};

    let mut map = MCP_PROCS.lock().map_err(|e| e.to_string())?;
    if map.contains_key(&id) {
        return Ok("已连接".into());
    }

    let mut cmd = Command::new(&command);
    cmd.args(&args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    for (k, v) in env.iter() {
        if !v.is_empty() {
            cmd.env(k, v);
        }
    }
    let mut child = cmd.spawn().map_err(|e| format!("启动 MCP 服务失败: {e}"))?;
    let stdin = child.stdin.take().ok_or("MCP stdin 不可用")?;
    let stdout = child.stdout.take().ok_or("MCP stdout 不可用")?;

    let reader = std::io::BufReader::new(stdout);
    let mut proc = McpProc {
        child,
        stdin,
        reader,
        next_id: 0,
    };

    // initialize handshake
    let result = mcp_send_receive(
        &mut proc,
        "initialize",
        serde_json::json!({
            "protocolVersion": "2024-11-05",
            "capabilities": {},
            "clientInfo": { "name": "MintMD", "version": "0.1.0" },
        }),
    );
    match result {
        Ok(info) => {
            // fire-and-forget initialized notification
            let _ = writeln!(proc.stdin, "{{\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\"}}");
            let _ = proc.stdin.flush();
            map.insert(id, proc);
            Ok(info.to_string())
        }
        Err(e) => {
            let _ = proc.child.kill();
            Err(e)
        }
    }
}

/// Send a JSON-RPC request to a connected MCP server.
#[tauri::command]
async fn mcp_request(id: String, method: String, params: serde_json::Value) -> Result<serde_json::Value, String> {
    let mut map = MCP_PROCS.lock().map_err(|e| e.to_string())?;
    let proc = map.get_mut(&id).ok_or("MCP 服务未连接")?;
    mcp_send_receive(proc, &method, params)
}

/// Disconnect and kill an MCP server process.
#[tauri::command]
fn mcp_disconnect(id: String) -> Result<(), String> {
    let mut map = MCP_PROCS.lock().map_err(|e| e.to_string())?;
    if let Some(mut proc) = map.remove(&id) {
        let _ = proc.child.kill();
    }
    Ok(())
}

/// The first CLI argument that points at an existing file (Windows/Linux
/// pass the double-clicked document as argv[1]).
fn file_from_args() -> Option<String> {
    std::env::args().nth(1).filter(|a| {
        !a.starts_with('-') && std::path::Path::new(a).is_file()
    })
}

/// Tell the webview to open a document (emitted as the `mintmd://open-file` event).
/// Pending "open with" document — the OS may deliver it before the
/// webview has its listener attached, so we buffer and the frontend
/// picks it up via `take_pending_open_file`.
static PENDING_OPEN: std::sync::LazyLock<std::sync::Mutex<Option<String>>> =
    std::sync::LazyLock::new(|| std::sync::Mutex::new(None));

/// Set by `ai_cancel` to abort the in-flight AI stream.
static AI_CANCEL: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

fn emit_open_file(app: &tauri::AppHandle, path: std::path::PathBuf) {
    use tauri::Emitter;
    let s = path.to_string_lossy().to_string();
    if let Ok(mut pending) = PENDING_OPEN.lock() {
        *pending = Some(s.clone());
    }
    let _ = app.emit("mintmd://open-file", s);
}

/// Hand the buffered document to the frontend once its listener is up.
#[tauri::command]
fn take_pending_open_file() -> Option<String> {
    PENDING_OPEN
        .lock()
        .ok()
        .and_then(|mut p| p.take())
}

/// macOS app menu. Built by hand so ⌘W means 「关闭标签页」 (forwarded to
/// the webview) instead of the default Close Window, while the standard
/// Edit items keep ⌘C/⌘V/⌘Z working.
#[cfg(target_os = "macos")]
fn macos_menu(app: &tauri::AppHandle) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{Menu, MenuItem, PredefinedMenuItem, Submenu};
    let app_menu = Submenu::with_items(
        app,
        "MintMD",
        true,
        &[
            &PredefinedMenuItem::about(app, None, None)?,
            &PredefinedMenuItem::separator(app)?,
            &PredefinedMenuItem::hide(app, None)?,
            &PredefinedMenuItem::quit(app, None)?,
        ],
    )?;
    let file_menu = Submenu::with_items(
        app,
        "File",
        true,
        &[&MenuItem::with_id(
            app,
            "close-tab",
            "Close Tab",
            true,
            Some("CmdOrCtrl+W"),
        )?],
    )?;
    let edit_menu = Submenu::with_items(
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
            // Custom item so ⌘A is forwarded to the webview and runs the editor's
            // own select-all (the native responder does not reach ProseMirror).
            &MenuItem::with_id(
                app,
                "select-all",
                "Select All",
                true,
                Some("CmdOrCtrl+A"),
            )?,
        ],
    )?;
    let window_menu = Submenu::with_items(
        app,
        "Window",
        true,
        &[
            &PredefinedMenuItem::minimize(app, None)?,
            &PredefinedMenuItem::maximize(app, None)?,
        ],
    )?;
    Menu::with_items(app, &[&app_menu, &file_menu, &edit_menu, &window_menu])
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            ping,
            take_pending_open_file,
            read_text_file,
            write_text_file,
            write_binary_file,
            list_directory,
            create_directory,
            path_exists,
            ai_request,
            http_request,
            app_version,
            download_installer,
            open_external,
            open_installer_and_quit,
            ai_stream_chat,
            ai_cancel,
            run_shell_command,
            secret_set,
            secret_get,
            secret_delete,
            harden_config_file,
            set_default_markdown_app,
            capture_screenshot,
            read_binary_file,
            clip_embed,
            clip_embed_bounds,
            clip_embed_close,
            clip_capture,
            clip_fullscreen,
            mcp_connect,
            mcp_request,
            mcp_disconnect,
        ]);

    // macOS: the menu's ⌘W becomes 「Close Tab」 and is forwarded to the
    // webview — the default Close Window would tear the app down.
    #[cfg(target_os = "macos")]
    let builder = builder.menu(macos_menu).on_menu_event(|app, event| {
        use tauri::Emitter;
        match event.id().0.as_str() {
            "close-tab" => {
                let _ = app.emit("mintmd://close-tab", ());
            }
            "select-all" => {
                let _ = app.emit("mintmd://select-all", ());
            }
            _ => {}
        }
    });

    let app = builder
        .build(tauri::generate_context!())
        .expect("error while running MintMD");

    if std::env::var("MINTMD_CLIP_TEST").is_ok() {
        spawn_clip_self_test(app.handle().clone());
    }

    let app_handle = app.handle().clone();

    // Windows / Linux: the document arrives as a CLI argument at launch.
    if let Some(path) = file_from_args() {
        emit_open_file(&app_handle, std::path::PathBuf::from(path));
    }

    app.run(|handle, event| {
        match event {
            // macOS: Finder "Open With" / default-app double-click arrives here.
            // RunEvent::Opened only exists on Apple/Android targets — keep the
            // arm behind cfg so Linux/Windows builds still compile.
            #[cfg(any(target_os = "macos", target_os = "ios", target_os = "android"))]
            tauri::RunEvent::Opened { urls } => {
                for url in urls {
                    if let Ok(path) = url.to_file_path() {
                        emit_open_file(handle, path);
                    }
                }
            }
            // Last window destroyed → quit. macOS keeps the process alive
            // after the final window closes (dock icon lingers); a single
            // window editor should exit with it.
            tauri::RunEvent::WindowEvent {
                event: tauri::WindowEvent::Destroyed,
                ..
            } => {
                if handle.webview_windows().is_empty() {
                    handle.exit(0);
                }
            }
            _ => {}
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn app_version_is_semver_shaped() {
        let v = app_version();
        assert!(!v.is_empty());
        let parts: Vec<&str> = v.split('.').collect();
        assert!(parts.len() >= 2, "version should look like x.y[.z]: {v}");
        assert!(parts.iter().all(|p| p.chars().all(|c| c.is_ascii_digit())));
    }

    #[tokio::test]
    async fn shell_returns_output_without_timeout() {
        let r = run_shell_command("echo hello".into(), None, Some(5))
            .await
            .unwrap();
        assert!(r.stdout.contains("hello"));
        assert!(!r.timed_out);
        assert_eq!(r.code, Some(0));
    }

    #[tokio::test]
    async fn shell_timeout_keeps_partial_output() {
        // Print, then hang past a 1s cap — partial output must survive.
        let r = run_shell_command("echo start-marker; sleep 30".into(), None, Some(1))
            .await
            .unwrap();
        assert!(r.timed_out, "should have hit the cap");
        assert!(
            r.stdout.contains("start-marker"),
            "partial output must be kept, got: {:?}",
            r.stdout
        );
    }

    #[tokio::test]
    async fn shell_timeout_cap_is_bounded() {
        // timeout_sec is capped at 1800 — a huge request must not hang the test.
        // (We only assert the cap logic by passing an absurd value with a
        // command that finishes instantly; the cap itself is `min(1800)`.)
        let r = run_shell_command("echo ok".into(), None, Some(999_999))
            .await
            .unwrap();
        assert!(r.stdout.contains("ok"));
        assert!(!r.timed_out);
    }
}
