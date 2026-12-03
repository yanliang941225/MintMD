// MintMD Tauri entrypoint.
// Re-exports the app library so `cargo build` produces the expected cdylib.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    mintmd_lib::run()
}
