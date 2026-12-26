## Context
O assistente recebe só texto.

## Goals / Non-Goals
**Goals:** perguntar sem soltar o jogo.
**Non-Goals:** escuta contínua; comandos de voz no jogo.

## Decisions
- **Reconhecimento local, se o protótipo passar**, com lista de nomes do jogo como dica.
- **Resposta em texto no overlay**; fala é opcional.

## Risks / Trade-offs
- Uso de CPU e GPU com o jogo aberto → modelo pequeno e medição antes de decidir.

## Open Questions
- Local ou nuvem: acerto, espera, tamanho e custo.
