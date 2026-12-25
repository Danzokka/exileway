## Why
O app guarda cópias antigas do build, mas não mostra o que mudou nem se a mudança ajudou. Issue #14.

## What Changes
- Cada save vira uma versão, com nível, DPS e defesas.
- A pessoa compara duas datas e volta a ver uma versão antiga.

## Capabilities

### New Capabilities
- `character-history`: versões do personagem ao longo do tempo

### Modified Capabilities


## Impact
- `crates/exileway-core/src/root.rs`, `crates/exileway-core/src/collect`, tela nova.
