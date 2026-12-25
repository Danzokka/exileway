## Context
Trilha e Árvore já mostram diferenças para o guia.

## Goals / Non-Goals
**Goals:** não ficar preso no meio.
**Non-Goals:** mudar a árvore no jogo.

## Decisions
- **Etapas de alguns pontos por vez**, para limitar as medições.
- **O motor ordena, a tela mede.** O motor devolve a árvore inteira de cada etapa, e a tela pede uma medição por vez: parar vale na etapa seguinte, e o motor fica livre entre elas.
- **Cada etapa mexe num só tipo de ponto** (comuns, conjunto de armas ou ascendência), porque um não paga o outro.
- **As medições usam as gemas e o equipamento de hoje.** O que falta do build aparece antes das etapas.

## Risks / Trade-offs
- A ordem ótima é cara de achar → boa ordem, sem prometer a melhor.

## Open Questions
- Fórmula do custo em ouro por nível. Os dados do Path of Building não a trazem. O poe2db publica uma tabela por nível (https://poe2db.tw/us/Gold), com ascendência a 5 vezes o preço e atributo à metade, mas sem versão do jogo nem data. Falta conferir com valores lidos no jogo, em pelo menos três níveis e nos três tipos de ponto. Até lá, a tela mostra só o número de pontos.
