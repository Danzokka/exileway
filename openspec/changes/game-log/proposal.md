## Why
O app mostrou nível 85 com o personagem já no 90, porque só conhece o save do Path of Building. O log do jogo registra cada nível, morte e área, e é a base da sessão, dos avisos e do histórico. Issue #10.

## What Changes
- Com permissão, o app lê o `Client.txt` e guarda só os eventos que usa.
- Quando o jogo diz um nível maior que o do save, o app avisa e mostra como atualizar.

## Capabilities

### New Capabilities
- `game-log`: eventos do log do jogo, com permissão

### Modified Capabilities
- `character-source`: aviso de save atrasado em relação ao jogo

## Impact
- Módulo novo em `crates/exileway-core`, `crates/exileway-core/src/settings.rs`, telas Personagem e Configurações, README.
