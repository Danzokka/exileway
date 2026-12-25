## Context
O instalador é NSIS padrão. A tela de boas-vindas pede um link ou um build salvo.

## Goals / Non-Goals
**Goals:** cinco minutos até o primeiro resultado.
**Non-Goals:** loja da Microsoft agora.

## Decisions
- **Manter o NSIS por baixo**, com janela própria por cima, para não mexer na atualização.
- **Modelos de issue e guia de contribuição** só se houver um canal público, porque o código ficará privado.

## Risks / Trade-offs
- Janela própria quebra a instalação silenciosa → testar `/S` e `/R` a cada versão.

## Open Questions
- Custo e requisitos de um certificado de assinatura.
- Canal público para bugs e ideias.
