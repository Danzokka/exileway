## Why
A tela Personagem já ocupa a janela inteira, mas E se, Dano real, Fila, Gemas e Configurações ainda sobram embaixo. As regras de interface dependem de alguém lembrar delas. Issue #28.

## What Changes
- As telas que sobram ganham conteúdo útil ou se reorganizam para ocupar a altura.
- As regras de interface passam a ser conferidas por teste.
- A troca para React com BoardUI, pedida na issue, sai do plano: os componentes próprios já cumprem as regras e o desenho foi aprovado.

## Capabilities

### New Capabilities


### Modified Capabilities
- `interface`: altura em todas as telas e conferência automática

## Impact
- `ui/app.css`, `ui/pages/*.js`, `.github/workflows/check.yml`.
