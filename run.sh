#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WIDGET_BIN="$ROOT_DIR/crates/vaultpulse-desktop/target/debug/vaultpulse-desktop"
STUDIO_BIN="$ROOT_DIR/src-tauri/target/debug/vaultpulse"

# Hardware 120Hz DMA-BUF GPU acceleration on AMD/Intel Mesa render nodes (with automatic pure-NVIDIA fallback inside binary)
if [[ "${VAULTPULSE_SOFTWARE_RENDER:-0}" == "1" ]]; then
  export WEBKIT_DISABLE_DMABUF_RENDERER=1
else
  unset WEBKIT_DISABLE_DMABUF_RENDERER || true
fi

case "${1:-all}" in
  widget)
    echo "Launching Native GTK4 Wayland Desktop Wallpaper Widget (Layer::Bottom, 0% HTML)..."
    exec "$WIDGET_BIN"
    ;;
  studio)
    echo "Launching VaultPulse Locker & Item Shop Companion (Hardware GPU Mode)..."
    exec "$STUDIO_BIN"
    ;;
  safe)
    export VAULTPULSE_SOFTWARE_RENDER=1
    export WEBKIT_DISABLE_DMABUF_RENDERER=1
    exec "$STUDIO_BIN"
    ;;
  dev)
    cd "$ROOT_DIR"
    exec npm run tauri:dev
    ;;
  *)
    echo "Starting VaultPulse (Native Wallpaper Widget + Fortnite Locker & Shop Studio)..."
    exec "$STUDIO_BIN"
    ;;
esac
