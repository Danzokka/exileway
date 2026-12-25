## Context
O stash guarda um valor por dia, sem abas nem itens de cada contagem.

## Goals / Non-Goals
**Goals:** saber quanto rende jogar.
**Non-Goals:** registrar drops um a um.

## Decisions
- **Guardar a contagem inteira de cada aba**, não só o total.
- **Meta semanal fica de fora**, como decidido.

## Risks / Trade-offs
- Contagem incompleta vira ganho falso → comparar só abas contadas nas duas pontas.
