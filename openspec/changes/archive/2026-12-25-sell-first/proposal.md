## Why
O stash mostra quanto vale cada pilha, mas não o que vale a pena vender agora. Issue #36.

## What Changes
- Lista ordenada por valor, procura e queda de preço, sem o que a pessoa quer guardar.

## Capabilities

### New Capabilities


### Modified Capabilities
- `stash-value`: ordem do que vender

## Impact
- `ui/sell-first.js`, `ui/pages/stash.js`; `library.rs` e `collect/mod.rs`, para a tela saber as runas do build seguido.
- Depende de: `item-tags`, `market-tools`.
