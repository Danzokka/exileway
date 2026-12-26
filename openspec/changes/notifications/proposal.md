## Why
O app só avisa com a janela na frente. Com o jogo em tela cheia, a pessoa perde pedido de compra, preço que chegou ao alvo e versão nova. Issues #13, #29.

## What Changes
- Notificação do Windows com som.
- A ilha junta avisos seguidos e guarda o que ainda não foi visto.

## Capabilities

### New Capabilities
- `notifications`: avisos fora e dentro da janela

### Modified Capabilities


## Impact
- `app/src-tauri`, `ui/ui.js`, Configurações.
- Depende de: `game-log`, `market-tools`.
