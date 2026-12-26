## Why
O jogo mostra o que matou, mas não quanto cada defesa segurou nem o que teria evitado a morte. Issue #22.

## What Changes
- Ler o Death Recap por imagem ou digitar o golpe.
- Calcular o que cada defesa reduziu e o que evitaria a morte.

## Capabilities

### New Capabilities
- `death-analysis`: entender um golpe

### Modified Capabilities


## Impact
- `engine/calc.lua`, captura de imagem, tela nova.
- Depende de: `stash-from-screenshot`.
