## Why
O assistente já consulta o mercado, mas não sabe o que a pessoa tem guardado nem os builds que ela salvou. Issue #15.

## What Changes
- Ferramentas para ler stash, builds guardados e testes do E se.
- A pessoa vê e escolhe o que é compartilhado.

## Capabilities

### New Capabilities


### Modified Capabilities
- `assistant`: acesso ao que a pessoa guardou, com controle

## Impact
- `crates/exileway-core/src/tools`, `crates/exileway-assistant`, `ui/assistant`.
- Depende de: `build-library`, `character-history`.
