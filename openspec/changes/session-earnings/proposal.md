## Why
O jogo não registra drops, mas a diferença do stash entre o começo e o fim da sessão mostra quanto a pessoa ganhou. Issues #12, #40.

## What Changes
- Comparar o stash no começo e no fim da sessão.
- Livro-caixa com farm, venda, compra e craft.

## Capabilities

### New Capabilities
- `ledger`: entradas e saídas em divine

### Modified Capabilities


## Impact
- `ui/pages/stash.js`, tela Sessão, `crates/exileway-core`.
- Depende de: `session-summary`, `stash-from-screenshot`.
