## Why
As notas de patch são longas, e a pessoa só precisa saber o que mexe no personagem, nos guias e nos planos dela. Issue #37.

## What Changes
- A pessoa cola as notas, e o app mostra o que cita algo dela e se o motor está atrás do patch. O aviso automático de patch novo espera uma fonte que permita a leitura (ver `design.md`).
- A pedido, o assistente separa o que afeta a pessoa e propõe mudanças para aprovar.

## Capabilities

### New Capabilities
- `patch-notes`: o que um patch muda para a pessoa

### Modified Capabilities


## Impact
- `crates/exileway-core`, `crates/exileway-assistant`, tela Notas de patch e cartões do assistente.
- Depende de: `build-library`, `notifications`.
