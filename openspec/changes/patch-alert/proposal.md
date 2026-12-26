## Why
As notas de patch são longas, e a pessoa só precisa saber o que mexe no personagem, nos guias e nos planos dela. Issue #37.

## What Changes
- O app busca as notas oficiais uma vez por dia, mostra em cada patch o que cita algo da pessoa e se o motor está atrás dele, e avisa quando sai um patch novo. A busca desliga em Configurações, e colar uma nota continua possível (fonte e risco em `design.md`).
- A pedido, o assistente separa o que afeta a pessoa e propõe mudanças para aprovar.

## Capabilities

### New Capabilities
- `patch-notes`: o que um patch muda para a pessoa

### Modified Capabilities


## Impact
- `crates/exileway-core`, `crates/exileway-assistant`, tela Notas de patch e cartões do assistente.
- Depende de: `build-library`, `notifications`.
