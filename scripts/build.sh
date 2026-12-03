#!/usr/bin/env bash
# Package MintMD for the current platform.
#   macOS   → .app + .dmg
#   Windows → .msi + .exe (NSIS)   (run from Windows or GitHub Actions)
#   Linux   → .deb + .AppImage     (run from Linux or GitHub Actions)
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v cargo >/dev/null 2>&1; then
  # shellcheck disable=SC1090
  source "$HOME/.cargo/env" 2>/dev/null || {
    echo "Rust not found — install via https://rustup.rs" >&2
    exit 1
  }
fi

echo "==> typecheck"
npx tsc --noEmit

echo "==> tests"
npx vitest run

echo "==> tauri build"
npx tauri build "$@"

echo
echo "==> artifacts"
find src-tauri/target/release/bundle -type f \
  \( -name '*.dmg' -o -name '*.app' -o -name '*.msi' -o -name '*.exe' \
     -o -name '*.deb' -o -name '*.AppImage' \) \
  -exec ls -lh {} \;
