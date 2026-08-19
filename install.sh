#!/usr/bin/env bash
set -euo pipefail

TARGET="universal"
FORCE=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --target) TARGET="${2:?missing target}"; shift 2 ;;
    --force) FORCE="--force"; shift ;;
    *) echo "Usage: curl -fsSL https://raw.githubusercontent.com/AaronNick/zsxq-magazine/main/install.sh | bash -s -- [--target universal|codex|claude|both] [--force]" >&2; exit 2 ;;
  esac
done

ROOT="$(mktemp -d 2>/dev/null || mktemp -d -t zsxq-magazine)"
trap 'rm -rf "$ROOT"' EXIT
ARCHIVE="$ROOT/zsxq-magazine.tar.gz"
curl -fsSL "https://github.com/AaronNick/zsxq-magazine/archive/refs/heads/main.tar.gz" -o "$ARCHIVE"
tar -xzf "$ARCHIVE" -C "$ROOT"
SKILL_DIR="$ROOT/zsxq-magazine-main"
node "$SKILL_DIR/scripts/install.mjs" --target "$TARGET" $FORCE
