## Context
A interface é HTML e JS puros, sem etapa de build, com componentes próprios de select, menu, painel lateral e gráficos.

## Goals / Non-Goals
**Goals:** todas as telas boas em 1920, 1440, 900 e 390 px; regra que não depende de memória.
**Non-Goals:** trocar de framework; redesenhar o que já foi aprovado.

## Decisions
- **Ficar sem React.** Migrar refaria todas as telas sem mudar nada para quem usa. Rever só se a manutenção travar.
- **Preencher com dado que falta, não com enfeite.** Exemplos: histórico de testes no E se, detalhes do mod na Fila.
- **Teste por captura e por medida.** Um roteiro no navegador mede a sobra de cada tela em cada largura.

## Risks / Trade-offs
- Conteúdo a mais pode pesar a tela → cada painel novo precisa responder a uma pergunta de quem joga.
