## Why
O app mudou muito desde a 0.2.1, e há defeitos conhecidos e textos velhos que não podem ir para quem instala. Pedido sem issue.

## What Changes
- Pergunta na fila deixa de ficar parada depois de um erro ou de Parar.
- Desfazer a exclusão de uma conversa traz de volta a pergunta que estava na fila.
- Pergunta que espera numa conversa não sai quando outra termina.
- Teste garante que mod com texto parecido com marcação aparece inteiro nas telas.
- README descreve as telas atuais, e o CI confere todos os arquivos da interface.

## Capabilities

### New Capabilities


### Modified Capabilities
- `assistant`: fila e exclusão de conversas não perdem perguntas
- `interface`: texto de item aparece como veio do jogo

## Impact
- `ui/assistant/run.js`, `ui/assistant/threads.js`, `ui/assistant/composer.js`, telas que mostram mods.
- `README.md`, `.github/workflows/check.yml`.
