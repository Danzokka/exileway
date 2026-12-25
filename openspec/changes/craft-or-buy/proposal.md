## Why
O Alt+C já mostra os próximos passos e os preços. Falta dizer se vale mais comprar pronto e acompanhar a rota escolhida. Issues #38, #42.

## What Changes
- O cartão compara o custo da rota com o preço do item pronto.
- A pessoa fixa a rota e o app diz em que passo o item está.
- Até duas rotas alternativas, por custo ou por risco.

## Capabilities

### New Capabilities


### Modified Capabilities
- `craft-suggestion`: comparação com comprar e rota fixada

## Impact
- `crates/exileway-core/src/craft.rs`, `ui/overlay.js`.
