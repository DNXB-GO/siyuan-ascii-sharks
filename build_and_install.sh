#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
ENGINE_JS="$ROOT_DIR/src/ascii_sharks_engine.js"
OUT_INDEX="$ROOT_DIR/index.js"
OUT_ZIP="$ROOT_DIR/package.zip"
TARGET_DIR="/Users/chengdashun/Workspace/siyuan/data/plugins/siyuan-ascii-sharks"

cat "$ENGINE_JS" > "$OUT_INDEX"
for module in settings-core.js sync-protocol.js sync-runtime.js settings-view.js plugin.js; do
  printf '\n' >> "$OUT_INDEX"
  cat "$ROOT_DIR/src/$module" >> "$OUT_INDEX"
done
node --check "$OUT_INDEX"

# Build SiYuan Bazaar release archive (package.zip with files at zip root)
rm -f "$OUT_ZIP"
(cd "$ROOT_DIR" && zip -q -r "$OUT_ZIP" plugin.json index.js README.md icon.png preview-multiscreen.webp LICENSE docs)

echo "[siyuan-ascii-sharks] Built $OUT_ZIP ($(du -h "$OUT_ZIP" | awk '{print $1}'))"

if [[ "${1:-}" != "--zip-only" ]]; then
  # Always copy real files (never symlinks)
  rm -rf "$TARGET_DIR"
  mkdir -p "$TARGET_DIR"
  cp "$ROOT_DIR/plugin.json" "$TARGET_DIR/plugin.json"
  cp "$ROOT_DIR/index.js" "$TARGET_DIR/index.js"
  cp "$ROOT_DIR/README.md" "$TARGET_DIR/README.md"
  cp "$ROOT_DIR/icon.png" "$TARGET_DIR/icon.png"
  cp "$ROOT_DIR/preview-multiscreen.webp" "$TARGET_DIR/preview-multiscreen.webp"
  cp "$ROOT_DIR/LICENSE" "$TARGET_DIR/LICENSE"
  cp -R "$ROOT_DIR/docs" "$TARGET_DIR/docs"
  echo "[siyuan-ascii-sharks] Copied real files to $TARGET_DIR"
fi
