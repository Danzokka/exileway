## Why
O overlay mede o item no personagem ativo. Um item ruim para ele pode servir a outro, e uma dúvida sobre o item hoje exige sair do jogo e copiar de novo. Issues #3, #4, #15.

## What Changes
- O cartão mede também nos personagens que a pessoa escolher.
- Um botão leva o item ao assistente.
- O overlay é conferido com dois monitores, escala diferente e outro overlay aberto.

## Capabilities

### New Capabilities
- `overlay-actions`: o que dá para fazer a partir do cartão do overlay

### Modified Capabilities


## Impact
- `app/src-tauri/src/overlay.rs`, `app/src-tauri/src/capture.rs`, `ui/overlay.js`, assistente.
