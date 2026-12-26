## Context
O log cresce sem parar e pode ter muitos megabytes. Conferido em 24/12/2026: a linha de nível traz nome, ascendência e nível.

## Goals / Non-Goals
**Goals:** o app nunca parecer atual quando não está; uma base só para as outras funções.
**Non-Goals:** ler memória ou tráfego do jogo; ler o log inteiro a cada abertura.

## Decisions
- **Ler só o que foi acrescentado**, guardando a posição, e recomeçar quando o arquivo encolher.
- **Ligar personagem do log ao build** pela primeira vez com confirmação quando há mais de um candidato. Com um só da mesma classe, o app liga sozinho uma vez por build, avisa e oferece Desfazer, porque pode ser um amigo do grupo: o log traz o nome do personagem, e o save traz o nome do build.
- **Reconhecer mensagens pelos textos de cada idioma do jogo**, começando por inglês e português.
- **Nível primeiro.** É a menor parte e resolve a queixa principal; mortes, áreas e trocas vêm depois.

## Risks / Trade-offs
- Um patch muda as frases → testes com linhas de exemplo e aviso quando nada for reconhecido.

## Open Questions
- Frases em português e nos outros idiomas: conseguir exemplos reais sem conversas.
