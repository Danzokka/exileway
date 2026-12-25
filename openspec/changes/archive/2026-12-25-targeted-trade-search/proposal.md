## Why
A busca com pesos pode trazer um item de soma alta sem o mod que a build exige, e a fila não diz o que comprar com o dinheiro que a pessoa tem. Issues #5, #39.

## What Changes
- Jewels entram nos espaços medidos.
- Mods podem ser obrigatórios, e a busca respeita os atributos do personagem.
- Um conjunto de peças pode ser medido junto.
- A fila aceita orçamento e ordena por ganho por divine.

## Capabilities

### New Capabilities


### Modified Capabilities
- `upgrade-search`: jewels, mods obrigatórios, conjuntos e orçamento

## Impact
- `crates/exileway-trade`, `crates/exileway-core/src/tools`, `ui/pages/upgrades.js`, `ui/pages/compare.js`.
