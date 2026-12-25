## Context
Preço, volume e tendência já estão no app.

## Goals / Non-Goals
**Goals:** decidir em segundos.
**Non-Goals:** anunciar ou vender pelo app.

## Decisions
- **Regra simples e visível**, sem nota de 0 a 100: três grupos, e em cada um o maior valor vem antes. Primeiro o que caiu 10% ou mais em 7 dias e tem procura, depois o resto com procura, e no fim o que tem pouca procura.
- **Pouca procura** é o aviso do Mercado ou uma pilha que vale mais do que tudo o que foi negociado no dia.
- **Substitui o painel "Caindo de preço, venda primeiro"**, para não haver duas respostas.
- **Divine e Exalted ficam fora**: são as moedas em que os preços aparecem.
- **Quanto o build pede** é o maior número entre as etapas, em gemas, suportes e runas. As runas vêm do arquivo original de um build do Path of Building. O guia do planner não tem um campo para elas: quando ele só cita o nome, a pilha inteira fica fora, e quando não diz nada, a tela avisa. O que já está no equipamento não é descontado.

## Risks / Trade-offs
- Preço de pouco volume engana → usar o aviso do Mercado.
