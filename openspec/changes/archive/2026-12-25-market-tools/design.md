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

## Volume mínimo
Medido em 25/12/2026 na liga Conquerors of Wraeclast, nos 663 dos 677 itens com os 7 dias completos, com a mesma resposta do poe.ninja que o app usa. O salto é a distância entre o preço de um dia e a média dos dias vizinhos, para não contar tendência.

| Volume do dia, em divine | Salto mediano | Itens com salto acima de 10% |
|---|---|---|
| até 0,5 | 12% a 19% | 61% a 78% |
| 0,5 a 2,1 | 10% a 12% | 56% |
| 2,1 a 160 | 8% a 9% | 32% a 44% |
| 160 a 3.850 | 6% a 7% | 22% a 37% |
| acima de 3.850 | 3% a 5% | 0% a 10% |

O corte é **2 divine por dia**, onde o salto para de cair rápido. Ficam abaixo dele 250 itens, que somam menos de 0,01% do volume da liga. É uma liga só, num dia só: vale medir de novo em outra liga.
