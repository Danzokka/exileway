## Why
Depois de usar uma moeda, é difícil ver o que mudou e quanto já foi gasto. Issue #23.

## What Changes
- Comparar o item antes e depois, com o efeito no personagem.
- Guardar a sequência e o custo.

## Capabilities

### New Capabilities
- `craft-history`: o que cada passo mudou e custou

### Modified Capabilities


## Impact
- `crates/exileway-core/src/craft.rs`, `ui/overlay.js`, tela de histórico.
- Depende de: `craft-or-buy`.
