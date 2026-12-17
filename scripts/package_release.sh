#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
VERSION="${1:-1.0.0}"
DIST_DIR="$ROOT_DIR/dist"

rm -rf "$DIST_DIR"
mkdir -p "$DIST_DIR"

ZIP_NAME="m5burner-batch-downloader-chrome-v${VERSION}.zip"
(
  cd "$ROOT_DIR/extension"
  zip -r "$DIST_DIR/$ZIP_NAME" . -x "*.DS_Store"
)

cp "$ROOT_DIR/userscript/m5burner-batch-downloader.user.js" "$DIST_DIR/"
cp "$ROOT_DIR/cli/download_firmwares.py" "$DIST_DIR/"

(
  cd "$DIST_DIR"
  shasum -a 256 "$ZIP_NAME" "m5burner-batch-downloader.user.js" "download_firmwares.py" > SHA256SUMS.txt
)

echo "Release artifacts generated in $DIST_DIR:"
ls -lh "$DIST_DIR"
