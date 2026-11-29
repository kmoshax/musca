#!/usr/bin/env bash
set -euo pipefail
COMMIT=d7bbc173878917316fb368cf4b5b59fb351bfdd7
DEST="$(dirname "$0")/../vendor/miniwob"
if [ -d "$DEST/.git" ]; then
  git -C "$DEST" fetch --depth 1 origin "$COMMIT"
else
  git clone --filter=blob:none https://github.com/Farama-Foundation/miniwob-plusplus.git "$DEST"
fi
git -C "$DEST" checkout --quiet "$COMMIT"
echo "MiniWoB++ at $COMMIT in $DEST"
