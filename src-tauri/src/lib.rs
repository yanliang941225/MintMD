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
        ])
        .run(tauri::generate_context!())
        .expect("error while running MintMD");
}
