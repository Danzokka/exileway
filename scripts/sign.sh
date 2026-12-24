#!/usr/bin/env bash
# Signs the installer and writes the latest.json that the app checks.
# Uses TAURI_SIGNING_PRIVATE_KEY and TAURI_SIGNING_PRIVATE_KEY_PASSWORD.
set -euo pipefail
cd "$(dirname "$0")/.."
SETUP=target/windows/exileway-setup.exe
VERSION=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)
REPOSITORY=$(sed -n 's/^repository = "\(.*\)"/\1/p' Cargo.toml)
[ -x scripts/signer/node_modules/.bin/tauri ] || npm ci --prefix scripts/signer --ignore-scripts --no-audit --no-fund >/dev/null
scripts/signer/node_modules/.bin/tauri signer sign "$SETUP" >/dev/null
awk -v v="## $VERSION" '$0 == v {on = 1; next} /^## / {on = 0} on' CHANGELOG.md > target/windows/notes.md
[ -s target/windows/notes.md ] || { echo "CHANGELOG.md has no section $VERSION"; exit 1; }
jq -n --arg v "$VERSION" --arg repository "$REPOSITORY" --rawfile notes target/windows/notes.md --rawfile sig "$SETUP.sig" --arg date "$(date -u +%FT%TZ)" '{
  version: $v, notes: $notes, pub_date: $date,
  platforms: { "windows-x86_64": { signature: $sig, url: "\($repository)/releases/download/v\($v)/exileway-setup.exe" } }
}' > target/windows/latest.json
