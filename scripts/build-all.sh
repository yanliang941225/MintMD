#!/usr/bin/env bash
# MintMD — one-shot multi-platform packaging.
#
#   ./scripts/build-all.sh              # macOS + Linux(docker) + Windows hint
#   ./scripts/build-all.sh --macos      # macOS only
#   ./scripts/build-all.sh --linux      # Linux only (needs Docker)
#   ./scripts/build-all.sh --no-linux   # skip Linux even if Docker exists
#
# All artifacts land in ./release/
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
mkdir -p release

DO_MAC=1
DO_LINUX=1
DO_WIN=1
for arg in "$@"; do
  case "$arg" in
    --macos) DO_LINUX=0; DO_WIN=0 ;;
    --linux) DO_MAC=0; DO_WIN=0 ;;
    --windows) DO_MAC=0; DO_LINUX=0 ;;
    --no-linux) DO_LINUX=0 ;;
    --no-macos) DO_MAC=0 ;;
    --no-windows) DO_WIN=0 ;;
  esac
done

hr() { printf '\n\033[1m== %s ==\033[0m\n' "$*"; }

# ---------- macOS ----------
if [ "$DO_MAC" = 1 ]; then
  if [[ "$(uname)" == "Darwin" ]]; then
    hr "macOS 打包"
    if [ ! -d node_modules ]; then npm ci --no-audit --no-fund; fi
    npx tsc --noEmit
    npx vitest run
    # universal: one binary for both Apple Silicon and Intel
    npx tauri build --target universal-apple-darwin
    UB=src-tauri/target/universal-apple-darwin/release/bundle
    find "$UB" -type f \
      \( -name '*.dmg' -o -name '*.app' \) -maxdepth 3 \
      -exec cp -R {} release/ \; 2>/dev/null || true
    # .app is a directory — copy explicitly
    if [ -d "$UB/macos/MintMD.app" ]; then
      rm -rf release/MintMD.app
      cp -R "$UB/macos/MintMD.app" release/
    fi
    ls -lh release/ | sed -n '1,20p'
  else
    hr "跳过 macOS（当前不是 macOS）"
  fi
fi

# ---------- Linux (Docker) ----------
if [ "$DO_LINUX" = 1 ]; then
  hr "Linux 打包（Docker）"
  if ! command -v docker >/dev/null 2>&1; then
    echo "未找到 Docker，跳过 Linux。安装后重跑即可。"
  elif ! docker info >/dev/null 2>&1; then
    echo "Docker 守护进程未运行，尝试启动 Docker Desktop…"
    open -a Docker 2>/dev/null || true
    for i in $(seq 1 18); do
      docker info >/dev/null 2>&1 && break
      sleep 5
    done
    if ! docker info >/dev/null 2>&1; then
      echo "Docker 仍不可用，跳过 Linux。"
    else
      LINUX_OK=1
    fi
  else
    LINUX_OK=1
  fi

  if [ "${LINUX_OK:-0}" = 1 ]; then
    IMAGE=mintmd-linux-builder
    echo "==> 构建/复用镜像 $IMAGE"
    docker build -f scripts/Dockerfile.linux -t "$IMAGE" scripts
    echo "==> 容器内编译 Linux 产物（依赖装进 docker volume，不碰本机 node_modules）"
    docker run --rm \
      -v "$ROOT":/app \
      -v mintmd-linux-node-modules:/app/node_modules \
      -v mintmd-linux-cargo:/root/.cargo \
      -v mintmd-linux-npm-cache:/root/.npm \
      -w /app \
      "$IMAGE" bash scripts/build-linux-in-container.sh
    echo "==> Linux 产物已拷贝到 release/"
  fi
fi

# ---------- Windows ----------
if [ "$DO_WIN" = 1 ]; then
  hr "Windows 打包"
  if command -v gh >/dev/null 2>&1 && git remote get-url origin >/dev/null 2>&1; then
    echo "检测到 gh + origin，触发 GitHub Actions 构建 Windows…"
    TAG="local-build-$(date +%Y%m%d-%H%M%S)"
    git tag -f "$TAG" >/dev/null 2>&1
    git push origin "$TAG"
    echo "已推送标签 $TAG，Actions 将构建三端并创建 Draft Release。"
    echo "下载 Windows 产物：gh release download $TAG -D release/"
  else
    cat <<'EOF'
Windows 无法从 macOS 可靠交叉编译（WebView2 + NSIS/WiX 需 Windows 工具链）。
请任选其一：
  1) 推送标签触发 CI（推荐）：
       git tag v0.1.0 && git push origin v0.1.0
     在 GitHub Release 页下载 .msi / .exe
  2) 安装 GitHub CLI 后重跑本脚本：
       brew install gh && gh auth login
  3) 在 Windows 机器上执行：
       npm ci && npm run tauri:build
EOF
  fi
fi

hr "完成 — 产物目录 release/"
ls -lh release/ 2>/dev/null || echo "(release/ 为空)"
