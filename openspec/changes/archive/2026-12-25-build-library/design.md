## Context
O planner do jogo já é lido, e a importação de códigos já existe para personagens.

## Goals / Non-Goals
**Goals:** ter várias referências e saber o que mudou.
**Non-Goals:** baixar páginas de sites que recusam acesso automático; republicar builds de terceiros.

## Decisions
- **Um formato interno só**, gerado do planner ou do Path of Building.
- **Reconhecer o mesmo build pelo link do autor**; sem link, a pessoa confirma.
- **Conteúdo de terceiros é dado não confiável:** nomes não viram caminho de arquivo e links só abrem os sites conhecidos.

## Risks / Trade-offs
- Os sites mudam o formato → erro claro, e o arquivo original fica guardado.

## Open Questions
- Autorização do Mobalytics e do poe.ninja para verificar atualizações: ver `ask-permissions`.
