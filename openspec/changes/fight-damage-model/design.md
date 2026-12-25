## Context
A tela Dano real já mede alvo, distância, condições e mana, mas com cada condição ligada ou desligada o tempo todo.

## Goals / Non-Goals
**Goals:** aproximar o número do que acontece na luta; explicar a diferença para o Path of Building.
**Non-Goals:** escrever outro motor de dano; ler o dano na tela ou na memória do jogo.

## Decisions
- **O motor do Path of Building calcula cada estado; o app calcula o tempo.** Só os estados que aparecem na luta são medidos, e cada um uma vez.
- **Sem sorteio.** Usar valores médios; o mesmo personagem dá sempre o mesmo resultado.
- **Duração e recarga vêm dos dados do motor**; o que ele não tiver a pessoa informa.

## Risks / Trade-offs
- Muitas combinações de estados deixam a tela lenta → limitar às condições usadas e guardar o que já foi medido.
- Um gráfico bonito passa certeza falsa → suposições sempre ao lado do resultado.

## Open Questions
- Quais efeitos o motor expõe com duração e recarga.
- Vida de cada tipo de alvo por nível de área, com fonte.
