## Why
Contar pilha por pilha é lento, e o jogo só copia um item por vez. Uma imagem da aba traz todas as pilhas de uma vez, sem nenhuma ação no jogo. Issue #8.

## What Changes
- Um atalho próprio tira uma imagem da janela do jogo com a aba aberta.
- O app reconhece itens e quantidades e mostra tudo para conferir antes de atualizar o stash.
- A pessoa também pode colar ou escolher uma imagem.

## Capabilities

### New Capabilities
- `stash-capture`: ler uma aba do stash por imagem

### Modified Capabilities


## Impact
- `app/src-tauri/src` (captura da janela e atalho), `crates/exileway-core`, `crates/exileway-assistant` (se o agente ler imagens), `ui/pages/stash.js`, README e texto de privacidade, que hoje dizem que o app não lê a tela.
