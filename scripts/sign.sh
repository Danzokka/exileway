#!/usr/bin/env bash
# Assina o instalador e escreve o latest.json que o app consulta.
# Usa TAURI_SIGNING_PRIVATE_KEY e TAURI_SIGNING_PRIVATE_KEY_PASSWORD.
set -euo pipefail
cd "$(dirname "$0")/.."
SETUP=target/windows/poe2-lab-setup.exe
VERSION=$(sed -n 's/^version = "\(.*\)"/\1/p' Cargo.toml | head -1)
[ -x scripts/signer/node_modules/.bin/tauri ] || npm ci --prefix scripts/signer --ignore-scripts --no-audit --no-fund >/dev/null
scripts/signer/node_modules/.bin/tauri signer sign "$SETUP" >/dev/null
awk -v v="## $VERSION" '$0 == v {on = 1; next} /^## / {on = 0} on' CHANGELOG.md > target/windows/notes.md
[ -s target/windows/notes.md ] || { echo "CHANGELOG.md não tem a seção $VERSION"; exit 1; }
jq -n --arg v "$VERSION" --rawfile notes target/windows/notes.md --rawfile sig "$SETUP.sig" --arg date "$(date -u +%FT%TZ)" '{
  version: $v, notes: $notes, pub_date: $date,
  platforms: { "windows-x86_64": { signature: $sig, url: "https://github.com/Danzokka/poe2-lab/releases/download/v\($v)/poe2-lab-setup.exe" } }
}' > target/windows/latest.json
