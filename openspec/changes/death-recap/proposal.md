## Why
O jogo mostra o que matou, mas não quanto cada defesa segurou nem o que teria evitado a morte. Issue #22.
Digitar o golpe a cada morte é trabalho demais: o app tem de trazer sozinho o que já sabe, e a pessoa só confere.

## What Changes
- Cada morte do log vira uma entrada, sem nenhuma ação da pessoa, com a área, os níveis e o tempo nela.
- Depois de uma morte, o app mede sozinho o ponto mais fraco do personagem e o que mais o levanta, guarda com a morte e avisa uma vez.
- Digitar o Death Recap vira o segundo passo, recolhido: calcula o que cada defesa reduziu e o que evitaria a morte.
- Ler o Death Recap por imagem fica planejado, sem código, até haver uma imagem real.

## Capabilities

### New Capabilities
- `death-analysis`: as mortes da pessoa e o golpe que ela recebeu

### Modified Capabilities


## Impact
- `engine/calc.lua`, `game_log.rs`, `deaths.rs` e `deaths.json` novos, aviso novo, tela Entender a morte.
- Depende de: `game-log`, `session-summary`, `notifications`; a imagem depende de `stash-from-screenshot`.
