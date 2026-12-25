## Why
Os melhores crafts estão em vídeos longos. Seguir um deles com o jogo aberto exige pausar e voltar o tempo todo. Issue #32.

## What Changes
- A pessoa cola um link ou escolhe um arquivo de vídeo, e o assistente monta um guia.
- O guia é conferido com o banco do Path of Building e aprovado antes de ser salvo.
- O overlay mostra um passo por vez.

## Capabilities

### New Capabilities
- `craft-guides`: guias montados a partir de vídeo

### Modified Capabilities


## Impact
- `crates/exileway-assistant`, `ui/overlay.js`, tela de guias, programa de download de vídeo.
- Depende de: `craft-or-buy`.
