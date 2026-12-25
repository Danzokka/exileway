## Why
O app segue um guia por vez, a partir da pasta do jogo. Quem compara builds, ou segue uma que muda, precisa guardar várias e saber o que mudou. Issues #6, #7.

## What Changes
- Builds de referência ficam separados dos personagens.
- Entram por arquivo do planner, código do Path of Building ou link.
- Importar uma versão nova mostra o que mudou desde a anterior.

## Capabilities

### New Capabilities
- `build-library`: guardar builds de referência e comparar versões

### Modified Capabilities


## Impact
- `crates/exileway-core/src/planner.rs`, `crates/exileway-core/src/share.rs`, telas Trilha, Árvore e Configurações.
