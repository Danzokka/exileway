## Context
O CI só confere `ui/*.js`; `ui/pages` e `ui/assistant` ficam de fora. O README ainda fala em Painéis e Compras, telas que não existem mais.

## Goals / Non-Goals
**Goals:** nenhuma pergunta perdida; documentação igual ao app.
**Non-Goals:** funções novas; mudar o visual do assistente.

## Decisions
- **A fila parada não é enviada sozinha.** Depois de um erro, enviar em sequência gastaria a conta da pessoa sem ela pedir.
- **Exclusão guarda conversa e fila juntas** até o Desfazer sumir.

## Risks / Trade-offs
- Escapar duas vezes estraga acentos e sinais → escapar só na hora de montar a tela e testar com `<`, `&` e aspas.
