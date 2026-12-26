## Context
A sugestão atual são seis pontos escritos no código.

## Goals / Non-Goals
**Goals:** começar bem sem procurar guia, e saber de onde veio cada conselho.
**Non-Goals:** prometer lucro por hora; copiar a árvore completa de um autor; mostrar vídeo dentro do app.

## Decisions
- **Recomendações próprias do app**, em `ui/recommendations.json`, revisado a cada patch. O texto é nosso; das fontes saem só os fatos e o que elas têm em comum.
- **Guia de outro autor só com autorização.** O app liga para a página dele.
- **Um arquivo para as duas partes.** Fontes têm um id, e tanto os trechos do atlas quanto as listas por objetivo apontam para ele.
- **Fonte lida ou só título.** `checked: read` é página aberta e lida. `checked: title` é vídeo do qual só título e canal foram conferidos: aparece como referência e nunca sustenta um trecho. O teste recusa.
- **Consenso à vista.** Trecho com uma fonte só diz “Só uma fonte”. Fonte de patch anterior ao 1.0 leva a marca “patch antigo”.
- **Pontos na ordem, um a um.** A rota guarda também os pontos de passagem, para o teste e a tela perceberem quando um patch corta o caminho.
- **Fora da lista:** sites que vendem moeda ou boost, e sites que recusam leitura automática (Mobalytics, Reddit, poe2wiki), que não foram lidos.

## Risks / Trade-offs
- Recomendação velha atrapalha → versão à vista e revisão a cada patch.
- `ui/atlas.json` é da 1.0.0: a 1.0.0c mudou o texto de Desert Adept e a 1.0.1 corrigiu ligações da árvore → nenhuma rota usa Desert Adept, e as ligações precisam ser conferidas no jogo.
- Na árvore geral, ponto gasto não volta → a tela avisa antes de aplicar.

## Open Questions
- Quem revisa as recomendações a cada liga.
