## Why
"Acompanhar o que eu copiar" lê a área de transferência a cada 0,8 s. A política da GGG permite uma leitura por tecla apertada, e descumprir pode custar a conta de quem usa. Issue #1.

## What Changes
- Sai a leitura por temporizador.
- Entra um atalho global: com o mouse sobre um item no jogo, a pessoa aperta o atalho; o app copia o item uma vez, lê uma vez e mostra o resultado sobre o jogo.
- O atalho pode ser trocado ou desligado nas configurações.

## Capabilities

### New Capabilities
- `item-capture`: copiar e ler um item, só quando a pessoa pede.

### Modified Capabilities

## Impact
- `app/src-tauri` (plugin de atalho global, comando `copied_item`), `crates/exileway-core/src/settings.rs`, `ui/tools.js`, `ui/overlay.js`, README.
- Base do atalho do overlay (#3 e #4).
