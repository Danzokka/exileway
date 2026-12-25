## Context
`notes.json` tem ações presas ao nome da skill. Coleta, mods e suportes já são medidos para qualquer personagem.

## Goals / Non-Goals
**Goals:** o app servir para a comunidade, e não para um personagem.
**Non-Goals:** escrever guia de cada classe; recomendar meta.

## Decisions
- **Nota é dado com condição**, com campos `when`, `source` e `patch`.
- **Um build por classe na suíte**, gerado do zero no Path of Building.
- **Minions, dano por tempo e skills sem ataque** entram nos testes, porque o DPS vem de outros campos do motor.

## Risks / Trade-offs
- O DPS principal pode vir zerado em certas skills → escolher a medida certa por tipo de skill e dizer qual foi usada.

## Open Questions
- Quais medidas usar para minions e para dano por tempo.
