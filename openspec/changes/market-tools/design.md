## Context
Os preços vêm da API documentada do poe.ninja, com cache de uma hora.

## Goals / Non-Goals
**Goals:** responder rápido quanto vale; não enganar com preço sem negociação.
**Non-Goals:** preço de equipamento; consultar a API da GGG.

## Decisions
- **Continuar no poe.ninja.** O resumo por hora citado na issue exigiria mapear nomes internos e baixar arquivos grandes; só vale se faltar dado.
- **Histórico em arquivo local**, com um valor por dia e por liga.

## Risks / Trade-offs
- A fonte pode mudar ou sair do ar → manter os últimos preços e dizer a idade.

## Open Questions
- Volume mínimo para confiar no preço: decidir olhando a distribuição de uma liga.
