## Context
A área vem do log. O nome dela sai dos dados do Path of Building, pelo mesmo identificador.

## Goals / Non-Goals
**Goals:** não perder recompensa.
**Non-Goals:** mapa do layout; ler a tela do jogo.

## Decisions
- **Só aparece com o atalho**, para não cobrir o jogo.
- **Atalho próprio, desligado até a pessoa ligar**, para não tomar uma tecla que ela já usa.
- **Dados próprios, com fonte**, em `ui/areas.json`, conferidos por patch. Cada item aponta para identificadores do log; o teste recusa área que não existe nos dados do Path of Building e item sem fonte lida.
- **Uma fonte só aparece como tal**, e onde as fontes discordam o cartão diz em quê.
- **Feita é por build do app**, não pelo nome no jogo: sem o log também dá para marcar.
- **Um arquivo para o que é da pessoa**, `area-guide.json`: o que cada personagem já pegou e as notas.
- **A área guardada não vale com a leitura desligada**, porque seria antiga.

## Risks / Trade-offs
- Dado errado atrapalha → versão à vista e correção rápida.
- A tabela de recompensas do Path of Building ainda é a da campanha anterior ao 1.0, com os interlúdios → não foi usada como fonte.
- O cartão marca para o build em uso no app, que pode não ser o personagem no jogo → o rodapé diz para quem vale.

## Open Questions
- A Sulphite Potion (+10% de resistência a raio), da Blind Beast em Isle of Kin: nenhuma fonte do 1.0 confirma, então ficou de fora.
- Boons da Expedition no endgame: as fontes não dizem em que área saem, então ficaram de fora.
