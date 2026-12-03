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

#[derive(serde::Serialize)]
struct ShellResult {
    code: Option<i32>,
    stdout: String,
    stderr: String,
}

/// Run a shell command (agent tool). Hard-capped so it cannot hang forever.
#[tauri::command]
async fn run_shell_command(
    command: String,
    cwd: Option<String>,
    timeout_sec: Option<u64>,
) -> Result<ShellResult, String> {
    use std::process::Stdio;
    use tokio::process::Command;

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

    let out = tokio::time::timeout(
        std::time::Duration::from_secs(timeout_sec.unwrap_or(30)),
        cmd.output(),
    )
    .await
    .map_err(|_| "命令超时".to_string())?
    .map_err(|e| format!("spawn failed: {e}"))?;

    Ok(ShellResult {
        code: out.status.code(),
        stdout: String::from_utf8_lossy(&out.stdout).to_string(),
        stderr: String::from_utf8_lossy(&out.stderr).to_string(),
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            ping,
            read_text_file,
            write_text_file,
            write_binary_file,
            list_directory,
            create_directory,
            path_exists,
            ai_request,
            http_request,
            run_shell_command,
            secret_set,
            secret_get,
            secret_delete,
            harden_config_file,
        ])
        .run(tauri::generate_context!())
        .expect("error while running MintMD");
}
