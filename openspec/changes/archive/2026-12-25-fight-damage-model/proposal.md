## Why
O Path of Building mede um instante. Quem joga quer saber o dano ao longo da luta, com o que sobe, cai e acaba, e hoje o app só cobre parte disso. Issue #44.

## What Changes
- A luta passa a ser simulada no tempo: condições com duração, cargas, mana, frasco e recarga.
- Cada efeito que o Path of Building conta sempre, ou nunca, aparece como suposição que a pessoa pode mudar.
- A pessoa pode informar o tempo que levou para matar um alvo e comparar com a conta.

## Capabilities

### New Capabilities


### Modified Capabilities
- `fight-damage`: dano ao longo do tempo, suposições visíveis e comparação com o jogo

## Impact
- `engine/calc.lua`, `crates/exileway-core/src/timeline.rs`, `crates/exileway-core/src/tools/fight.rs`, `ui/pages/fight.js`, `ui/pages/fight-sim.js`.
