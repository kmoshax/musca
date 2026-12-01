#!/usr/bin/env bash
set -euo pipefail
MEM="${MUSCA_MEM:-8G}"
exec systemd-run --user --scope --quiet --collect -p MemoryMax="$MEM" -p MemorySwapMax=2G -- "$@"
