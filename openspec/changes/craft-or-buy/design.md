## Context
O motor só diz se um mod pode aparecer, não com que frequência.

## Goals / Non-Goals
**Goals:** decidir antes de gastar.
**Non-Goals:** aplicar moeda pelo app; estimar chance sem fonte.

## Decisions
- **Sem peso de mod, sem porcentagem.** Se surgir uma fonte autorizada, ela entra com nome e data.
- **O mesmo item é reconhecido pela base, nível e mods que ficaram**, com confirmação em caso de dúvida.

- **Três rotas no máximo.** A sugerida, a mais barata (moeda comum, sem omen) e a de menos risco (omen, essência e moeda melhor a qualquer preço, ou só a runa quando o item está cheio). Rota igual a outra não aparece, e sem todos os preços o app não diz qual é a mais barata.
- **Uma tentativa é passar pela rota uma vez**, com todos os usos de cada moeda. A runa entra uma vez só. O item base de uma nova tentativa não tem preço conhecido, e o cartão avisa.
- **Um raro com nome próprio, base e nível iguais é o mesmo item.** Num item normal ou mágico que mudou, a pessoa confirma.
- **O item sai da rota** quando é corrompido, perde um mod bom, não aceita a próxima moeda ou enche sem nenhum mod que ajude.
- **Os números entram por botões no cartão**, que não recebe o teclado para não tirar o foco do jogo.
- **Uma rota fixada por vez**, em `pinned-route.json`. Fixar outra ou soltar tem Desfazer.

## Risks / Trade-offs
- Dois itens parecidos confundem a rota → mostrar qual item está fixado.

## Open Questions
- Existe fonte autorizada de pesos de mods do PoE2? **Não encontrada** numa busca curta em 25/12/2026. Os resultados foram guias e sites da comunidade, como [Craft of Exile](https://craftofexile.com/weightings?game=poe2) e [Conquest Capped](https://conquestcapped.com/guides/path-of-exile-2/mod-weights/), que dizem que a GGG não publica esses números. Os dados do Path of Building conferidos trazem 1 ou 0: o mod pode ou não aparecer. O app segue sem peso e sem porcentagem.
