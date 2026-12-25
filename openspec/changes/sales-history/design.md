## Context
A API da GGG não tem histórico de vendas do jogador, e um anúncio que some pode ter sido retirado.

## Goals / Non-Goals
**Goals:** registro confiável.
**Non-Goals:** avisar venda com o jogo fechado sem fonte autorizada; procurar anúncio pelo ID do item.

## Decisions
- **A mesma captura do stash**, com outro tipo de tela.
- **Identificar venda** por item, preço e hora mostrada.

## Risks / Trade-offs
- O histórico do jogo pode mostrar só tempo aproximado → comparar também a ordem das linhas.

## Open Questions
- O log muda quando um item é vendido na loja? Testar com uma venda real.
