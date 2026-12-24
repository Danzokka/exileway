## Why
"poe2-lab" é nome de repositório e carrega a sigla do jogo. O app vai para a comunidade como ExileWay, e trocar agora, com pouca gente usando, custa menos. Issue #26.

## What Changes
- Janela, instalador, pasta, atalho, desinstalador e README passam a dizer ExileWay.
- **BREAKING:** o CLI passa de `poe2lab` para `exway`. Quem usa o MCP precisa trocar o caminho.
- **BREAKING:** a pasta do app é indicada só por `EXILEWAY_ROOT`.
- A atualização leva os dados de quem já instalou.

## Capabilities

### New Capabilities
- `app-identity`: nome do app e passagem de quem usava o poe2-lab.

### Modified Capabilities

## Impact
- `app/windows/installer.nsi`, `scripts/package.sh`, `scripts/sign.sh`, `tauri.conf.json`, `crates/`, `ui/`, README.
