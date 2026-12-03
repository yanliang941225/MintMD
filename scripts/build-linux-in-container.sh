#!/usr/bin/env bash
# Runs INSIDE the Linux build container. Expects the repo mounted at /app.
# node_modules / cargo / npm caches are docker volumes (not the host's dirs).
set -euo pipefail

cd /app
export PATH="/root/.cargo/bin:$PATH"

echo "==> node $(node -v) / rustc $(rustc --version)"

# Always (re)install — host node_modules must not leak in (wrong platform binaries).
echo "==> npm ci"
npm ci --no-audit --no-fund

echo "==> typecheck + tests"
npx tsc --noEmit
npx vitest run

echo "==> tauri build (deb + appimage)"
npx tauri build --bundles deb,appimage

mkdir -p /app/release
# only the product bundles — skip linuxdeploy helper tools
find src-tauri/target/release/bundle -type f \
  \( -name '*.deb' -o -name 'MintMD*.AppImage' \) \
  -exec cp -v {} /app/release/ \;

echo "==> linux artifacts:"
ls -lh /app/release/
